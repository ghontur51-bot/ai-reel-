import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { drawVideoFrame } from '../engine/canvasRenderer';
import type { VideoScript, WorkflowStatus } from '../types/workflow';

interface VideoMonitorProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  script?: VideoScript;
  status: WorkflowStatus;
  renderProgress: number;
  renderElapsedSec: number;
  renderTotalSec: number;
  videoUrl?: string;
  videoFormat?: 'mp4' | 'webm';
  videoDurationSec?: number;
  muteDuringRender: boolean;
  onToggleMuteDuringRender: () => void;
  onRerender?: () => void;
}

function formatTimecode(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const VideoMonitor: React.FC<VideoMonitorProps> = ({
  canvasRef,
  script,
  status,
  renderProgress,
  renderElapsedSec,
  renderTotalSec,
  videoUrl,
  videoFormat,
  videoDurationSec,
  muteDuringRender,
  onToggleMuteDuringRender,
  onRerender,
}) => {
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewSec, setPreviewSec] = useState(0);
  const [showRecordedVideo, setShowRecordedVideo] = useState(false);
  const rafRef = useRef<number>(0);

  const isRendering = status === 'rendering';

  // Switch automatically to the final encoded video player once available
  useEffect(() => {
    if (videoUrl && status !== 'rendering') {
      setShowRecordedVideo(true);
      setIsPreviewPlaying(false);
    } else if (status === 'rendering' || !videoUrl) {
      setShowRecordedVideo(false);
    }
  }, [videoUrl, status]);

  // Draw idle or scrub preview frame on the 2D canvas whenever script changes
  useEffect(() => {
    if (isRendering || showRecordedVideo) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!script) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1.5;
      for (let x = 60; x < canvas.width; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 60; y < canvas.height; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height * 0.43, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2 - 12, canvas.height * 0.43 - 18);
      ctx.lineTo(canvas.width / 2 + 20, canvas.height * 0.43);
      ctx.lineTo(canvas.width / 2 - 12, canvas.height * 0.43 + 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.font = '700 30px "Outfit", sans-serif';
      ctx.fillText('9:16 2D Motion Canvas', canvas.width / 2, canvas.height * 0.54);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        'Click Run 1-Click Workflow to start',
        canvas.width / 2,
        canvas.height * 0.585
      );
      return;
    }

    const total = script.estimatedDurationSec || 25;
    drawVideoFrame(ctx, canvas.width, canvas.height, script, previewSec, total, 0.42);
  }, [script, previewSec, isRendering, showRecordedVideo, canvasRef]);

  // Silent canvas preview loop when user scrubs/plays storyboard preview
  useEffect(() => {
    if (!isPreviewPlaying || !script || isRendering || showRecordedVideo) {
      return;
    }
    const total = script.estimatedDurationSec || 25;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPreviewSec((prev) => {
        const next = prev + dt;
        return next >= total ? 0 : next;
      });
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPreviewPlaying, script, isRendering, showRecordedVideo]);

  const totalSec = isRendering
    ? renderTotalSec
    : videoDurationSec || script?.estimatedDurationSec || 0;
  const activeSec = isRendering ? renderElapsedSec : previewSec;

  return (
    <aside className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Vertical Studio Monitor
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            1080 × 1920 · 9:16 · {videoFormat ? videoFormat.toUpperCase() : '2D Canvas'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleMuteDuringRender}
          title={muteDuringRender ? 'Unmute live render audio' : 'Mute live render audio'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muteDuringRender ? (
            <>
              <VolumeX className="w-3.5 h-3.5" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              <span>Monitor Audio</span>
            </>
          )}
        </button>
      </div>

      {/* 9:16 Viewport Frame */}
      <div className="relative w-full max-w-[330px] mx-auto aspect-[9/16] bg-slate-950 rounded-xl overflow-hidden border border-slate-200">
        <canvas
          ref={canvasRef}
          width={720}
          height={1280}
          className={`w-full h-full object-contain ${
            showRecordedVideo && videoUrl ? 'hidden' : 'block'
          }`}
        />

        {showRecordedVideo && videoUrl && (
          <video
            key={videoUrl}
            src={videoUrl}
            controls
            playsInline
            className="w-full h-full object-contain bg-slate-950"
          />
        )}

        {isRendering && (
          <div className="absolute inset-x-3 bottom-3 bg-slate-950/90 border border-slate-700 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium">Recording 2D frames & audio</span>
              <span className="font-mono tabular-nums text-sky-400">
                {Math.round(renderProgress)}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-150"
                style={{ width: `${Math.min(100, renderProgress)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Transport & Mode Controls */}
      <div className="flex flex-col gap-3 pt-1 border-t border-slate-100">
        {script && !isRendering && !showRecordedVideo && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPreviewPlaying((p) => !p)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              aria-label={isPreviewPlaying ? 'Pause canvas preview' : 'Play canvas preview'}
            >
              {isPreviewPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={Math.max(1, totalSec)}
              step={0.1}
              value={activeSec}
              onChange={(e) => {
                setIsPreviewPlaying(false);
                setPreviewSec(Number(e.target.value));
              }}
              className="w-full accent-blue-600 cursor-pointer"
              aria-label="Scrub animation timeline"
            />

            <span className="font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap shrink-0">
              {formatTimecode(activeSec)} / {formatTimecode(totalSec)}
            </span>
          </div>
        )}

        {videoUrl && !isRendering && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowRecordedVideo((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" />
              <span>{showRecordedVideo ? 'Inspect Canvas' : 'Play Final Video'}</span>
            </button>

            <div className="flex items-center gap-2">
              {onRerender && (
                <button
                  type="button"
                  onClick={onRerender}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Re-render</span>
                </button>
              )}

              <a
                href={`${videoUrl}?download=1`}
                download
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {videoFormat === 'mp4' ? 'MP4' : 'Video'}</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
