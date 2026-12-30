import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';
import type { AuditResult } from '../shared/types.ts';
import { FindingsExplorer } from './FindingsExplorer.tsx';
import { CopyButton } from './StatusUI.tsx';

export function ContentSection({
  audit,
  highlightedFindingId,
}: {
  audit: AuditResult;
  highlightedFindingId?: string | null;
}) {
  const assessment = audit.ai.contentAssessment;
  const improvements = audit.ai.contentImprovements;
  const ideas = audit.ai.contentIdeas;

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">Content assessment</h2>
        {!assessment ? (
          <p className="mt-3 text-sm text-[#526071] dark:text-[#94A3B8]">
            Content critique requires Gemini editorial analysis. Retry AI analysis from Overview if unavailable.
          </p>
        ) : (
          <>
            <dl className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">What the page offers</dt>
                <dd className="mt-1 text-[#0C1626] dark:text-[#F1F5F9]">{assessment.offerSummary}</dd>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">Who it addresses</dt>
                <dd className="mt-1 text-[#0C1626] dark:text-[#F1F5F9]">{assessment.audienceSummary}</dd>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">Primary call to action</dt>
                <dd className="mt-1 text-[#0C1626] dark:text-[#F1F5F9]">{assessment.ctaSummary}</dd>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-4">
                <dt className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">Goal comparison</dt>
                <dd className="mt-1 text-[#0C1626] dark:text-[#F1F5F9]">{assessment.goalComparison}</dd>
              </div>
            </dl>

            {assessment.quotedPassages.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[#E2E8F0] dark:border-[#243248]">
                <h3 className="text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9]">Quoted passages from fetched copy</h3>
                <div className="mt-3 space-y-3">
                  {assessment.quotedPassages.map((qp, i) => (
                    <div key={i} className="rounded-lg border border-[#E2E8F0] dark:border-[#243248] p-3.5 text-xs">
                      <p className="font-semibold text-[#526071] dark:text-[#94A3B8]">
                        {qp.label} <span className="font-mono font-normal">· {qp.url}</span>
                      </p>
                      <blockquote className="mt-1.5 font-mono text-[#0C1626] dark:text-[#E2E8F0] bg-[#F8FAFC] dark:bg-[#162338] rounded px-3 py-2">
                        &ldquo;{qp.quote}&rdquo;
                      </blockquote>
                      <p className="mt-1.5 text-[#334155] dark:text-[#CBD5E1]">{qp.critique}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Up to 5 high-value improvements */}
      {improvements.length > 0 && (
        <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
          <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">High-value content improvements</h3>
          <div className="mt-4 space-y-4">
            {improvements.map((imp, idx) => (
              <article key={idx} className="rounded-lg border border-[#DCE2EA] dark:border-[#243248] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9]">{imp.title}</h4>
                  <span className="text-xs text-[#526071] dark:text-[#94A3B8]">
                    {imp.isProposedNewPage ? 'Proposed new page · ' : ''}
                    {imp.type.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-3">
                    <p className="font-semibold text-[#526071] dark:text-[#94A3B8]">Before (verified excerpt)</p>
                    <p className="mt-1 font-mono text-[#334155] dark:text-[#E2E8F0]">{imp.beforeQuote}</p>
                  </div>
                  <div className="rounded bg-white dark:bg-[#0C1626] border border-[#CBD5E1] dark:border-[#2B3B55] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Suggested improvement</p>
                      <CopyButton text={imp.afterSuggestion} label="Copy" />
                    </div>
                    <p className="mt-1 text-[#0C1626] dark:text-[#F1F5F9] leading-relaxed">{imp.afterSuggestion}</p>
                  </div>
                </div>
                <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                  <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Why it matters:</span> {imp.whyItMatters}
                </p>
                {imp.missingFactRequest && (
                  <p className="text-xs rounded bg-[#FFF7ED] dark:bg-[#2A1C12] border border-[#FED7AA] dark:border-[#7C2D12] px-3 py-2 text-[#9A3412] dark:text-[#FDBA74]">
                    <span className="font-semibold">Fact needed from business:</span> {imp.missingFactRequest}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Content / Article Ideas */}
      {ideas.length > 0 && (
        <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
          <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Article & landing-page ideas</h3>
          <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
            No prices, awards, client results, or testimonials are invented. Supply verified business facts wherever flagged.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {ideas.map((idea, idx) => (
              <article key={idx} className="rounded-lg border border-[#DCE2EA] dark:border-[#243248] p-4 space-y-2">
                <p className="text-xs text-[#526071] dark:text-[#94A3B8]">
                  {idea.format} · {idea.intent} · Audience: {idea.audience}
                </p>
                <h4 className="text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9]">{idea.workingTitle}</h4>
                <ul className="list-disc pl-5 text-xs text-[#334155] dark:text-[#CBD5E1] space-y-0.5">
                  {idea.outline.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
                <p className="text-xs text-[#0C1626] dark:text-[#F1F5F9] pt-1">
                  <span className="font-semibold">Next step:</span> {idea.nextStep}
                </p>
                {idea.missingFactRequest && (
                  <p className="text-xs text-[#9A3412] dark:text-[#FDBA74] bg-[#FFF7ED] dark:bg-[#2A1C12] border border-[#FED7AA] dark:border-[#7C2D12] rounded px-2.5 py-1.5">
                    <span className="font-semibold">Fact needed:</span> {idea.missingFactRequest}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <FindingsExplorer
        findings={audit.findings}
        fixedCategory="content"
        highlightedFindingId={highlightedFindingId}
        title="Content quality findings"
      />
    </div>
  );
}

type SortKey = 'keyword' | 'topic' | 'intent' | 'relevance' | 'targetPage';

export function KeywordsSection({
  audit,
  onExportCsv,
  isExporting,
}: {
  audit: AuditResult;
  onExportCsv: () => void;
  isExporting: boolean;
}) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'observed' | 'ai_opportunity'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('relevance');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const relevanceRank = { High: 3, Medium: 2, Low: 1 };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = audit.ai.keywords.filter((k) => {
      if (sourceFilter !== 'all' && k.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        k.keyword.toLowerCase().includes(q) ||
        k.topic.toLowerCase().includes(q) ||
        k.intent.toLowerCase().includes(q) ||
        k.targetPage.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'relevance') {
        cmp = relevanceRank[a.relevance] - relevanceRank[b.relevance];
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [audit.ai.keywords, search, sourceFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(key !== 'relevance');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedText = audit.ai.keywords
    .filter((k) => selectedIds.has(k.id))
    .map((k) => k.keyword)
    .join('\n');

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">Keyword opportunities</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5 max-w-2xl">
              Kept outside the MarketRizz audit score as recommendations. Relevance is an editorial judgement — search volume, CPC, difficulty, and ranking metrics are intentionally omitted without a connected live data provider.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.size > 0 && (
              <CopyButton text={selectedText} label={`Copy selected (${selectedIds.size})`} />
            )}
            <button
              type="button"
              onClick={onExportCsv}
              disabled={isExporting || audit.ai.keywords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#162338] px-3.5 py-2 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E2F49] cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export keywords as CSV</span>
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search keywords, topics, or pages…"
              aria-label="Search keywords"
              className="w-full h-9 pl-9 pr-3 rounded-md border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-xs text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#162338] rounded-lg" role="group" aria-label="Keyword source filter">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'observed', label: 'Observed on page' },
                { id: 'ai_opportunity', label: 'AI-generated' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sourceFilter === opt.id
                    ? 'bg-white dark:bg-[#0C1626] text-[#0C1626] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#526071] dark:text-[#94A3B8] hover:text-[#0C1626] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        {rows.length === 0 ? (
          <div className="mt-6 text-center py-8 border-t border-[#E2E8F0] dark:border-[#243248] text-sm text-[#526071] dark:text-[#94A3B8]">
            {audit.ai.keywords.length === 0
              ? 'No keyword ideas available yet. Run or retry Gemini analysis to populate this table.'
              : 'No keywords match your search filter.'}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#CBD5E1] dark:border-[#334155] text-[#526071] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-2 w-8">
                    <span className="sr-only">Select</span>
                  </th>
                  {(
                    [
                      ['keyword', 'Keyword'],
                      ['topic', 'Topic'],
                      ['intent', 'Intent'],
                      ['relevance', 'Relevance'],
                      ['targetPage', 'Target page'],
                    ] as Array<[SortKey, string]>
                  ).map(([key, label]) => (
                    <th key={key} className="py-2.5 pr-4 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(key)}
                        className="inline-flex items-center gap-1 hover:text-[#0C1626] dark:hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <span>{label}</span>
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                  ))}
                  <th className="py-2.5 pr-4 font-semibold">Suggested placement</th>
                  <th className="py-2.5 font-semibold">Reason & source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#243248]">
                {rows.map((k) => (
                  <tr key={k.id} className="align-top hover:bg-[#F8FAFC] dark:hover:bg-[#162338]">
                    <td className="py-3 pr-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(k.id)}
                        onChange={() => toggleSelect(k.id)}
                        aria-label={`Select ${k.keyword}`}
                        className="h-4 w-4 accent-[#0C1626] dark:accent-[#FF853D]"
                      />
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">{k.keyword}</p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {k.isPrimaryForPage ? 'Primary for page' : 'Supporting'}
                        {k.localVariation ? ' · Local' : ''}
                      </p>
                      {k.variants.length > 0 && (
                        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                          Variants: {k.variants.join(', ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">{k.topic}</td>
                    <td className="py-3 pr-4 text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">{k.intent}</td>
                    <td className="py-3 pr-4 font-semibold text-[#0C1626] dark:text-[#F1F5F9] whitespace-nowrap">{k.relevance}</td>
                    <td className="py-3 pr-4 font-mono text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">{k.targetPage}</td>
                    <td className="py-3 pr-4 text-[#334155] dark:text-[#CBD5E1]">{k.suggestedPlacement}</td>
                    <td className="py-3 text-[#475569] dark:text-[#CBD5E1] max-w-xs">
                      <p>{k.reason}</p>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        Source: {k.source === 'observed' ? 'Observed on page' : 'AI-generated opportunity'}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
