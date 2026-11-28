import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Instagram,
  Link2Off,
  AlertCircle,
  Youtube,
} from 'lucide-react';
import type { ConnectionsState } from '../types/workflow';

interface ConnectionsPanelProps {
  connections: ConnectionsState | null;
  loading: boolean;
  onRefresh: () => void;
}

export const ConnectionsPanel: React.FC<ConnectionsPanelProps> = ({
  connections,
  loading,
  onRefresh,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyProvider, setBusyProvider] = useState<'youtube' | 'instagram' | null>(
    null
  );

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setActionError('Clipboard copy failed. Please select and copy the URL manually.');
    }
  };

  const handleConnect = async (provider: 'youtube' | 'instagram') => {
    setActionError(null);
    setBusyProvider(provider);
    try {
      const res = await fetch(`/api/auth/${provider}/url`);
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || `Failed to prepare ${provider} OAuth URL.`);
      }

      const popup = window.open(
        data.url,
        `${provider}_oauth_popup`,
        'width=620,height=720'
      );
      if (!popup) {
        throw new Error(
          'Your browser blocked the OAuth popup window. Please allow popups for this site.'
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'OAuth connection error.');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleDisconnect = async (provider: 'youtube' | 'instagram') => {
    setActionError(null);
    setBusyProvider(provider);
    try {
      const res = await fetch(`/api/auth/${provider}/disconnect`, {
        method: 'POST',
      });
      if (!res.ok) {
        throw new Error(`Failed to disconnect ${provider}.`);
      }
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Disconnect failed.');
    } finally {
      setBusyProvider(null);
    }
  };

  if (loading && !connections) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <p className="text-sm text-slate-500">Loading social publishing connections...</p>
      </div>
    );
  }

  const yt = connections?.youtube;
  const ig = connections?.instagram;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Social Account Connections
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Connect your YouTube channel and Instagram Business/Creator account once.
              Every 1-Click Workflow run will automatically upload your rendered 2D short
              directly to both platforms for free.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Refresh Status
          </button>
        </div>

        {actionError && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
          {/* YouTube Card */}
          <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center text-red-600">
                    <Youtube className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      YouTube Shorts
                    </h3>
                    <p className="text-xs text-slate-500">YouTube Data API v3</p>
                  </div>
                </div>

                {yt?.connected ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Connected</span>
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-500">
                    Not connected
                  </span>
                )}
              </div>

              {yt?.connected && yt.accountName && (
                <div className="mt-4 pt-3 border-t border-slate-100 text-sm text-slate-700">
                  Channel: <strong className="font-semibold">{yt.accountName}</strong>
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2">
                <span className="text-xs font-medium text-slate-700">
                  OAuth Redirect URI
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700 truncate">
                    {yt?.callbackUrl || ''}
                  </code>
                  <button
                    type="button"
                    onClick={() => yt && handleCopy('yt', yt.callbackUrl)}
                    className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600 shrink-0 cursor-pointer"
                    aria-label="Copy YouTube callback URL"
                  >
                    {copiedKey === 'yt' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {yt && yt.missingEnvVars.length > 0 && (
                  <p className="text-xs text-amber-700 mt-1">
                    Missing secrets in Settings &gt; Secrets:{' '}
                    <span className="font-mono">{yt.missingEnvVars.join(', ')}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <span>Google Cloud Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              {yt?.connected ? (
                <button
                  type="button"
                  onClick={() => handleDisconnect('youtube')}
                  disabled={busyProvider === 'youtube'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleConnect('youtube')}
                  disabled={busyProvider === 'youtube' || !yt?.configured}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {busyProvider === 'youtube' ? 'Opening OAuth...' : 'Connect YouTube'}
                </button>
              )}
            </div>
          </div>

          {/* Instagram Card */}
          <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-900">
                    <Instagram className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Instagram Reels
                    </h3>
                    <p className="text-xs text-slate-500">Meta Graph API v21.0</p>
                  </div>
                </div>

                {ig?.connected ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Connected</span>
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-500">
                    Not connected
                  </span>
                )}
              </div>

              {ig?.connected && ig.accountHandle && (
                <div className="mt-4 pt-3 border-t border-slate-100 text-sm text-slate-700">
                  Account: <strong className="font-semibold">{ig.accountHandle}</strong>
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2">
                <span className="text-xs font-medium text-slate-700">
                  OAuth Redirect URI
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700 truncate">
                    {ig?.callbackUrl || ''}
                  </code>
                  <button
                    type="button"
                    onClick={() => ig && handleCopy('ig', ig.callbackUrl)}
                    className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600 shrink-0 cursor-pointer"
                    aria-label="Copy Instagram callback URL"
                  >
                    {copiedKey === 'ig' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {ig && ig.missingEnvVars.length > 0 && (
                  <p className="text-xs text-amber-700 mt-1">
                    Missing secrets in Settings &gt; Secrets:{' '}
                    <span className="font-mono">{ig.missingEnvVars.join(', ')}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <a
                href="https://developers.facebook.com/apps/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <span>Meta Developer Portal</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              {ig?.connected ? (
                <button
                  type="button"
                  onClick={() => handleDisconnect('instagram')}
                  disabled={busyProvider === 'instagram'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleConnect('instagram')}
                  disabled={busyProvider === 'instagram' || !ig?.configured}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {busyProvider === 'instagram' ? 'Opening OAuth...' : 'Connect Instagram'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Free Setup Reference */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-900">
          Free OAuth Setup Checklist
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-3 text-xs text-slate-600 leading-relaxed">
          <div>
            <p className="font-semibold text-slate-800 mb-1">
              1. YouTube (Free Google Cloud Quota)
            </p>
            <p>
              Create a Web Application OAuth Client in Google Cloud Console, enable the{' '}
              <span className="font-mono text-slate-800">YouTube Data API v3</span>, paste
              the YouTube Redirect URI above into Authorized Redirect URIs, and add{' '}
              <span className="font-mono text-slate-800">YOUTUBE_CLIENT_ID</span> &amp;{' '}
              <span className="font-mono text-slate-800">YOUTUBE_CLIENT_SECRET</span> in
              Settings &gt; Secrets.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-800 mb-1">
              2. Instagram Reels (Free Meta Graph API)
            </p>
            <p>
              Switch your Instagram profile to a free Business or Creator account linked
              to a Facebook Page. Create a Meta App with Facebook Login for Business, add
              the Instagram Redirect URI above, and save{' '}
              <span className="font-mono text-slate-800">INSTAGRAM_CLIENT_ID</span> &amp;{' '}
              <span className="font-mono text-slate-800">INSTAGRAM_CLIENT_SECRET</span> in
              Settings &gt; Secrets.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
