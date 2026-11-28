import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Instagram,
  Loader2,
  Play,
  SlidersHorizontal,
  UploadCloud,
  Youtube,
} from 'lucide-react';
import { ConnectionsPanel } from './components/ConnectionsPanel';
import { HistoryView } from './components/HistoryView';
import { StoryboardView } from './components/StoryboardView';
import { VideoMonitor } from './components/VideoMonitor';
import { renderScriptToVideo } from './engine/canvasRenderer';
import type {
  ConnectionsState,
  NicheId,
  TrendTopic,
  VideoScript,
  WorkflowRun,
} from './types/workflow';

type ActiveTab = 'pipeline' | 'storyboard' | 'connections' | 'history';

const NICHE_OPTIONS: Array<{ id: NicheId; label: string }> = [
  { id: 'tech-ai', label: 'Tech & AI' },
  { id: 'viral-internet', label: 'Viral Culture' },
  { id: 'ai-tools', label: 'Free AI Tools' },
  { id: 'science-future', label: 'Science & Future' },
  { id: 'bengali-moral', label: 'Bengali Moral Stories' },
  { id: 'food-making', label: 'Food Making' },
  { id: 'madhyamik-imp', label: 'Madhyamik 2027 Imp' },
];

const VOICE_OPTIONS = ['Puck', 'Kore', 'Charon', 'Fenrir', 'Zephyr'];

const PIPELINE_STEPS = [
  { index: 0, title: '01. Trend Discovery', detail: 'Live tech & social feeds' },
  { index: 1, title: '02. Script & Scenes', detail: '5-beat 2D kinetic blueprint' },
  { index: 2, title: '03. 2D Render & TTS', detail: 'Canvas animation + MP4 encode' },
  { index: 3, title: '04. Social Publish', detail: 'YouTube Shorts & Instagram Reels' },
];

function createEmptyRun(niche: NicheId): WorkflowRun {
  return {
    id: `run_${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    niche,
    status: 'idle',
    currentStepIndex: 0,
    statusMessage: 'Ready for 1-click production.',
    youtube: { status: 'idle' },
    instagram: { status: 'idle' },
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('pipeline');
  const [niche, setNiche] = useState<NicheId>('tech-ai');
  const [storyDurationSec, setStoryDurationSec] = useState<number>(120);
  const [voiceName, setVoiceName] = useState<string>('Puck');
  const [autoPublish, setAutoPublish] = useState<boolean>(true);
  const [muteDuringRender, setMuteDuringRender] = useState<boolean>(false);

  const [connections, setConnections] = useState<ConnectionsState | null>(null);
  const [connectionsLoading, setConnectionsLoading] = useState<boolean>(true);

  const [currentRun, setCurrentRun] = useState<WorkflowRun>(() =>
    createEmptyRun('tech-ai')
  );
  const [history, setHistory] = useState<WorkflowRun[]>([]);

  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [renderElapsedSec, setRenderElapsedSec] = useState<number>(0);
  const [renderTotalSec, setRenderTotalSec] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runningRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const isBusy =
    currentRun.status === 'discovering' ||
    currentRun.status === 'scripting' ||
    currentRun.status === 'rendering' ||
    currentRun.status === 'publishing';

  const fetchConnections = useCallback(async () => {
    setConnectionsLoading(true);
    try {
      const res = await fetch('/api/connections');
      if (res.ok) {
        const data = (await res.json()) as ConnectionsState;
        setConnections(data);
        return data;
      }
    } catch (err) {
      console.error('Failed to fetch OAuth connections:', err);
    } finally {
      setConnectionsLoading(false);
    }
    return null;
  }, []);

  useEffect(() => {
    void fetchConnections();
  }, [fetchConnections]);

  // Listen for popup OAuth postMessage completion
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost') &&
        origin !== window.location.origin
      ) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        void fetchConnections();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [fetchConnections]);

  const upsertHistory = useCallback((run: WorkflowRun) => {
    setHistory((prev) => {
      const exists = prev.some((item) => item.id === run.id);
      if (exists) {
        return prev.map((item) => (item.id === run.id ? run : item));
      }
      return [run, ...prev];
    });
  }, []);

  const publishPlatforms = useCallback(
    async (
      runSnapshot: WorkflowRun,
      latestConnections: ConnectionsState | null,
      targetPlatforms: ('youtube' | 'instagram')[] = ['youtube', 'instagram']
    ): Promise<WorkflowRun> => {
      if (!runSnapshot.videoId || !runSnapshot.script) {
        return runSnapshot;
      }

      let updated: WorkflowRun = {
        ...runSnapshot,
        status: 'publishing',
        currentStepIndex: 3,
        statusMessage: 'Uploading rendered MP4 to connected platforms...',
      };
      setCurrentRun(updated);

      const ytConnected = Boolean(latestConnections?.youtube.connected);
      const igConnected = Boolean(latestConnections?.instagram.connected);

      const tasks: Promise<void>[] = [];

      if (targetPlatforms.includes('youtube')) {
        if (!ytConnected) {
          updated = {
            ...updated,
            youtube: {
              status: 'skipped',
              message: 'YouTube account not connected yet.',
            },
          };
          setCurrentRun(updated);
        } else {
          updated = {
            ...updated,
            youtube: { status: 'uploading', message: 'Uploading Short to YouTube...' },
          };
          setCurrentRun(updated);

          tasks.push(
            (async () => {
              try {
                const res = await fetch('/api/publish/youtube', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    videoId: updated.videoId,
                    title: updated.script!.youtubeTitle,
                    description: `${updated.script!.youtubeDescription}\n\n${updated.script!.youtubeTags
                      .map((t) => `#${t.replace(/^#/, '')}`)
                      .join(' ')}`,
                    tags: updated.script!.youtubeTags,
                    privacyStatus: 'public',
                  }),
                });
                const data = (await res.json()) as {
                  postId?: string;
                  url?: string;
                  error?: string;
                };
                if (!res.ok || !data.url) {
                  throw new Error(data.error || 'YouTube upload failed.');
                }
                updated = {
                  ...updated,
                  youtube: {
                    status: 'published',
                    postId: data.postId,
                    url: data.url,
                    publishedAt: new Date().toISOString(),
                  },
                };
              } catch (err) {
                updated = {
                  ...updated,
                  youtube: {
                    status: 'error',
                    message:
                      err instanceof Error ? err.message : 'YouTube publish error.',
                  },
                };
              }
              setCurrentRun((prev) => ({ ...prev, youtube: updated.youtube }));
            })()
          );
        }
      }

      if (targetPlatforms.includes('instagram')) {
        if (!igConnected) {
          updated = {
            ...updated,
            instagram: {
              status: 'skipped',
              message: 'Instagram Business/Creator account not connected yet.',
            },
          };
          setCurrentRun(updated);
        } else {
          updated = {
            ...updated,
            instagram: {
              status: 'uploading',
              message: 'Publishing Reel via Meta Graph API...',
            },
          };
          setCurrentRun(updated);

          tasks.push(
            (async () => {
              try {
                const captionWithTags = `${updated.script!.instagramCaption}\n\n${updated.script!.instagramHashtags
                  .map((h) => (h.startsWith('#') ? h : `#${h}`))
                  .join(' ')}`;

                const res = await fetch('/api/publish/instagram', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    videoId: updated.videoId,
                    caption: captionWithTags,
                  }),
                });
                const data = (await res.json()) as {
                  postId?: string;
                  url?: string;
                  error?: string;
                };
                if (!res.ok || !data.url) {
                  throw new Error(data.error || 'Instagram Reel publish failed.');
                }
                updated = {
                  ...updated,
                  instagram: {
                    status: 'published',
                    postId: data.postId,
                    url: data.url,
                    publishedAt: new Date().toISOString(),
                  },
                };
              } catch (err) {
                updated = {
                  ...updated,
                  instagram: {
                    status: 'error',
                    message:
                      err instanceof Error ? err.message : 'Instagram publish error.',
                  },
                };
              }
              setCurrentRun((prev) => ({ ...prev, instagram: updated.instagram }));
            })()
          );
        }
      }

      await Promise.all(tasks);

      const finalRun: WorkflowRun = {
        ...updated,
        status: 'completed',
        currentStepIndex: 3,
        statusMessage: 'Workflow complete.',
      };
      setCurrentRun(finalRun);
      upsertHistory(finalRun);
      return finalRun;
    },
    [upsertHistory]
  );

  const postJson = useCallback(
    async <T extends { error?: string }>(
      url: string,
      payload: unknown,
      signal?: AbortSignal
    ): Promise<T> => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as T;
      if (res.ok) return data;
      throw new Error(data.error || `Request failed (${res.status}).`);
    },
    []
  );

  const renderAndEncode = useCallback(
    async (
      runBase: WorkflowRun,
      script: VideoScript,
      existingAudioBase64?: string,
      preUnlockedAudioCtx?: AudioContext
    ): Promise<WorkflowRun> => {
      const canvas = canvasRef.current;
      if (!canvas) {
        preUnlockedAudioCtx?.close().catch(() => {});
        throw new Error('2D Studio Canvas is not mounted.');
      }

      let activeRun: WorkflowRun = {
        ...runBase,
        script,
        status: 'rendering',
        currentStepIndex: 2,
        statusMessage: existingAudioBase64
          ? 'Rendering 2D kinetic frames...'
          : 'Synthesizing free Gemini voiceover...',
      };
      setCurrentRun(activeRun);
      setRenderProgress(0);
      setRenderElapsedSec(0);
      setRenderTotalSec(script.estimatedDurationSec);

      let activeScript = script;
      let audioBase64 = existingAudioBase64;
      let audioMimeType = runBase.audioMimeType || 'audio/wav';

      if (!audioBase64) {
        const ttsData = await postJson<{
          audioBase64?: string;
          mimeType?: string;
          sceneDurationsSec?: number[];
          error?: string;
        }>(
          '/api/workflow/tts',
          {
            text: script.fullNarration,
            voiceName,
            scenes: script.scenes.map((s) => ({ narration: s.narration })),
            niche: runBase.niche,
          },
          abortControllerRef.current?.signal
        );
        if (!ttsData.audioBase64) {
          throw new Error(ttsData.error || 'Voiceover synthesis failed.');
        }
        audioBase64 = ttsData.audioBase64;
        audioMimeType = ttsData.mimeType || 'audio/wav';

        if (
          Array.isArray(ttsData.sceneDurationsSec) &&
          ttsData.sceneDurationsSec.length === script.scenes.length
        ) {
          const syncedScenes = script.scenes.map((s, idx) => ({
            ...s,
            durationSec: Number(ttsData.sceneDurationsSec![idx].toFixed(2)),
          }));
          activeScript = {
            ...script,
            scenes: syncedScenes,
            sceneDurationsSec: ttsData.sceneDurationsSec,
            estimatedDurationSec: Math.round(
              ttsData.sceneDurationsSec.reduce((a, b) => a + b, 0)
            ),
          };
          setRenderTotalSec(activeScript.estimatedDurationSec);
        }
      }

      activeRun = {
        ...activeRun,
        script: activeScript,
        audioBase64,
        audioMimeType,
        statusMessage: 'Recording 9:16 2D animation with synchronized audio...',
      };
      setCurrentRun(activeRun);

      const rendered = await renderScriptToVideo({
        canvas,
        script: activeScript,
        audioBase64,
        mutePreview: muteDuringRender,
        audioContext: preUnlockedAudioCtx,
        signal: abortControllerRef.current?.signal,
        onProgress: (pct, elapsed, total) => {
          setRenderProgress(pct);
          setRenderElapsedSec(elapsed);
          setRenderTotalSec(total);
        },
      });

      activeRun = {
        ...activeRun,
        statusMessage: 'Encoding H.264 MP4 container on server...',
      };
      setCurrentRun(activeRun);

      const formData = new FormData();
      formData.append('video', rendered.videoBlob, 'render.webm');
      formData.append('audio', rendered.wavBlob, 'voice.wav');

      const uploadRes = await fetch('/api/videos', {
        method: 'POST',
        signal: abortControllerRef.current?.signal,
        body: formData,
      });
      const uploadData = (await uploadRes.json()) as {
        videoId?: string;
        format?: 'mp4' | 'webm';
        relativeUrl?: string;
        error?: string;
      };
      if (!uploadRes.ok || !uploadData.videoId || !uploadData.relativeUrl) {
        throw new Error(uploadData.error || 'Server video encoding failed.');
      }

      const readyRun: WorkflowRun = {
        ...activeRun,
        videoId: uploadData.videoId,
        videoFormat: uploadData.format || 'mp4',
        videoUrl: uploadData.relativeUrl,
        videoDurationSec: rendered.durationSec,
      };
      return readyRun;
    },
    [muteDuringRender, postJson, voiceName]
  );

  const createGestureAudioContext = (): AudioContext | undefined => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return undefined;
    }
  };

  const handleCancelWorkflow = () => {
    abortControllerRef.current?.abort();
  };

  const executeWorkflow = async (resumeFrom?: WorkflowRun) => {
    if (runningRef.current) return;
    runningRef.current = true;
    abortControllerRef.current = new AbortController();
    const preUnlockedAudioCtx = createGestureAudioContext();

    const baseRun = resumeFrom ? { ...resumeFrom, error: undefined } : createEmptyRun(niche);
    const startingStep = !baseRun.trend ? 0 : !baseRun.script ? 1 : 2;
    const freshRun: WorkflowRun = {
      ...baseRun,
      status:
        startingStep === 0
          ? 'discovering'
          : startingStep === 1
          ? 'scripting'
          : 'rendering',
      currentStepIndex: startingStep,
      statusMessage:
        startingStep === 0
          ? 'Fetching live internet trends and selecting top viral story...'
          : startingStep === 1
          ? 'Writing high-retention short-form script & 2D scenes...'
          : 'Resuming 2D voiceover & video render...',
    };
    setCurrentRun(freshRun);
    setActiveTab('pipeline');

    let workingRun = freshRun;

    try {
      const excludeHeadlines = history
        .map((r) => r.trend?.headline)
        .filter((h): h is string => Boolean(h));

      // Step 1: Trend Discovery (skip if resuming with trend already present)
      let trend = workingRun.trend;
      if (!trend) {
        const discoverJson = await postJson<{
          trend?: TrendTopic;
          error?: string;
        }>(
          '/api/workflow/discover',
          { niche, excludeHeadlines },
          abortControllerRef.current.signal
        );
        if (!discoverJson.trend) {
          throw new Error(discoverJson.error || 'Trend discovery failed.');
        }
        trend = discoverJson.trend;
      }

      workingRun = {
        ...workingRun,
        trend,
        status: 'scripting',
        currentStepIndex: 1,
        statusMessage: 'Writing high-retention short-form script & 2D scenes...',
      };
      setCurrentRun(workingRun);

      // Step 2: Script & Scene Blueprint (skip if resuming with script already present)
      let script = workingRun.script;
      if (!script) {
        const scriptJson = await postJson<{
          script?: VideoScript;
          error?: string;
        }>(
          '/api/workflow/script',
          {
            trend,
            targetDurationSec:
              trend.niche === 'bengali-moral' ? storyDurationSec : undefined,
          },
          abortControllerRef.current.signal
        );
        if (!scriptJson.script) {
          throw new Error(scriptJson.error || 'Script generation failed.');
        }
        script = scriptJson.script;
      }

      // Step 3: Voiceover + 2D Canvas Render + MP4 Encode
      workingRun = await renderAndEncode(
        workingRun,
        script,
        workingRun.audioBase64,
        preUnlockedAudioCtx
      );

      // Step 4: Auto-Publish or Pause for Approval
      const latestConnections = await fetchConnections();
      if (autoPublish) {
        await publishPlatforms(workingRun, latestConnections);
      } else {
        const pausedRun: WorkflowRun = {
          ...workingRun,
          status: 'awaiting_approval',
          currentStepIndex: 3,
          statusMessage: 'Video rendered. Ready to publish when you confirm.',
        };
        setCurrentRun(pausedRun);
        upsertHistory(pausedRun);
      }
    } catch (err) {
      if (preUnlockedAudioCtx && preUnlockedAudioCtx.state !== 'closed') {
        preUnlockedAudioCtx.close().catch(() => {});
      }
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        setCurrentRun({
          ...workingRun,
          status: 'idle',
          statusMessage: 'Workflow cancelled.',
        });
      } else {
        const message =
          err instanceof Error ? err.message : 'Workflow execution failed.';
        const failedRun: WorkflowRun = {
          ...workingRun,
          status: 'error',
          error: message,
          statusMessage: message,
        };
        setCurrentRun(failedRun);
        if (failedRun.trend || failedRun.script) {
          upsertHistory(failedRun);
        }
      }
    } finally {
      runningRef.current = false;
    }
  };

  const handleRunOneClickWorkflow = () => executeWorkflow();
  const handleRetryFailedStep = () => executeWorkflow(currentRun);

  const handleRerenderEditedScript = async () => {
    if (!currentRun.script || runningRef.current) return;
    runningRef.current = true;
    abortControllerRef.current = new AbortController();
    const preUnlockedAudioCtx = createGestureAudioContext();
    try {
      const renderedRun = await renderAndEncode(
        currentRun,
        currentRun.script,
        undefined,
        preUnlockedAudioCtx
      );
      const completed: WorkflowRun = {
        ...renderedRun,
        status: 'awaiting_approval',
        currentStepIndex: 3,
        statusMessage: 'Updated 2D video rendered and ready.',
      };
      setCurrentRun(completed);
      upsertHistory(completed);
      setActiveTab('pipeline');
    } catch (err) {
      if (preUnlockedAudioCtx && preUnlockedAudioCtx.state !== 'closed') {
        preUnlockedAudioCtx.close().catch(() => {});
      }
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setCurrentRun((prev) => ({
        ...prev,
        status: isAbort ? 'awaiting_approval' : 'error',
        error: isAbort
          ? undefined
          : err instanceof Error
          ? err.message
          : 'Re-render failed.',
        statusMessage: isAbort
          ? 'Re-render cancelled.'
          : err instanceof Error
          ? err.message
          : 'Re-render failed.',
      }));
    } finally {
      runningRef.current = false;
    }
  };

  const handlePublishNow = async (platforms?: ('youtube' | 'instagram')[]) => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      const latest = await fetchConnections();
      await publishPlatforms(currentRun, latest, platforms);
    } finally {
      runningRef.current = false;
    }
  };

  const hasAnyConnected = Boolean(
    connections?.youtube.connected || connections?.instagram.connected
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('pipeline')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            OneClick 2D Studio
          </button>

          {/* Zone 2: 4 single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ['pipeline', 'Pipeline'],
                ['storyboard', 'Storyboard'],
                ['connections', 'Connections'],
                ['history', 'History'],
              ] as Array<[ActiveTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === id
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleRunOneClickWorkflow}
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Running Workflow...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Run 1-Click Workflow</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto">
        {(
          [
            ['pipeline', 'Pipeline'],
            ['storyboard', 'Storyboard'],
            ['connections', 'Connections'],
            ['history', 'History'],
          ] as Array<[ActiveTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Studio Workspace */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-[1fr_370px] gap-6 items-start">
        {/* Left Workspace Column */}
        <section className="flex flex-col gap-5 min-w-0">
          {activeTab === 'pipeline' && (
            <>
              {/* Hero Launch & Free Pipeline Configuration Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-xl">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
                      Automated 2D Short-Form Production
                    </h1>
                    <p className="text-sm text-slate-600 mt-1.5">
                      One click finds today&apos;s top trending internet topic, writes a
                      kinetic 2D script, synthesizes free voiceover, renders a 9:16
                      MP4, and uploads directly to YouTube Shorts &amp; Instagram Reels.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleRunOneClickWorkflow}
                    disabled={isBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Producing Video...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Run 1-Click Workflow</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Workflow Controls Row */}
                <div className="mt-5 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-500 mr-1 inline-flex items-center gap-1">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Niche</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {NICHE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => setNiche(opt.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            niche === opt.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {niche === 'bengali-moral' && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="story-duration-select"
                          className="text-xs font-medium text-slate-600"
                        >
                          Story Length
                        </label>
                        <select
                          id="story-duration-select"
                          value={storyDurationSec}
                          disabled={isBusy}
                          onChange={(e) => setStoryDurationSec(Number(e.target.value))}
                          className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500"
                        >
                          <option value={60}>~1 min</option>
                          <option value={120}>~2 min</option>
                          <option value={150}>~2.5 min</option>
                        </select>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="voice-select"
                        className="text-xs font-medium text-slate-600"
                      >
                        Voice
                      </label>
                      <select
                        id="voice-select"
                        value={voiceName}
                        disabled={isBusy}
                        onChange={(e) => setVoiceName(e.target.value)}
                        className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoPublish}
                        disabled={isBusy}
                        onChange={(e) => setAutoPublish(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Auto-upload after render</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 4-Stage Pipeline Progress Rail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {PIPELINE_STEPS.map((step) => {
                  const isDone =
                    currentRun.status === 'completed' ||
                    currentRun.currentStepIndex > step.index ||
                    (currentRun.status === 'awaiting_approval' && step.index < 3);
                  const isActive =
                    isBusy && currentRun.currentStepIndex === step.index;

                  return (
                    <div
                      key={step.index}
                      className={`bg-white border rounded-xl p-4 transition-colors ${
                        isActive
                          ? 'border-blue-500'
                          : isDone
                          ? 'border-emerald-200'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {step.title}
                        </span>
                        {isActive ? (
                          <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin shrink-0" />
                        ) : isDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{step.detail}</p>
                    </div>
                  );
                })}
              </div>

              {/* Status or Error Banner */}
              {currentRun.status !== 'idle' && (
                <div
                  className={`border rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm ${
                    currentRun.status === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : currentRun.status === 'completed'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {currentRun.status === 'error' ? (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    ) : currentRun.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                    )}
                    <span className="truncate font-medium">
                      {currentRun.statusMessage}
                    </span>
                  </div>

                  {isBusy && (
                    <button
                      type="button"
                      onClick={handleCancelWorkflow}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}

                  {currentRun.status === 'error' && (
                    <button
                      type="button"
                      onClick={handleRetryFailedStep}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Retry Step
                    </button>
                  )}

                  {currentRun.status === 'awaiting_approval' && (
                    <button
                      type="button"
                      onClick={() => handlePublishNow()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Publish Now</span>
                    </button>
                  )}
                </div>
              )}

              {/* Step 1 Output: Grounded Trend Brief */}
              {currentRun.trend ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Discovered Trend · {currentRun.trend.keyStat}</span>
                    <span className="font-mono tabular-nums">
                      {new Date(currentRun.trend.discoveredAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <h2 className="text-lg font-semibold text-slate-900 mt-1.5">
                    {currentRun.trend.headline}
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {currentRun.trend.summary}
                  </p>

                  {currentRun.trend.sources.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                      <span className="text-slate-500 font-medium">
                        Grounded Sources:
                      </span>
                      {currentRun.trend.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline truncate max-w-[240px]"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      {hasAnyConnected
                        ? 'Your publishing accounts are ready'
                        : 'Connect YouTube & Instagram for full auto-upload'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {hasAnyConnected
                        ? `YouTube: ${
                            connections?.youtube.connected
                              ? connections.youtube.accountName
                              : 'Not connected'
                          } · Instagram: ${
                            connections?.instagram.connected
                              ? connections.instagram.accountHandle
                              : 'Not connected'
                          }`
                        : 'You can run the 1-Click Workflow right now to generate & download your free 2D MP4, or connect OAuth in Connections for automatic posting.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('connections')}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Manage Connections
                  </button>
                </div>
              )}

              {/* Step 2 Output: Script & Kinetic Scenes Summary */}
              {currentRun.script && (
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {currentRun.script.title}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {currentRun.script.scenes.length} Kinetic Scenes ·{' '}
                        {currentRun.videoDurationSec
                          ? `${currentRun.videoDurationSec.toFixed(1)}s rendered`
                          : `~${currentRun.script.estimatedDurationSec}s estimated`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('storyboard')}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit Storyboard
                    </button>
                  </div>

                  <div className="mt-4 divide-y divide-slate-100">
                    {currentRun.script.scenes.map((scene, idx) => (
                      <div
                        key={scene.id}
                        className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                            <span className="font-mono tabular-nums text-slate-800 font-semibold">
                              0{idx + 1}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{scene.label}</span>
                            <span aria-hidden="true">·</span>
                            <span>{scene.visualMotif}</span>
                          </div>
                          <p className="text-sm text-slate-800 mt-1">
                            {scene.narration}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                          {scene.durationSec}s
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 4 Output: Social Publishing Status */}
              {(currentRun.videoId ||
                currentRun.status === 'publishing' ||
                currentRun.status === 'completed') && (
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 className="text-base font-semibold text-slate-900">
                      Publishing &amp; Export Results
                    </h2>
                    {currentRun.videoUrl && (
                      <a
                        href={`${currentRun.videoUrl}?download=1`}
                        download
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download MP4 Copy</span>
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* YouTube Status */}
                    <div className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Youtube className="w-4 h-4 text-red-600" />
                          <span>YouTube Shorts</span>
                        </div>
                        <span className="text-xs font-medium text-slate-600 capitalize">
                          {currentRun.youtube.status}
                        </span>
                      </div>

                      {currentRun.youtube.status === 'published' &&
                      currentRun.youtube.url ? (
                        <a
                          href={currentRun.youtube.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          <span>Watch Live on YouTube Shorts</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <p className="text-xs text-slate-600">
                          {currentRun.youtube.message ||
                            'Ready to upload once YouTube is connected.'}
                        </p>
                      )}

                      {currentRun.youtube.status !== 'published' &&
                        currentRun.videoId && (
                          <div className="flex items-center gap-2">
                            {connections?.youtube.connected ? (
                              <button
                                type="button"
                                onClick={() => handlePublishNow(['youtube'])}
                                className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                              >
                                Upload to YouTube
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveTab('connections')}
                                className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                              >
                                Connect YouTube
                              </button>
                            )}
                          </div>
                        )}
                    </div>

                    {/* Instagram Status */}
                    <div className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Instagram className="w-4 h-4 text-slate-900" />
                          <span>Instagram Reels</span>
                        </div>
                        <span className="text-xs font-medium text-slate-600 capitalize">
                          {currentRun.instagram.status}
                        </span>
                      </div>

                      {currentRun.instagram.status === 'published' &&
                      currentRun.instagram.url ? (
                        <a
                          href={currentRun.instagram.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          <span>View Live Instagram Reel</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <p className="text-xs text-slate-600">
                          {currentRun.instagram.message ||
                            'Ready to publish once Instagram Business is connected.'}
                        </p>
                      )}

                      {currentRun.instagram.status !== 'published' &&
                        currentRun.videoId && (
                          <div className="flex items-center gap-2">
                            {connections?.instagram.connected ? (
                              <button
                                type="button"
                                onClick={() => handlePublishNow(['instagram'])}
                                className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                              >
                                Publish Reel
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveTab('connections')}
                                className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                              >
                                Connect Instagram
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'storyboard' && (
            <StoryboardView
              script={currentRun.script}
              onUpdateScript={(updatedScript) =>
                setCurrentRun((prev) => ({ ...prev, script: updatedScript }))
              }
              onRerenderVideo={handleRerenderEditedScript}
              isBusy={isBusy}
            />
          )}

          {activeTab === 'connections' && (
            <ConnectionsPanel
              connections={connections}
              loading={connectionsLoading}
              onRefresh={() => void fetchConnections()}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              runs={history}
              onSelectRun={(run) => {
                setCurrentRun(run);
                setActiveTab('pipeline');
              }}
            />
          )}
        </section>

        {/* Right Sticky 9:16 Studio Monitor (Always Mounted for Canvas Capture) */}
        <div className="lg:sticky lg:top-22">
          <VideoMonitor
            canvasRef={canvasRef}
            script={currentRun.script}
            status={currentRun.status}
            renderProgress={renderProgress}
            renderElapsedSec={renderElapsedSec}
            renderTotalSec={renderTotalSec}
            videoUrl={currentRun.videoUrl}
            videoFormat={currentRun.videoFormat}
            videoDurationSec={currentRun.videoDurationSec}
            muteDuringRender={muteDuringRender}
            onToggleMuteDuringRender={() => setMuteDuringRender((m) => !m)}
            onRerender={currentRun.script && !isBusy ? handleRerenderEditedScript : undefined}
          />
        </div>
      </main>
    </div>
  );
}
