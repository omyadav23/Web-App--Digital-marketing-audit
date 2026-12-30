import type { ActionBucket, AuditResult, TaskStatus } from '../shared/types.ts';
import { FindingsExplorer } from './FindingsExplorer.tsx';
import { CopyButton, OriginLabel } from './StatusUI.tsx';

export function AiSearchSection({
  audit,
  highlightedFindingId,
}: {
  audit: AuditResult;
  highlightedFindingId?: string | null;
}) {
  const aiSearch = audit.ai.aiSearch;

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">AI search readiness estimate</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
              Assesses how clearly readers and search systems can identify the business, understand its services, and find verified answers.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg bg-[#F4F6F9] dark:bg-[#162338] border border-[#DCE2EA] dark:border-[#243248] px-4 py-3 text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
          <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Limits of this estimate:</span> MarketRizz does not measure mentions, citations, or rankings in Google AI Overviews, Gemini, ChatGPT, or Perplexity. Special AI files, FAQ schema, or fixed answer lengths are not presented as mandatory.
        </div>

        {!aiSearch ? (
          <p className="mt-5 text-sm text-[#526071] dark:text-[#94A3B8]">
            AI search readiness questions require Gemini analysis. Retry AI analysis from Overview if unavailable.
          </p>
        ) : (
          <>
            <dl className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Business & entity consistency</dt>
                <dd className="mt-1 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">{aiSearch.entityAssessment}</dd>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Direct answers</dt>
                <dd className="mt-1 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">{aiSearch.directAnswerAssessment}</dd>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Evidence & claim support</dt>
                <dd className="mt-1 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">{aiSearch.claimSupportAssessment}</dd>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Authorship, dates & schema alignment</dt>
                <dd className="mt-1 text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  {aiSearch.authorshipAndDatesNote} {aiSearch.visibleVsSchemaNote}
                </dd>
              </div>
            </dl>

            {/* 3–5 Customer Questions */}
            <div className="mt-6 pt-5 border-t border-[#E2E8F0] dark:border-[#243248]">
              <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Realistic customer questions</h3>
              <div className="mt-3 space-y-3">
                {aiSearch.questions.map((q, idx) => (
                  <article key={idx} className="rounded-lg border border-[#DCE2EA] dark:border-[#243248] p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9]">{q.question}</h4>
                      <span
                        className={`font-semibold ${
                          q.answeredStatus === 'answered'
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : q.answeredStatus === 'partial'
                              ? 'text-[#B45309] dark:text-[#FBBF24]'
                              : 'text-[#B91C1C] dark:text-[#F87171]'
                        }`}
                      >
                        {q.answeredStatus === 'answered'
                          ? 'Answered on page'
                          : q.answeredStatus === 'partial'
                            ? 'Partially answered'
                            : 'Not answered (gap)'}
                      </span>
                    </div>

                    {q.supportingExcerpt && (
                      <blockquote className="font-mono bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] rounded px-3 py-2 text-[#334155] dark:text-[#E2E8F0]">
                        &ldquo;{q.supportingExcerpt}&rdquo;
                      </blockquote>
                    )}

                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1">
                        <p className="font-semibold text-[#526071] dark:text-[#94A3B8]">Suggested concise answer</p>
                        <p className="mt-0.5 text-[#0C1626] dark:text-[#F1F5F9] leading-relaxed">{q.suggestedAnswer}</p>
                      </div>
                      <CopyButton text={q.suggestedAnswer} label="Copy answer" />
                    </div>

                    {q.informationGap && (
                      <p className="rounded bg-[#FFF7ED] dark:bg-[#2A1C12] border border-[#FED7AA] dark:border-[#7C2D12] px-3 py-2 text-[#9A3412] dark:text-[#FDBA74]">
                        <span className="font-semibold">Information gap:</span> {q.informationGap}
                      </p>
                    )}

                    <p className="text-[#526071] dark:text-[#94A3B8]">
                      Recommended placement: <span className="font-mono text-[#0C1626] dark:text-[#F1F5F9]">{q.recommendedPage}</span> · {q.recommendedSection}
                    </p>
                  </article>
                ))}
              </div>
            </div>

            {/* Structured Data Recommendations */}
            {aiSearch.structuredDataSuggestions.length > 0 && (
              <div className="mt-6 pt-5 border-t border-[#E2E8F0] dark:border-[#243248]">
                <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Structured data suggestions</h3>
                <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
                  Suggested only where markup matches visible page content. Valid JSON syntax does not guarantee rich-result eligibility.
                </p>
                <div className="mt-3 space-y-3">
                  {aiSearch.structuredDataSuggestions.map((sd, i) => (
                    <div key={i} className="rounded-lg border border-[#E2E8F0] dark:border-[#243248] bg-[#F8FAFC] dark:bg-[#162338] p-4 text-xs space-y-1">
                      <p className="font-bold text-[#0C1626] dark:text-[#F1F5F9]">{sd.schemaType} · <span className="font-normal text-[#526071] dark:text-[#94A3B8]">{sd.currentStatus}</span></p>
                      <p className="text-[#334155] dark:text-[#CBD5E1]">{sd.recommendation}</p>
                      <p className="text-[#526071] dark:text-[#94A3B8]">{sd.featureEligibilityNote}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <FindingsExplorer
        findings={audit.findings}
        fixedCategory="ai_search"
        highlightedFindingId={highlightedFindingId}
        title="AI search readiness findings"
      />
    </div>
  );
}

const BUCKET_META: Array<{ id: ActionBucket; title: string; subtitle: string }> = [
  { id: 'today', title: 'Today', subtitle: 'Public access blockers and high-impact low-effort fixes.' },
  { id: 'next_7_days', title: 'Next 7 days', subtitle: 'Important technical, on-page, and performance improvements.' },
  { id: 'next_30_days', title: 'Next 30 days', subtitle: 'Larger content depth, internal linking, and editorial opportunities.' },
];

export function ActionPlanSection({
  audit,
  taskStatuses,
  onUpdateTaskStatus,
}: {
  audit: AuditResult;
  taskStatuses: Record<string, TaskStatus>;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
}) {
  const doneCount = audit.actionPlan.filter((a) => taskStatuses[a.id] === 'done').length;

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">Action plan</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
              Task progress is saved locally for this audit only. Marking a task <strong className="text-[#0C1626] dark:text-[#F1F5F9]">Done</strong> does not change measured scores — run a fresh audit after publishing changes.
            </p>
          </div>
          <p className="text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] tabular-nums">
            {doneCount} of {audit.actionPlan.length} marked done
          </p>
        </div>
      </section>

      {audit.actionPlan.length === 0 ? (
        <div className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-8 text-center text-sm text-[#526071] dark:text-[#94A3B8]">
          No open action items were generated for this audit snapshot.
        </div>
      ) : (
        BUCKET_META.map((bucket) => {
          const items = audit.actionPlan.filter((a) => a.bucket === bucket.id);
          if (items.length === 0) return null;
          return (
            <section key={bucket.id} className="space-y-3">
              <div>
                <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">
                  {bucket.title}{' '}
                  <span className="text-sm font-normal text-[#526071] dark:text-[#94A3B8] tabular-nums">({items.length})</span>
                </h3>
                <p className="text-xs text-[#526071] dark:text-[#94A3B8]">{bucket.subtitle}</p>
              </div>

              <div className="space-y-3">
                {items.map((act) => {
                  const status = taskStatuses[act.id] || 'todo';
                  return (
                    <article
                      key={act.id}
                      className={`bg-white dark:bg-[#101B2E] border rounded-xl p-5 transition-opacity ${
                        status === 'done'
                          ? 'border-[#BBF7D0] dark:border-[#166534] bg-[#F8FAFC] dark:bg-[#0F261A]/40 opacity-85'
                          : 'border-[#DCE2EA] dark:border-[#243248]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#526071] dark:text-[#94A3B8]">
                            <OriginLabel origin={act.origin} />
                            <span aria-hidden="true">·</span>
                            <span>Owner: {act.owner}</span>
                            <span aria-hidden="true">·</span>
                            <span>Effort: {act.effort}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {act.affectedCount} {act.affectedCount === 1 ? 'page' : 'pages'}
                            </span>
                          </div>
                          <h4 className={`text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9] ${status === 'done' ? 'line-through text-[#526071] dark:text-[#94A3B8]' : ''}`}>
                            {act.title}
                          </h4>
                          <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">{act.priorityReason}</p>
                        </div>

                        {/* Accessible status segmented buttons */}
                        <div
                          className="flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#162338] rounded-lg shrink-0"
                          role="group"
                          aria-label={`Task status for ${act.title}`}
                        >
                          {(
                            [
                              ['todo', 'To do'],
                              ['in_progress', 'In progress'],
                              ['done', 'Done'],
                            ] as Array<[TaskStatus, string]>
                          ).map(([val, lbl]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => onUpdateTaskStatus(act.id, val)}
                              aria-pressed={status === val}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                                status === val
                                  ? val === 'done'
                                    ? 'bg-[#15803D] text-white'
                                    : 'bg-white dark:bg-[#0C1626] text-[#0C1626] dark:text-[#F1F5F9] shadow-xs'
                                  : 'text-[#526071] dark:text-[#94A3B8] hover:text-[#0C1626] dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-[#E2E8F0] dark:border-[#243248] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#526071] dark:text-[#94A3B8]">What to change</p>
                          <p className="mt-0.5 text-[#0C1626] dark:text-[#F1F5F9]">{act.specificFix}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-[#526071] dark:text-[#94A3B8]">How to verify</p>
                          <p className="mt-0.5 text-[#334155] dark:text-[#CBD5E1]">{act.verifyStep}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
