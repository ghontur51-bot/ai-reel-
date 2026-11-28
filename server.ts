import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  discoverTrendingTopic,
  generateShortFormScript,
  synthesizeVoiceover,
} from './server/gemini.ts';
import { getExistingVideoFile, saveAndTranscodeVideo } from './server/media.ts';
import {
  buildInstagramAuthUrl,
  buildYouTubeAuthUrl,
  csrfOriginCheck,
  disconnectProvider,
  getAppUrl,
  getConnectionsState,
  getOrCreateSession,
  handleInstagramCallback,
  handleYouTubeCallback,
  publishVideoToInstagram,
  renderOAuthPopupHtml,
  uploadVideoToYouTube,
} from './server/oauth.ts';
import type { NicheId, TrendTopic } from './src/types/workflow.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 80 * 1024 * 1024, // 80 MB limit for rendered short-form video + audio
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', csrfOriginCheck);

  const getWorkflowErrorStatus = (message: string): number => {
    if (message.includes('429') || message.includes('rate limit')) return 429;
    if (
      message.includes('503') ||
      message.includes('high demand') ||
      message.includes('temporarily')
    ) {
      return 503;
    }
    if (message.includes('403') || message.includes('API key')) return 403;
    return 500;
  };

  // --- Workflow Step 1: Discover Trending Topic from Live Feeds + Gemini ---
  app.post('/api/workflow/discover', async (req, res) => {
    try {
      const niche = (req.body?.niche as NicheId) || 'tech-ai';
      const excludeHeadlines = Array.isArray(req.body?.excludeHeadlines)
        ? (req.body.excludeHeadlines as unknown[]).map((h) => String(h))
        : [];

      const trend = await discoverTrendingTopic(niche, excludeHeadlines);
      res.json({ trend });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to discover trending topic.';
      console.error('Trend discovery error:', error);
      res.status(getWorkflowErrorStatus(message)).json({ error: message });
    }
  });

  // --- Workflow Step 2: Generate Short-Form Script & 2D Kinetic Storyboard ---
  app.post('/api/workflow/script', async (req, res) => {
    try {
      const trend = req.body?.trend as TrendTopic | undefined;
      const targetDurationSec =
        typeof req.body?.targetDurationSec === 'number'
          ? req.body.targetDurationSec
          : undefined;
      if (!trend || !trend.headline) {
        res.status(400).json({ error: 'Valid trend payload is required.' });
        return;
      }

      const script = await generateShortFormScript(trend, targetDurationSec);
      res.json({ script });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate video script.';
      console.error('Script generation error:', error);
      res.status(getWorkflowErrorStatus(message)).json({ error: message });
    }
  });

  // --- Workflow Step 3a: Synthesize Free-Tier Voiceover via Gemini TTS ---
  app.post('/api/workflow/tts', async (req, res) => {
    try {
      const text = String(req.body?.text || '').trim();
      const voiceName = String(req.body?.voiceName || 'Puck');
      const niche = req.body?.niche as NicheId | undefined;
      const scenes = Array.isArray(req.body?.scenes)
        ? (req.body.scenes as Array<{ narration: string }>)
        : undefined;
      if (!text) {
        res.status(400).json({ error: 'Narration text is required.' });
        return;
      }

      const audio = await synthesizeVoiceover(text, voiceName, { scenes, niche });
      res.json(audio);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to synthesize voiceover.';
      console.error('TTS error:', error);
      res.status(getWorkflowErrorStatus(message)).json({ error: message });
    }
  });

  // --- Workflow Step 3b: Store & Transcode Rendered 2D Video to Instagram/YouTube MP4 ---
  app.post(
    '/api/videos',
    upload.fields([
      { name: 'video', maxCount: 1 },
      { name: 'audio', maxCount: 1 },
    ]),
    async (req, res) => {
      try {
        const files = req.files as
          | Record<string, Express.Multer.File[]>
          | undefined;
        const videoFile = files?.video?.[0];
        if (!videoFile || !videoFile.buffer.length) {
          res.status(400).json({ error: 'Video binary payload is required.' });
          return;
        }
        const audioFile = files?.audio?.[0];

        const saved = await saveAndTranscodeVideo({
          videoBuffer: videoFile.buffer,
          audioWavBuffer: audioFile?.buffer,
        });

        const videoUrl = `${getAppUrl()}/api/videos/${saved.videoId}.${saved.format}`;
        res.json({
          videoId: saved.videoId,
          format: saved.format,
          sizeBytes: saved.sizeBytes,
          videoUrl,
          relativeUrl: `/api/videos/${saved.videoId}.${saved.format}`,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to save rendered video.';
        console.error('Video storage error:', error);
        res.status(500).json({ error: message });
      }
    }
  );

  // --- Serve Rendered Video (Supports HTTP Byte-Range for Video Tag & Instagram Crawler) ---
  app.get('/api/videos/:fileParam', async (req, res) => {
    const rawParam = req.params.fileParam || '';
    const videoId = rawParam.replace(/\.(mp4|webm)$/i, '');
    const found = getExistingVideoFile(videoId);
    if (!found) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }

    const stat = await fs.promises.stat(found.filePath);
    const mimeType = found.format === 'mp4' ? 'video/mp4' : 'video/webm';
    const range = req.headers.range;

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (req.query.download === '1') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="oneclick-2d-short-${videoId}.${found.format}"`
      );
    }

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (Number.isNaN(start) || start >= stat.size || end >= stat.size || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(found.filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(found.filePath).pipe(res);
  });

  // --- OAuth Connection State & Popup URLs ---
  app.get('/api/connections', (req, res) => {
    const session = getOrCreateSession(req, res);
    res.json(getConnectionsState(session));
  });

  app.get('/api/auth/youtube/url', (req, res) => {
    try {
      const session = getOrCreateSession(req, res);
      const url = buildYouTubeAuthUrl(session);
      res.json({ url });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to initialize YouTube OAuth.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/auth/instagram/url', (req, res) => {
    try {
      const session = getOrCreateSession(req, res);
      const url = buildInstagramAuthUrl(session);
      res.json({ url });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to initialize Instagram OAuth.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/auth/:provider/disconnect', (req, res) => {
    const provider = req.params.provider;
    if (provider !== 'youtube' && provider !== 'instagram') {
      res.status(400).json({ error: 'Unknown provider.' });
      return;
    }
    const session = getOrCreateSession(req, res);
    disconnectProvider(session, provider);
    res.json(getConnectionsState(session));
  });

  // --- OAuth Callbacks (Handle trailing slash variations per iframe guidelines) ---
  app.get(['/auth/youtube/callback', '/auth/youtube/callback/'], async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const oauthErr = req.query.error ? String(req.query.error) : '';
    if (oauthErr || !code || !state) {
      res.send(
        renderOAuthPopupHtml({
          ok: false,
          provider: 'youtube',
          message: oauthErr || 'YouTube authorization was cancelled or incomplete.',
        })
      );
      return;
    }

    try {
      const result = await handleYouTubeCallback(code, state);
      res.send(
        renderOAuthPopupHtml({
          ok: true,
          provider: 'youtube',
          message: `YouTube channel "${result.channelTitle}" is now connected.`,
        })
      );
    } catch (error) {
      res.send(
        renderOAuthPopupHtml({
          ok: false,
          provider: 'youtube',
          message:
            error instanceof Error ? error.message : 'YouTube OAuth callback failed.',
        })
      );
    }
  });

  app.get(
    ['/auth/instagram/callback', '/auth/instagram/callback/'],
    async (req, res) => {
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      const oauthErr = req.query.error_description || req.query.error;
      if (oauthErr || !code || !state) {
        res.send(
          renderOAuthPopupHtml({
            ok: false,
            provider: 'instagram',
            message: String(
              oauthErr || 'Instagram authorization was cancelled or incomplete.'
            ),
          })
        );
        return;
      }

      try {
        const result = await handleInstagramCallback(code, state);
        res.send(
          renderOAuthPopupHtml({
            ok: true,
            provider: 'instagram',
            message: `Instagram account @${result.username} is now connected.`,
          })
        );
      } catch (error) {
        res.send(
          renderOAuthPopupHtml({
            ok: false,
            provider: 'instagram',
            message:
              error instanceof Error
                ? error.message
                : 'Instagram OAuth callback failed.',
          })
        );
      }
    }
  );

  // --- Workflow Step 4: Publish to YouTube Shorts & Instagram Reels ---
  app.post('/api/publish/youtube', async (req, res) => {
    try {
      const session = getOrCreateSession(req, res);
      const { videoId, title, description, tags, privacyStatus } = req.body as {
        videoId?: string;
        title?: string;
        description?: string;
        tags?: string[];
        privacyStatus?: 'public' | 'unlisted' | 'private';
      };

      if (!videoId || !title) {
        res.status(400).json({ error: 'videoId and title are required.' });
        return;
      }

      const published = await uploadVideoToYouTube({
        session,
        videoId,
        title,
        description: description || title,
        tags: Array.isArray(tags) ? tags : ['Shorts', 'Tech', 'AI'],
        privacyStatus: privacyStatus || 'public',
      });

      res.json(published);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'YouTube publish failed.';
      console.error('YouTube publish error:', error);
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/publish/instagram', async (req, res) => {
    try {
      const session = getOrCreateSession(req, res);
      const { videoId, caption } = req.body as {
        videoId?: string;
        caption?: string;
      };

      if (!videoId || !caption) {
        res.status(400).json({ error: 'videoId and caption are required.' });
        return;
      }

      const published = await publishVideoToInstagram({
        session,
        videoId,
        caption,
      });

      res.json(published);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Instagram publish failed.';
      console.error('Instagram publish error:', error);
      res.status(400).json({ error: message });
    }
  });

  // --- Vite Dev Middleware / Production Static Assets ---
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OneClick 2D Studio server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
