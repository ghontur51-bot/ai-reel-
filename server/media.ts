import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const VIDEO_STORAGE_DIR = path.resolve(os.tmpdir(), 'oneclick-2d-videos');
fs.mkdirSync(VIDEO_STORAGE_DIR, { recursive: true });

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{6,64}$/;

export function isValidVideoId(id: string): boolean {
  return SAFE_ID_REGEX.test(id);
}

export function resolveSafeVideoPath(videoId: string, ext: 'mp4' | 'webm' | 'wav'): string {
  if (!isValidVideoId(videoId)) {
    throw new Error('Invalid video identifier.');
  }
  const candidate = path.resolve(VIDEO_STORAGE_DIR, `${videoId}.${ext}`);
  if (!candidate.startsWith(VIDEO_STORAGE_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  return candidate;
}

export function getExistingVideoFile(
  videoId: string
): { filePath: string; format: 'mp4' | 'webm' } | null {
  if (!isValidVideoId(videoId)) return null;
  const mp4Path = resolveSafeVideoPath(videoId, 'mp4');
  if (fs.existsSync(mp4Path)) {
    return { filePath: mp4Path, format: 'mp4' };
  }
  const webmPath = resolveSafeVideoPath(videoId, 'webm');
  if (fs.existsSync(webmPath)) {
    return { filePath: webmPath, format: 'webm' };
  }
  return null;
}

export async function saveAndTranscodeVideo(params: {
  videoBuffer: Buffer;
  audioWavBuffer?: Buffer;
}): Promise<{ videoId: string; format: 'mp4' | 'webm'; sizeBytes: number }> {
  const videoId = `vid_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const rawWebmPath = resolveSafeVideoPath(videoId, 'webm');
  const finalMp4Path = resolveSafeVideoPath(videoId, 'mp4');
  const tempWavPath = params.audioWavBuffer ? resolveSafeVideoPath(videoId, 'wav') : null;

  await fs.promises.writeFile(rawWebmPath, params.videoBuffer);
  if (tempWavPath && params.audioWavBuffer) {
    await fs.promises.writeFile(tempWavPath, params.audioWavBuffer);
  }

  try {
    const ffmpegArgs: string[] = ['-y', '-i', rawWebmPath];
    if (tempWavPath) {
      ffmpegArgs.push('-i', tempWavPath, '-map', '0:v:0', '-map', '1:a:0');
    }

    ffmpegArgs.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '44100',
      '-movflags',
      '+faststart',
      '-shortest',
      finalMp4Path
    );

    await execFileAsync('/usr/bin/ffmpeg', ffmpegArgs, { timeout: 120_000 });
    const stat = await fs.promises.stat(finalMp4Path);

    // Clean up intermediate files once MP4 is ready
    await fs.promises.unlink(rawWebmPath).catch(() => {});
    if (tempWavPath) {
      await fs.promises.unlink(tempWavPath).catch(() => {});
    }

    return {
      videoId,
      format: 'mp4',
      sizeBytes: stat.size,
    };
  } catch (err) {
    // Clean up temp wav if transcode failed, fallback to keeping raw webm
    if (tempWavPath) {
      await fs.promises.unlink(tempWavPath).catch(() => {});
    }
    const stat = await fs.promises.stat(rawWebmPath);
    console.warn('FFmpeg MP4 transcode unavailable or failed, serving WebM fallback:', err);
    return {
      videoId,
      format: 'webm',
      sizeBytes: stat.size,
    };
  }
}
