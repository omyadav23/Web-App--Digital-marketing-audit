import { CheckCircle2, Loader2, X } from 'lucide-react';
import { BRAND } from '../shared/brand.ts';
import type { AuditProgressEvent, AuditStage } from '../shared/types.ts';
import { ThemeToggle, type ThemeMode } from './ThemeToggle.tsx';

const STAGES: Array<{ id: AuditStage; label: string; detail: string }> = [
  { id: 'fetching', label: 'Fetching pages', detail: 'Checking robots.txt and reading public HTML responses.' },
  { id: 'inspecting', label: 'Inspecting HTML', detail: 'Extracting headings, metadata, links, images, and JSON-LD.' },
  { id: 'performance', label: 'Measuring performance', detail: 'Running mobile and desktop PageSpeed Insights lab tests.' },
  { id: 'analyzing', label: 'Generating recommendations', detail: 'Running evidence-backed editorial analysis with Gemini.' },
  { id: 'preparing', label: 'Preparing the report', detail: 'Computing MarketRizz audit score and prioritising actions.' },
];

interface AuditProgressViewProps {
  targetUrl: string;
  progress: AuditProgressEvent | null;
  onCancel: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function AuditProgressView({
  targetUrl,
  progress,
  onCancel,
  theme,
  onToggleTheme,
}: AuditProgressViewProps) {
  const currentStage = progress?.stage || 'fetching';
  const currentIdx = Math.max(
    0,
    STAGES.findIndex((s) => s.id === currentStage)
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#080F1B] text-[#0C1626] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200">
      <header className="bg-[#0C1626] text-white border-b border-white/10">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <span className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">{BRAND.name}</span>
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="navyHeader" />
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel audit</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-2xl px-5 sm:px-8 py-14">
        <div className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6 sm:p-8">
          <h1 className="text-xl font-bold text-[#0C1626] dark:text-[#F1F5F9]">Auditing website</h1>
          <p className="mt-1 text-sm font-mono text-[#526071] dark:text-[#94A3B8] break-all">{targetUrl}</p>

          {/* Real server-reported page counts */}
          <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#E2E8F0] dark:border-[#243248] py-4 text-center">
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#0C1626] dark:text-[#F1F5F9]">
                {progress?.pagesChecked ?? 0}
                <span className="text-sm font-normal text-[#64748B] dark:text-[#94A3B8]">
                  /{progress?.pagesTarget ?? 1}
                </span>
              </p>
              <p className="text-xs text-[#526071] dark:text-[#94A3B8]">Pages checked</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#0C1626] dark:text-[#F1F5F9]">
                {progress?.pagesSkipped ?? 0}
              </p>
              <p className="text-xs text-[#526071] dark:text-[#94A3B8]">Skipped</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#0C1626] dark:text-[#F1F5F9]">
                {progress?.pagesFailed ?? 0}
              </p>
              <p className="text-xs text-[#526071] dark:text-[#94A3B8]">Blocked / failed</p>
            </div>
          </div>

          {/* Stage list driven purely by real server events */}
          <ol className="mt-6 space-y-4">
            {STAGES.map((stage, idx) => {
              const isDone = idx < currentIdx;
              const isActive = idx === currentIdx;
              return (
                <li key={stage.id} className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {isDone ? (
                      <CheckCircle2 className="h-5 w-5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                    ) : isActive ? (
                      <Loader2 className="h-5 w-5 text-[#FF853D] animate-spin" aria-hidden="true" />
                    ) : (
                      <div className="h-5 w-5 rounded-full border-2 border-[#CBD5E1] dark:border-[#334155]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-semibold ${
                        isActive
                          ? 'text-[#0C1626] dark:text-[#F1F5F9]'
                          : isDone
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : 'text-[#64748B] dark:text-[#64748B]'
                      }`}
                    >
                      {stage.label}
                    </p>
                    <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
                      {isActive && progress?.message ? progress.message : stage.detail}
                    </p>
                    {isActive && progress?.activeUrl && (
                      <p className="mt-1 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {progress.activeUrl}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-8 pt-5 border-t border-[#E2E8F0] dark:border-[#243248] flex items-center justify-between gap-4">
            <p className="text-xs text-[#526071] dark:text-[#94A3B8]">
              Progress reflects real server stages only — no simulated timers.
            </p>
            <button
              type="button"
              onClick={onCancel}
              className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171] whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
