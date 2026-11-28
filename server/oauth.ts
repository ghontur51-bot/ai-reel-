import crypto from 'node:crypto';
import fs from 'node:fs';
import type { NextFunction, Request, Response } from 'express';
import type { ConnectionsState } from '../src/types/workflow.ts';
import { getExistingVideoFile } from './media.ts';

interface YouTubeTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  channelTitle?: string;
  channelId?: string;
}

interface InstagramTokens {
  accessToken: string;
  expiresAt: number;
  igAccountId: string;
  username: string;
}

interface SessionData {
  id: string;
  youtube?: YouTubeTokens;
  instagram?: InstagramTokens;
}

interface PendingOAuthState {
  provider: 'youtube' | 'instagram';
  sessionId: string;
  createdAt: number;
}

const SESSION_COOKIE_NAME = 'oneclick_studio_sid';
const EPHEMERAL_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

const sessions = new Map<string, SessionData>();
const pendingStates = new Map<string, PendingOAuthState>();

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_HMAC_SECRET;
}

export function getAppUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function signSessionId(sid: string): string {
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(sid)
    .digest('hex');
  return `${sid}.${sig}`;
}

function verifySignedSessionId(cookieVal: string): string | null {
  const dotIdx = cookieVal.indexOf('.');
  if (dotIdx <= 0) return null;
  const sid = cookieVal.slice(0, dotIdx);
  const sig = cookieVal.slice(dotIdx + 1);
  if (!/^[a-f0-9]{48}$/.test(sid) || !/^[a-f0-9]{64}$/.test(sig)) {
    return null;
  }
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(sid)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sid;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function setSessionCookie(res: Response, sid: string): void {
  const value = encodeURIComponent(signSessionId(sid));
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function getOrCreateSession(req: Request, res: Response): SessionData {
  const cookies = parseCookies(req);
  const rawCookie = cookies[SESSION_COOKIE_NAME];
  if (rawCookie) {
    const sid = verifySignedSessionId(rawCookie);
    if (sid && sessions.has(sid)) {
      return sessions.get(sid)!;
    }
  }

  const newSid = crypto.randomBytes(24).toString('hex');
  const session: SessionData = { id: newSid };
  sessions.set(newSid, session);
  setSessionCookie(res, newSid);
  return session;
}

export function csrfOriginCheck(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        res.status(403).json({ error: 'Cross-origin request blocked.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }
  next();
}

function cleanExpiredStates(): void {
  const now = Date.now();
  for (const [key, item] of pendingStates.entries()) {
    if (now - item.createdAt > 10 * 60 * 1000) {
      pendingStates.delete(key);
    }
  }
}

function cleanEnvValue(raw: string | undefined): string {
  return (raw || '').trim().replace(/^["']|["']$/g, '');
}

function getYouTubeCredentials(): { clientId: string; clientSecret: string } {
  const rawId = cleanEnvValue(process.env.YOUTUBE_CLIENT_ID);
  const clientId = rawId.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const clientSecret = cleanEnvValue(process.env.YOUTUBE_CLIENT_SECRET);
  return { clientId, clientSecret };
}

function getInstagramCredentials(): { clientId: string; clientSecret: string } {
  return {
    clientId: cleanEnvValue(process.env.INSTAGRAM_CLIENT_ID),
    clientSecret: cleanEnvValue(process.env.INSTAGRAM_CLIENT_SECRET),
  };
}

export function getConnectionsState(session: SessionData): ConnectionsState {
  const appUrl = getAppUrl();
  const yt = getYouTubeCredentials();
  const ig = getInstagramCredentials();
  const ytConfigured = Boolean(yt.clientId && yt.clientSecret);
  const igConfigured = Boolean(ig.clientId && ig.clientSecret);

  return {
    appUrl,
    youtube: {
      configured: ytConfigured,
      connected: Boolean(session.youtube?.accessToken),
      accountName: session.youtube?.channelTitle,
      accountId: session.youtube?.channelId,
      callbackUrl: `${appUrl}/auth/youtube/callback`,
      missingEnvVars: [
        ...(yt.clientId ? [] : ['YOUTUBE_CLIENT_ID']),
        ...(yt.clientSecret ? [] : ['YOUTUBE_CLIENT_SECRET']),
      ],
      note: 'Requires Google Cloud OAuth Client with YouTube Data API v3 enabled.',
    },
    instagram: {
      configured: igConfigured,
      connected: Boolean(session.instagram?.accessToken && session.instagram?.igAccountId),
      accountHandle: session.instagram?.username
        ? `@${session.instagram.username}`
        : undefined,
      accountId: session.instagram?.igAccountId,
      callbackUrl: `${appUrl}/auth/instagram/callback`,
      missingEnvVars: [
        ...(ig.clientId ? [] : ['INSTAGRAM_CLIENT_ID']),
        ...(ig.clientSecret ? [] : ['INSTAGRAM_CLIENT_SECRET']),
      ],
      note: 'Requires an Instagram Business or Creator account linked to a Facebook Page.',
    },
  };
}

export function buildYouTubeAuthUrl(session: SessionData): string {
  const { clientId, clientSecret } = getYouTubeCredentials();
  if (!clientId || !clientSecret) {
    throw new Error(
      'YouTube OAuth is not configured yet. Add YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in Settings > Secrets.'
    );
  }

  cleanExpiredStates();
  const state = crypto.randomBytes(20).toString('hex');
  pendingStates.set(state, {
    provider: 'youtube',
    sessionId: session.id,
    createdAt: Date.now(),
  });

  const redirectUri = `${getAppUrl()}/auth/youtube/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope:
      'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function handleYouTubeCallback(
  code: string,
  state: string
): Promise<{ sessionId: string; channelTitle: string }> {
  const pending = pendingStates.get(state);
  if (!pending || pending.provider !== 'youtube') {
    throw new Error('Invalid or expired YouTube OAuth state.');
  }
  pendingStates.delete(state);

  const { clientId, clientSecret } = getYouTubeCredentials();
  const redirectUri = `${getAppUrl()}/auth/youtube/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description || tokenData.error || 'Failed to exchange YouTube OAuth code.'
    );
  }

  const channelRes = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    }
  );
  const channelJson = (await channelRes.json()) as {
    items?: Array<{ id?: string; snippet?: { title?: string } }>;
  };

  const firstChannel = channelJson.items?.[0];
  const channelTitle = firstChannel?.snippet?.title || 'Connected YouTube Channel';
  const channelId = firstChannel?.id;

  const session = sessions.get(pending.sessionId) || { id: pending.sessionId };
  session.youtube = {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    channelTitle,
    channelId,
  };
  sessions.set(pending.sessionId, session);

  return { sessionId: pending.sessionId, channelTitle };
}

async function ensureFreshYouTubeToken(session: SessionData): Promise<string> {
  if (!session.youtube) {
    throw new Error('YouTube account is not connected.');
  }
  if (Date.now() < session.youtube.expiresAt - 60_000) {
    return session.youtube.accessToken;
  }
  const { clientId, clientSecret } = getYouTubeCredentials();
  if (!session.youtube.refreshToken || !clientId || !clientSecret) {
    return session.youtube.accessToken;
  }

  const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: session.youtube.refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const data = (await refreshRes.json()) as { access_token?: string; expires_in?: number };
  if (refreshRes.ok && data.access_token) {
    session.youtube.accessToken = data.access_token;
    session.youtube.expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
  }
  return session.youtube.accessToken;
}

export async function uploadVideoToYouTube(params: {
  session: SessionData;
  videoId: string;
  title: string;
  description: string;
  tags: string[];
  privacyStatus?: 'public' | 'unlisted' | 'private';
}): Promise<{ postId: string; url: string }> {
  const accessToken = await ensureFreshYouTubeToken(params.session);
  const videoFile = getExistingVideoFile(params.videoId);
  if (!videoFile) {
    throw new Error('Rendered video file not found on server.');
  }

  const videoBytes = await fs.promises.readFile(videoFile.filePath);
  const contentType = videoFile.format === 'mp4' ? 'video/mp4' : 'video/webm';

  const safeTitle = params.title.includes('#Shorts')
    ? params.title.slice(0, 100)
    : `${params.title.slice(0, 91)} #Shorts`;

  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(videoBytes.length),
        'X-Upload-Content-Type': contentType,
      },
      body: JSON.stringify({
        snippet: {
          title: safeTitle,
          description: params.description,
          tags: params.tags.slice(0, 15),
          categoryId: '28',
        },
        status: {
          privacyStatus: params.privacyStatus || 'public',
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`YouTube upload initialization failed (${initRes.status}): ${errText}`);
  }

  const uploadLocation = initRes.headers.get('location');
  if (!uploadLocation) {
    throw new Error('YouTube did not return a resumable upload location.');
  }

  const uploadRes = await fetch(uploadLocation, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(videoBytes.length),
    },
    body: new Uint8Array(videoBytes),
  });

  const uploadJson = (await uploadRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!uploadRes.ok || !uploadJson.id) {
    throw new Error(
      uploadJson.error?.message || `YouTube video upload failed (${uploadRes.status}).`
    );
  }

  return {
    postId: uploadJson.id,
    url: `https://youtube.com/shorts/${uploadJson.id}`,
  };
}

export function buildInstagramAuthUrl(session: SessionData): string {
  const { clientId, clientSecret } = getInstagramCredentials();
  if (!clientId || !clientSecret) {
    throw new Error(
      'Instagram OAuth is not configured yet. Add INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET in Settings > Secrets.'
    );
  }

  cleanExpiredStates();
  const state = crypto.randomBytes(20).toString('hex');
  pendingStates.set(state, {
    provider: 'instagram',
    sessionId: session.id,
    createdAt: Date.now(),
  });

  const redirectUri = `${getAppUrl()}/auth/instagram/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement',
    state,
  });

  return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
}

export async function handleInstagramCallback(
  code: string,
  state: string
): Promise<{ sessionId: string; username: string }> {
  const pending = pendingStates.get(state);
  if (!pending || pending.provider !== 'instagram') {
    throw new Error('Invalid or expired Instagram OAuth state.');
  }
  pendingStates.delete(state);

  const { clientId, clientSecret } = getInstagramCredentials();
  const redirectUri = `${getAppUrl()}/auth/instagram/callback`;

  const tokenParams = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code,
  });

  const tokenRes = await fetch(
    `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`
  );
  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: { message?: string };
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error?.message || 'Failed to exchange Instagram OAuth code.'
    );
  }

  const pagesRes = await fetch(
    `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(tokenData.access_token)}`
  );
  const pagesData = (await pagesRes.json()) as {
    data?: Array<{
      instagram_business_account?: { id?: string; username?: string };
    }>;
    error?: { message?: string };
  };

  const igAccount = pagesData.data?.find(
    (p) => p.instagram_business_account?.id
  )?.instagram_business_account;

  if (!igAccount?.id) {
    throw new Error(
      'No Instagram Business or Creator account linked to your Facebook Pages was found.'
    );
  }

  const username = igAccount.username || 'instagram_creator';
  const session = sessions.get(pending.sessionId) || { id: pending.sessionId };
  session.instagram = {
    accessToken: tokenData.access_token,
    expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    igAccountId: igAccount.id,
    username,
  };
  sessions.set(pending.sessionId, session);

  return { sessionId: pending.sessionId, username };
}

export async function publishVideoToInstagram(params: {
  session: SessionData;
  videoId: string;
  caption: string;
}): Promise<{ postId: string; url: string }> {
  const ig = params.session.instagram;
  if (!ig?.accessToken || !ig.igAccountId) {
    throw new Error('Instagram Business/Creator account is not connected.');
  }

  const videoFile = getExistingVideoFile(params.videoId);
  if (!videoFile || videoFile.format !== 'mp4') {
    throw new Error('Instagram Reels requires a server-hosted MP4 video file.');
  }

  const publicVideoUrl = `${getAppUrl()}/api/videos/${params.videoId}.mp4`;
  if (!publicVideoUrl.startsWith('https://')) {
    throw new Error(
      'Instagram Graph API requires a public HTTPS APP_URL to fetch the MP4 video.'
    );
  }

  // Step 1: Create Reels media container
  const createRes = await fetch(
    `https://graph.facebook.com/v21.0/${ig.igAccountId}/media`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        media_type: 'REELS',
        video_url: publicVideoUrl,
        caption: params.caption.slice(0, 2200),
        share_to_feed: 'true',
        access_token: ig.accessToken,
      }),
    }
  );

  const createJson = (await createRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!createRes.ok || !createJson.id) {
    throw new Error(
      createJson.error?.message || 'Failed to create Instagram Reels media container.'
    );
  }

  const creationId = createJson.id;

  // Step 2: Poll container status until FINISHED
  let ready = false;
  for (let attempt = 0; attempt < 24; attempt++) {
    await new Promise((r) => setTimeout(r, 2500));
    const statusRes = await fetch(
      `https://graph.facebook.com/v21.0/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(ig.accessToken)}`
    );
    const statusJson = (await statusRes.json()) as {
      status_code?: string;
      status?: string;
    };
    if (statusJson.status_code === 'FINISHED') {
      ready = true;
      break;
    }
    if (statusJson.status_code === 'ERROR' || statusJson.status_code === 'EXPIRED') {
      throw new Error(`Instagram video processing failed: ${statusJson.status || statusJson.status_code}`);
    }
  }

  if (!ready) {
    throw new Error('Instagram video processing timed out before publishing.');
  }

  // Step 3: Publish container
  const publishRes = await fetch(
    `https://graph.facebook.com/v21.0/${ig.igAccountId}/media_publish`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        creation_id: creationId,
        access_token: ig.accessToken,
      }),
    }
  );
  const publishJson = (await publishRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!publishRes.ok || !publishJson.id) {
    throw new Error(
      publishJson.error?.message || 'Failed to publish Instagram Reel.'
    );
  }

  // Step 4: Fetch permalink
  const metaRes = await fetch(
    `https://graph.facebook.com/v21.0/${publishJson.id}?fields=permalink&access_token=${encodeURIComponent(ig.accessToken)}`
  );
  const metaJson = (await metaRes.json()) as { permalink?: string };

  return {
    postId: publishJson.id,
    url: metaJson.permalink || `https://www.instagram.com/${ig.username}/reels/`,
  };
}

export function disconnectProvider(
  session: SessionData,
  provider: 'youtube' | 'instagram'
): void {
  if (provider === 'youtube') {
    delete session.youtube;
  } else {
    delete session.instagram;
  }
}

export function renderOAuthPopupHtml(params: {
  ok: boolean;
  provider: 'youtube' | 'instagram';
  message: string;
}): string {
  const safeMsg = params.message.replace(/[<>&"']/g, (ch) => {
    const map: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[ch] || ch;
  });

  const payload = JSON.stringify({
    type: params.ok ? 'OAUTH_AUTH_SUCCESS' : 'OAUTH_AUTH_ERROR',
    provider: params.provider,
    message: params.message,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Account Connection</title>
    <style>
      body { font-family: system-ui, sans-serif; padding: 32px; color: #0F172A; background: #F8FAFC; }
      .card { max-width: 420px; margin: 40px auto; background: #fff; border: 1px solid #E2E8F0; border-radius: 12px; padding: 24px; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #475569; margin: 0; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${params.ok ? 'Connected Successfully' : 'Connection Failed'}</h1>
      <p>${safeMsg}</p>
    </div>
    <script>
      if (window.opener) {
        window.opener.postMessage(${payload}, '*');
        setTimeout(() => window.close(), 600);
      } else {
        setTimeout(() => { window.location.href = '/'; }, 1200);
      }
    </script>
  </body>
</html>`;
}
