import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { VideoScene, VideoScript, VisualMotif } from '../types/workflow';

interface StoryboardViewProps {
  script?: VideoScript;
  onUpdateScript: (updated: VideoScript) => void;
  onRerenderVideo: () => void;
  isBusy: boolean;
}

const MOTIF_OPTIONS: Array<{ value: VisualMotif; label: string }> = [
  { value: 'kinetic-burst', label: 'Kinetic Burst' },
  { value: 'neural-nodes', label: 'Neural Network' },
  { value: 'trend-chart', label: 'Trend Line Chart' },
  { value: 'terminal-card', label: 'Terminal Card' },
  { value: 'versus-split', label: 'Before vs Now' },
  { value: 'orbital-badges', label: 'Orbital Rings' },
  { value: 'alert-pulse', label: 'Alert Pulse' },
  { value: 'cartoon-story', label: '2D Cartoon Story' },
  { value: 'culinary-prep', label: 'Culinary Chop & Prep' },
  { value: 'culinary-simmer', label: 'Culinary Sizzle & Simmer' },
  { value: 'culinary-plate', label: 'Culinary Plated Reveal' },
  { value: 'exam-board', label: 'Exam Classroom Board' },
  { value: 'question-reveal', label: 'Madhyamik Question Card' },
];

export const StoryboardView: React.FC<StoryboardViewProps> = ({
  script,
  onUpdateScript,
  onRerenderVideo,
  isBusy,
}) => {
  if (!script) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No Storyboard Generated Yet
        </h2>
        <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
          Run the 1-Click Workflow to discover a trending topic and automatically draft
          a 5-scene 2D kinetic video storyboard.
        </p>
      </div>
    );
  }

  const updateScene = (index: number, patch: Partial<VideoScene>) => {
    const nextScenes = script.scenes.map((scene, idx) =>
      idx === index ? { ...scene, ...patch } : scene
    );
    const fullNarration = nextScenes.map((s) => s.narration.trim()).join(' ');
    const estimatedDurationSec = nextScenes.reduce(
      (sum, s) => sum + Number(s.durationSec || 5),
      0
    );
    onUpdateScript({
      ...script,
      scenes: nextScenes,
      fullNarration,
      estimatedDurationSec,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{script.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {script.scenes.length} Scenes · ~{script.estimatedDurationSec}s Total
              Duration
            </p>
          </div>
          <button
            type="button"
            onClick={onRerenderVideo}
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-synthesize Voice &amp; Re-render Video</span>
          </button>
        </div>

        {/* Platform Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 pt-5 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              YouTube Shorts Title
            </label>
            <input
              type="text"
              value={script.youtubeTitle}
              onChange={(e) =>
                onUpdateScript({ ...script, youtubeTitle: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Instagram Reels Caption
            </label>
            <input
              type="text"
              value={script.instagramCaption}
              onChange={(e) =>
                onUpdateScript({ ...script, instagramCaption: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Scene Timeline Cards */}
      <div className="flex flex-col gap-3">
        {script.scenes.map((scene, idx) => (
          <div
            key={scene.id}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-6 h-6 rounded-md border border-slate-200 shrink-0"
                  style={{ backgroundColor: scene.theme.bg }}
                  title={`Theme background ${scene.theme.bg}`}
                />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    0{idx + 1}. {scene.label}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {scene.captionBadge} · {scene.durationSec}s · Highlight:{' '}
                    {scene.highlightWord}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-500">Visual Motif</label>
                <select
                  value={scene.visualMotif}
                  onChange={(e) =>
                    updateScene(idx, {
                      visualMotif: e.target.value as VisualMotif,
                    })
                  }
                  className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500"
                >
                  {MOTIF_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Spoken Narration
                </label>
                <textarea
                  rows={2}
                  value={scene.narration}
                  onChange={(e) => updateScene(idx, { narration: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  On-Screen Kinetic Words
                </label>
                <input
                  type="text"
                  value={scene.headlineWords.join(' ')}
                  onChange={(e) =>
                    updateScene(idx, {
                      headlineWords: e.target.value.split(/\s+/).filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
                  <span>Callout: {scene.statCallout || 'None'}</span>
                  <span
                    className="inline-block w-3 h-3 rounded-sm"
                    style={{ backgroundColor: scene.theme.accent }}
                  />
                </div>
              </div>
            </div>

            {scene.cartoon && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <span className="font-medium text-slate-500">
                    Scene Direction:{' '}
                  </span>
                  <span className="font-mono text-slate-700">
                    {scene.cartoon.environment} · {scene.cartoon.camera} ·{' '}
                    {scene.cartoon.action} ({scene.cartoon.emotion})
                  </span>
                </div>
                {scene.cartoon.dialogue && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Speech Bubble ({scene.cartoon.dialogue.speakerName})
                    </label>
                    <input
                      type="text"
                      value={scene.cartoon.dialogue.line}
                      onChange={(e) =>
                        updateScene(idx, {
                          cartoon: {
                            ...scene.cartoon!,
                            dialogue: {
                              ...scene.cartoon!.dialogue!,
                              line: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}
                {scene.cartoon.questionText && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {scene.cartoon.questionNumber || 'Madhyamik Question'} ({scene.cartoon.markWeight || '৫ নম্বর'})
                    </label>
                    <input
                      type="text"
                      value={scene.cartoon.questionText}
                      onChange={(e) =>
                        updateScene(idx, {
                          cartoon: {
                            ...scene.cartoon!,
                            questionText: e.target.value,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-amber-50 border border-amber-200 rounded-md focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}
              </div>
            )}

            {scene.recipeStep && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Ingredients: {scene.recipeStep.ingredients.join(', ') || 'None'}
                </span>
                {scene.recipeStep.tempOrTime && (
                  <span className="font-mono font-semibold text-amber-700">
                    {scene.recipeStep.tempOrTime}
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
