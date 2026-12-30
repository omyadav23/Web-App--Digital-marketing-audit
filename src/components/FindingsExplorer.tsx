import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Filter } from 'lucide-react';
import { SCORING_CATEGORIES, type CategoryId } from '../shared/scoringConfig.ts';
import type { AuditFinding, FindingStatus, Severity } from '../shared/types.ts';
import { OriginLabel, safeHref, SeverityLabel, StatusLabel } from './StatusUI.tsx';

interface FindingsExplorerProps {
  findings: AuditFinding[];
  fixedCategory?: CategoryId;
  initialSeverity?: Severity | 'all';
  highlightedFindingId?: string | null;
  title?: string;
}

export function FindingsExplorer({
  findings,
  fixedCategory,
  initialSeverity = 'all',
  highlightedFindingId,
  title = 'Detailed findings',
}: FindingsExplorerProps) {
  const [urlFilter, setUrlFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>(fixedCategory || 'all');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>(initialSeverity);
  const [statusFilter, setStatusFilter] = useState<FindingStatus | 'all'>('all');
  const [expandedUrls, setExpandedUrls] = useState<Record<string, boolean>>({});

  const availableUrls = useMemo(() => {
    const set = new Set<string>();
    for (const f of findings) {
      if (f.sourceUrl) set.add(f.sourceUrl);
      f.affectedUrls.forEach((u) => set.add(u));
    }
    return Array.from(set).sort();
  }, [findings]);

  const effectiveCategory = fixedCategory || categoryFilter;

  const filtered = useMemo(() => {
    return findings.filter((f) => {
      if (effectiveCategory !== 'all' && f.category !== effectiveCategory) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (urlFilter !== 'all') {
        const hit = f.sourceUrl === urlFilter || f.affectedUrls.includes(urlFilter);
        if (!hit) return false;
      }
      return true;
    });
  }, [findings, effectiveCategory, severityFilter, statusFilter, urlFilter]);

  const toggleExpand = (id: string) => {
    setExpandedUrls((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetFilters = () => {
    setUrlFilter('all');
    if (!fixedCategory) setCategoryFilter('all');
    setSeverityFilter('all');
    setStatusFilter('all');
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[#526071] dark:text-[#94A3B8]" aria-hidden="true" />
          <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">
            {title} <span className="text-sm font-normal text-[#526071] dark:text-[#94A3B8] tabular-nums">({filtered.length})</span>
          </h3>
        </div>
        {(urlFilter !== 'all' ||
          (!fixedCategory && categoryFilter !== 'all') ||
          severityFilter !== 'all' ||
          statusFilter !== 'all') && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-[#0C1626] dark:text-[#F1F5F9] underline underline-offset-4 cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-lg p-3.5">
        <div>
          <label className="block text-[11px] font-medium text-[#526071] dark:text-[#94A3B8] mb-1">URL</label>
          <select
            value={urlFilter}
            onChange={(e) => setUrlFilter(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-xs text-[#0C1626] dark:text-[#F1F5F9]"
          >
            <option value="all">All URLs ({availableUrls.length})</option>
            {availableUrls.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        {!fixedCategory && (
          <div>
            <label className="block text-[11px] font-medium text-[#526071] dark:text-[#94A3B8] mb-1">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryId | 'all')}
              className="w-full h-9 px-2.5 rounded-md border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-xs text-[#0C1626] dark:text-[#F1F5F9]"
            >
              <option value="all">All categories</option>
              {SCORING_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-[#526071] dark:text-[#94A3B8] mb-1">Severity</label>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as Severity | 'all')}
            className="w-full h-9 px-2.5 rounded-md border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-xs text-[#0C1626] dark:text-[#F1F5F9]"
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="info">Info</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#526071] dark:text-[#94A3B8] mb-1">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as FindingStatus | 'all')}
            className="w-full h-9 px-2.5 rounded-md border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-xs text-[#0C1626] dark:text-[#F1F5F9]"
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="manual_review">Manual review</option>
            <option value="not_verified">Not verified</option>
            <option value="passed">Passed</option>
          </select>
        </div>
      </div>

      {/* Findings List */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-lg p-8 text-center">
          <p className="text-sm font-medium text-[#0C1626] dark:text-[#F1F5F9]">No findings match the current filters.</p>
          <p className="mt-1 text-xs text-[#526071] dark:text-[#94A3B8]">Try clearing one or more filters to view all recorded findings.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((f) => {
            const catLabel = SCORING_CATEGORIES.find((c) => c.id === f.category)?.label || f.category;
            const isHighlighted = highlightedFindingId === f.id;
            const isExpanded = Boolean(expandedUrls[f.id]);
            const sourceSafe = safeHref(f.sourceUrl);
            const affectedCount = f.affectedUrls.length;

            return (
              <article
                key={f.id}
                id={`finding-${f.id}`}
                className={`bg-white dark:bg-[#101B2E] border rounded-xl p-5 transition-colors ${
                  isHighlighted
                    ? 'border-[#FF853D] ring-2 ring-[#FF853D]/30'
                    : 'border-[#DCE2EA] dark:border-[#243248]'
                }`}
              >
                {/* Clean unboxed metadata header line */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <SeverityLabel severity={f.severity} />
                  <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                  <StatusLabel status={f.status} />
                  <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                  <OriginLabel origin={f.origin} />
                  <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                  <span className="text-[#526071] dark:text-[#94A3B8]">{catLabel}</span>
                  <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                  <span className="text-[#526071] dark:text-[#94A3B8]">Owner: {f.owner}</span>
                  <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                  <span className="text-[#526071] dark:text-[#94A3B8]">Effort: {f.effort}</span>
                </div>

                <h4 className="mt-2 text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">{f.title}</h4>

                {sourceSafe && (
                  <p className="mt-1 text-xs font-mono text-[#526071] dark:text-[#94A3B8] break-all flex items-center gap-1.5">
                    <a
                      href={sourceSafe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0C1626] dark:hover:text-[#F1F5F9] underline underline-offset-2 inline-flex items-center gap-1"
                    >
                      <span>{f.sourceUrl}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  </p>
                )}

                {f.confirmIntentNote && (
                  <p className="mt-3 rounded-lg bg-[#FFF7ED] dark:bg-[#2A1C12] border border-[#FED7AA] dark:border-[#7C2D12] px-3 py-2 text-xs text-[#9A3412] dark:text-[#FDBA74]">
                    <span className="font-semibold">Confirm intent first:</span> {f.confirmIntentNote}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">Observed evidence</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#0C1626] dark:text-[#E2E8F0] font-mono bg-[#F8FAFC] dark:bg-[#162338] rounded-md px-3 py-2 break-words">
                      {f.observedEvidence || 'No direct excerpt recorded.'}
                    </p>
                    <p className="mt-3 text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">Why it matters</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">{f.explanation}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">Recommended fix</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#0C1626] dark:text-[#F1F5F9]">{f.fix}</p>
                    <p className="mt-3 text-xs font-semibold text-[#526071] dark:text-[#94A3B8]">How to verify</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">{f.verifyStep}</p>
                  </div>
                </div>

                {/* Expandable list of affected pages for grouped repeated issues */}
                {affectedCount > 1 && (
                  <div className="mt-4 pt-3 border-t border-[#E2E8F0] dark:border-[#243248]">
                    <button
                      type="button"
                      onClick={() => toggleExpand(f.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:text-[#334155] dark:hover:text-[#CBD5E1] cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {isExpanded ? 'Hide' : 'Show'} all {affectedCount} affected pages
                      </span>
                    </button>
                    {isExpanded && (
                      <ul className="mt-2 space-y-1 pl-5 list-disc text-xs font-mono text-[#334155] dark:text-[#CBD5E1]">
                        {f.affectedUrls.map((u) => (
                          <li key={u} className="break-all">
                            {u}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
