import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Info,
  RefreshCw,
} from 'lucide-react';
import { BRAND } from '../shared/brand.ts';
import { CHECK_DEFINITIONS, SCORING_CATEGORIES, type CategoryId } from '../shared/scoringConfig.ts';
import type { AuditResult, Severity } from '../shared/types.ts';
import { ScoreBar } from './StatusUI.tsx';

export type DashboardSectionId =
  | 'overview'
  | 'on_page'
  | 'technical'
  | 'content'
  | 'keywords'
  | 'ai_search'
  | 'action_plan';

interface OverviewSectionProps {
  audit: AuditResult;
  onNavigateCategory: (category: CategoryId) => void;
  onJumpToFinding: (findingId: string, category: CategoryId) => void;
  onFilterBySeverity: (severity: Severity) => void;
  onRetryAi?: () => void;
  isRetryingAi?: boolean;
}

export function OverviewSection({
  audit,
  onNavigateCategory,
  onJumpToFinding,
  onFilterBySeverity,
  onRetryAi,
  isRetryingAi,
}: OverviewSectionProps) {
  const [showScoringInfo, setShowScoringInfo] = useState(false);

  const severityCounts = {
    critical: audit.findings.filter((f) => f.severity === 'critical' && f.status !== 'passed').length,
    high: audit.findings.filter((f) => f.severity === 'high' && f.status !== 'passed').length,
    medium: audit.findings.filter((f) => f.severity === 'medium' && f.status !== 'passed').length,
    low: audit.findings.filter((f) => f.severity === 'low' && f.status !== 'passed').length,
    info: audit.findings.filter((f) => f.severity === 'info').length,
  };

  const assumptions = audit.ai.assumptions;
  const showAssumptions =
    assumptions?.isInferred &&
    (assumptions.inferredLocation ||
      assumptions.inferredAudience ||
      assumptions.inferredOffering ||
      assumptions.inferredGoal);

  return (
    <div className="space-y-6">
      {/* AI Unavailable Retry Notice */}
      {audit.ai.status !== 'ok' && !audit.isSample && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#FED7AA] dark:border-[#7C2D12] bg-[#FFF7ED] dark:bg-[#2A1C12] px-5 py-3.5 text-sm text-[#9A3412] dark:text-[#FDBA74]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">AI recommendations unavailable</p>
              <p className="text-xs mt-0.5">{audit.ai.errorMessage}</p>
            </div>
          </div>
          {onRetryAi && (
            <button
              type="button"
              onClick={onRetryAi}
              disabled={isRetryingAi}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FDBA74] dark:border-[#9A3412] bg-white dark:bg-[#101B2E] px-3.5 py-2 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#FFFBEB] dark:hover:bg-[#1B2B44] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetryingAi ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isRetryingAi ? 'Retrying…' : 'Retry AI analysis'}</span>
            </button>
          )}
        </div>
      )}

      {/* FIX THESE FIRST — primary actionable panel */}
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">Fix these first</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
              Up to three highest-priority actions ranked by access impact, severity, affected pages, and effort.
            </p>
          </div>
        </div>

        {audit.fixFirst.length === 0 ? (
          <div className="mt-4 rounded-lg bg-[#F0FDF4] dark:bg-[#0F261A] border border-[#BBF7D0] dark:border-[#166534] px-4 py-4 text-sm text-[#166534] dark:text-[#86EFAC]">
            No urgent high-priority problems were found within the inspected scope. Review the sections on the left for optional refinements.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
            {audit.fixFirst.map((act) => {
              const finding = audit.findings.find((f) => f.id === act.findingId);
              return (
                <article
                  key={act.id}
                  className="flex flex-col justify-between rounded-lg border border-[#DCE2EA] dark:border-[#243248] bg-[#F8FAFC] dark:bg-[#162338] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#526071] dark:text-[#94A3B8]">
                      <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">
                        Priority {act.priorityRank}
                      </span>
                      <span>
                        {act.effort} effort · {act.affectedCount} {act.affectedCount === 1 ? 'page' : 'pages'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9] leading-snug">
                      {act.title}
                    </h3>
                    <p className="mt-2 text-xs text-[#334155] dark:text-[#E2E8F0] leading-relaxed line-clamp-3 font-mono bg-white dark:bg-[#0C1626] border border-[#E2E8F0] dark:border-[#243248] rounded px-2.5 py-1.5">
                      {act.evidence}
                    </p>
                    <p className="mt-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                      <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Why:</span> {act.expectedBenefit}
                    </p>
                  </div>

                  {finding && (
                    <button
                      type="button"
                      onClick={() => onJumpToFinding(finding.id, finding.category)}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0C1626] dark:text-[#FF853D] hover:text-[#B45309] dark:hover:text-[#FDBA74] underline underline-offset-4 cursor-pointer self-start"
                    >
                      <span>Open finding</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Score + Coverage + Severity Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Overall Score Card */}
        <section className="lg:col-span-4 bg-[#0C1626] dark:bg-[#0E1829] border border-transparent dark:border-[#243248] text-white rounded-xl p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-300">{BRAND.scoreLabel}</p>
            <div className="mt-2 flex items-baseline gap-2.5">
              {audit.scoring.overallScore !== null ? (
                <>
                  <span className="text-5xl font-bold tabular-nums tracking-tight">
                    {audit.scoring.overallScore}
                  </span>
                  <span className="text-base text-slate-400 tabular-nums">/ 100</span>
                </>
              ) : (
                <span className="text-2xl font-bold text-white">Insufficient data</span>
              )}
            </div>

            <p className="mt-2 text-xs font-medium text-[#FF853D]">
              {audit.scoring.overallScore === null
                ? 'Overall score withheld'
                : audit.scoring.isPartial
                  ? 'Partial audit — some checks unavailable'
                  : 'All 5 categories assessed'}
            </p>

            {audit.scoring.withheldReason && (
              <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                {audit.scoring.withheldReason}
              </p>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Checks verified</span>
              <span className="font-mono tabular-nums text-white">
                {audit.scoring.verifiedChecksTotal} / {audit.scoring.applicableChecksTotal}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Not verified</span>
              <span className="font-mono tabular-nums text-white">{audit.scoring.notVerifiedTotal}</span>
            </div>
            <div className="flex justify-between">
              <span>Not applicable</span>
              <span className="font-mono tabular-nums text-white">{audit.scoring.notApplicableTotal}</span>
            </div>
            <p className="pt-2 text-[11px] text-slate-400 leading-relaxed">
              Custom diagnostic estimate, not a Google ranking score.
            </p>
          </div>
        </section>

        {/* Category Scores Grid (clickable) */}
        <section className="lg:col-span-8 bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Category breakdown</h2>
              <span className="text-xs text-[#526071] dark:text-[#94A3B8]">Click any category to open its findings</span>
            </div>

            <div className="mt-4 divide-y divide-[#E2E8F0] dark:divide-[#243248]">
              {audit.scoring.categories.map((cat) => (
                <button
                  key={cat.categoryId}
                  type="button"
                  onClick={() => onNavigateCategory(cat.categoryId)}
                  className="w-full py-3 first:pt-1 last:pb-1 flex items-center gap-4 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#162338] rounded-md px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="w-36 sm:w-44 shrink-0">
                    <p className="text-sm font-semibold text-[#0C1626] dark:text-[#F1F5F9]">{cat.label}</p>
                    <p className="text-[11px] text-[#526071] dark:text-[#94A3B8] tabular-nums">
                      Weight {Math.round(cat.weight * 100)}% · {cat.verifiedChecks}/{cat.applicableChecks} checks
                    </p>
                  </div>
                  <div className="flex-1 hidden sm:block">
                    <ScoreBar score={cat.available ? cat.score : null} />
                  </div>
                  <div className="w-24 text-right shrink-0">
                    {cat.available && cat.displayScore !== null ? (
                      <span className="text-base font-bold tabular-nums text-[#0C1626] dark:text-[#F1F5F9]">
                        {cat.displayScore}
                        <span className="text-xs font-normal text-[#64748B] dark:text-[#94A3B8]">/100</span>
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Unavailable</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Clickable Severity Counts */}
          <div className="mt-5 pt-4 border-t border-[#E2E8F0] dark:border-[#243248]">
            <p className="text-xs font-medium text-[#526071] dark:text-[#94A3B8] mb-2">Issues by severity (click to filter)</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'critical', label: 'Critical', count: severityCounts.critical, tone: 'text-[#991B1B] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215]' },
                  { id: 'high', label: 'High', count: severityCounts.high, tone: 'text-[#B91C1C] dark:text-[#F87171] border-[#FECACA] dark:border-[#7F1D1D] bg-white dark:bg-[#162338]' },
                  { id: 'medium', label: 'Medium', count: severityCounts.medium, tone: 'text-[#B45309] dark:text-[#FBBF24] border-[#FDE68A] dark:border-[#78350F] bg-white dark:bg-[#162338]' },
                  { id: 'low', label: 'Low', count: severityCounts.low, tone: 'text-[#334155] dark:text-[#CBD5E1] border-[#DCE2EA] dark:border-[#2B3B55] bg-white dark:bg-[#162338]' },
                  { id: 'info', label: 'Info / context', count: severityCounts.info, tone: 'text-[#526071] dark:text-[#94A3B8] border-[#DCE2EA] dark:border-[#2B3B55] bg-white dark:bg-[#162338]' },
                ] as const
              ).map((sev) => (
                <button
                  key={sev.id}
                  type="button"
                  onClick={() => onFilterBySeverity(sev.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-[#F8FAFC] dark:hover:bg-[#1E2F49] cursor-pointer ${sev.tone}`}
                >
                  <span>{sev.label}</span>
                  <span className="tabular-nums">{sev.count}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Plain-English Summary of Strengths & Weaknesses */}
      {audit.ai.executiveSummary && (
        <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Executive summary</h2>
          <p className="mt-2 text-sm text-[#334155] dark:text-[#CBD5E1] leading-relaxed max-w-4xl">
            {audit.ai.executiveSummary.overview}
          </p>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#E2E8F0] dark:border-[#243248]">
            <div>
              <h3 className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">What is working well</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-[#334155] dark:text-[#CBD5E1] list-disc pl-5">
                {audit.ai.executiveSummary.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#B91C1C] dark:text-[#F87171]">What is holding the site back</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-[#334155] dark:text-[#CBD5E1] list-disc pl-5">
                {audit.ai.executiveSummary.weaknesses.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Labelled AI Assumptions (if inferred from page copy) */}
      {showAssumptions && (
        <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-5">
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#526071] dark:text-[#94A3B8] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="text-xs text-[#334155] dark:text-[#CBD5E1] space-y-1.5 flex-1">
              <p className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">
                Assumptions inferred from page copy (re-run with tailored inputs to correct)
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {assumptions.inferredOffering && <span><span className="text-[#526071] dark:text-[#94A3B8]">Offering:</span> {assumptions.inferredOffering}</span>}
                {assumptions.inferredAudience && <span><span className="text-[#526071] dark:text-[#94A3B8]">Audience:</span> {assumptions.inferredAudience}</span>}
                {assumptions.inferredLocation && <span><span className="text-[#526071] dark:text-[#94A3B8]">Location:</span> {assumptions.inferredLocation}</span>}
                {assumptions.inferredGoal && <span><span className="text-[#526071] dark:text-[#94A3B8]">Goal:</span> {assumptions.inferredGoal}</span>}
                {assumptions.inferredLanguage && <span><span className="text-[#526071] dark:text-[#94A3B8]">Language:</span> {assumptions.inferredLanguage}</span>}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Transparent "How scoring works" expandable panel */}
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowScoringInfo((prev) => !prev)}
          aria-expanded={showScoringInfo}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#F8FAFC] dark:hover:bg-[#162338] cursor-pointer"
        >
          <div>
            <h2 className="text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9]">How scoring works</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8]">
              Exact category weights, named checklists, and formula used to compute the MarketRizz audit score.
            </p>
          </div>
          {showScoringInfo ? (
            <ChevronUp className="h-4 w-4 text-[#526071] dark:text-[#94A3B8] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#526071] dark:text-[#94A3B8] shrink-0" aria-hidden="true" />
          )}
        </button>

        {showScoringInfo && (
          <div className="px-6 pb-6 pt-2 border-t border-[#E2E8F0] dark:border-[#243248] space-y-5 text-xs text-[#334155] dark:text-[#CBD5E1]">
            <p className="leading-relaxed">
              Every score is computed deterministically in application code — never chosen by Gemini.
              Each eligible check scores <strong className="text-[#0C1626] dark:text-[#F1F5F9]">Pass = 1</strong>, <strong className="text-[#0C1626] dark:text-[#F1F5F9]">Needs improvement = 0.5</strong>, or <strong className="text-[#0C1626] dark:text-[#F1F5F9]">Fail = 0</strong>.
              <strong className="text-[#0C1626] dark:text-[#F1F5F9]"> Not applicable</strong> and <strong className="text-[#0C1626] dark:text-[#F1F5F9]">Not verified</strong> items are excluded from the grade and counted separately.
              Keywords are kept outside the score as recommendations, and no check is counted twice.
              For Performance, available mobile and desktop Lighthouse lab scores (0–100) are averaged directly.
              If fewer than two categories can be assessed or the main page cannot be read, the overall score is withheld as <strong className="text-[#0C1626] dark:text-[#F1F5F9]">Insufficient data</strong>.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#CBD5E1] dark:border-[#334155] text-[#0C1626] dark:text-[#F1F5F9]">
                    <th className="py-2 pr-4 font-semibold">Category</th>
                    <th className="py-2 pr-4 font-semibold text-right">Weight</th>
                    <th className="py-2 font-semibold">Checklist items & criteria</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#243248]">
                  {SCORING_CATEGORIES.map((cat) => {
                    const defs = CHECK_DEFINITIONS.filter((d) => d.category === cat.id);
                    return (
                      <tr key={cat.id} className="align-top">
                        <td className="py-3 pr-4 font-semibold text-[#0C1626] dark:text-[#F1F5F9] whitespace-nowrap">{cat.label}</td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">{Math.round(cat.weight * 100)}%</td>
                        <td className="py-3 space-y-1.5">
                          {defs.map((d) => (
                            <div key={d.id}>
                              <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">{d.name}</span>{' '}
                              <span className="text-[#64748B] dark:text-[#94A3B8]">({d.scope}-level · {d.evaluator})</span>:{' '}
                              <span>{d.criteria.pass}</span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
