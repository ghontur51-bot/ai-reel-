import React from 'react';
import { Download, ExternalLink, Play } from 'lucide-react';
import type { WorkflowRun } from '../types/workflow';

interface HistoryViewProps {
  runs: WorkflowRun[];
  onSelectRun: (run: WorkflowRun) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ runs, onSelectRun }) => {
  if (runs.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No Workflow Runs Yet
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Every completed 1-Click video run, generated script, and platform upload link
          will be tracked here.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Production History
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {runs.length} {runs.length === 1 ? 'video' : 'videos'} produced in this
            studio session
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="py-3 px-6">Topic &amp; Title</th>
              <th className="py-3 px-4">Created</th>
              <th className="py-3 px-4">Duration</th>
              <th className="py-3 px-4">YouTube</th>
              <th className="py-3 px-4">Instagram</th>
              <th className="py-3 px-6 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {runs.map((run) => (
              <tr key={run.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="py-3.5 px-6 max-w-xs">
                  <div className="font-medium text-slate-900 truncate">
                    {run.script?.title || run.trend?.headline || 'Untitled Run'}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {run.trend?.headline || run.statusMessage}
                  </div>
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                  {new Date(run.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-700 font-mono tabular-nums whitespace-nowrap">
                  {run.videoDurationSec
                    ? `${run.videoDurationSec.toFixed(1)}s`
                    : run.script?.estimatedDurationSec
                    ? `~${run.script.estimatedDurationSec}s`
                    : '—'}
                </td>
                <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                  {run.youtube.status === 'published' && run.youtube.url ? (
                    <a
                      href={run.youtube.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                    >
                      <span>Published</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : run.youtube.status === 'error' ? (
                    <span className="text-red-600 font-medium">Failed</span>
                  ) : run.youtube.status === 'skipped' ? (
                    <span className="text-slate-500">Not linked</span>
                  ) : (
                    <span className="text-slate-500">{run.youtube.status}</span>
                  )}
                </td>
                <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                  {run.instagram.status === 'published' && run.instagram.url ? (
                    <a
                      href={run.instagram.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                    >
                      <span>Published</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : run.instagram.status === 'error' ? (
                    <span className="text-red-600 font-medium">Failed</span>
                  ) : run.instagram.status === 'skipped' ? (
                    <span className="text-slate-500">Not linked</span>
                  ) : (
                    <span className="text-slate-500">{run.instagram.status}</span>
                  )}
                </td>
                <td className="py-3.5 px-6 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRun(run)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Load</span>
                    </button>
                    {run.videoUrl && (
                      <a
                        href={`${run.videoUrl}?download=1`}
                        download
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                      >
                        <Download className="w-3 h-3" />
                        <span>MP4</span>
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
