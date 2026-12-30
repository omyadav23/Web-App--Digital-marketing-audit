import { RefreshCw } from 'lucide-react';
import type { AuditResult, PageSpeedDeviceResult } from '../shared/types.ts';
import { FindingsExplorer } from './FindingsExplorer.tsx';
import { OutcomeLabel, ScoreBar } from './StatusUI.tsx';

interface TechnicalSectionProps {
  audit: AuditResult;
  highlightedFindingId?: string | null;
  onRetryPageSpeed?: () => void;
  isRetryingPageSpeed?: boolean;
}

function DeviceLabCard({ label, data }: { label: string; data: PageSpeedDeviceResult }) {
  return (
    <div className="rounded-lg border border-[#DCE2EA] dark:border-[#243248] bg-[#F8FAFC] dark:bg-[#162338] p-4 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#0C1626] dark:text-[#F1F5F9]">{label}</h4>
          <span className="text-[11px] font-medium text-[#526071] dark:text-[#94A3B8]">Lab test</span>
        </div>

        {data.status === 'ok' && typeof data.performanceScore === 'number' ? (
          <>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums text-[#0C1626] dark:text-[#F1F5F9]">{data.performanceScore}</span>
              <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">/ 100</span>
            </div>
            <ScoreBar score={data.performanceScore} className="mt-2" />

            <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="bg-white dark:bg-[#0C1626] border border-[#E2E8F0] dark:border-[#243248] rounded p-2">
                <dt className="text-[#526071] dark:text-[#94A3B8]">LCP</dt>
                <dd className="font-mono font-semibold text-[#0C1626] dark:text-[#F1F5F9] tabular-nums mt-0.5">{data.metrics?.lcp || 'N/A'}</dd>
              </div>
              <div className="bg-white dark:bg-[#0C1626] border border-[#E2E8F0] dark:border-[#243248] rounded p-2">
                <dt className="text-[#526071] dark:text-[#94A3B8]">CLS</dt>
                <dd className="font-mono font-semibold text-[#0C1626] dark:text-[#F1F5F9] tabular-nums mt-0.5">{data.metrics?.cls || 'N/A'}</dd>
              </div>
              <div className="bg-white dark:bg-[#0C1626] border border-[#E2E8F0] dark:border-[#243248] rounded p-2">
                <dt className="text-[#526071] dark:text-[#94A3B8]">TBT</dt>
                <dd className="font-mono font-semibold text-[#0C1626] dark:text-[#F1F5F9] tabular-nums mt-0.5">{data.metrics?.tbt || 'N/A'}</dd>
              </div>
            </dl>

            {data.opportunities.length > 0 && (
              <div className="mt-4">
                <p className="text-[11px] font-semibold text-[#526071] dark:text-[#94A3B8]">Top reported opportunities</p>
                <ul className="mt-1.5 space-y-1 text-xs text-[#334155] dark:text-[#CBD5E1]">
                  {data.opportunities.slice(0, 3).map((op) => (
                    <li key={op.id} className="flex items-start justify-between gap-2">
                      <span>{op.title}</span>
                      {op.displayValue && (
                        <span className="font-mono text-[11px] text-[#526071] dark:text-[#94A3B8] shrink-0">{op.displayValue}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Real-user Field Data ONLY if returned by CrUX */}
            <div className="mt-4 pt-3 border-t border-[#E2E8F0] dark:border-[#243248]">
              {data.fieldData && data.fieldData.available ? (
                <div>
                  <p className="text-[11px] font-semibold text-[#0C1626] dark:text-[#F1F5F9]">
                    Real-user field data ({data.fieldData.scope} scope)
                  </p>
                  <p className="text-[10px] text-[#526071] dark:text-[#94A3B8]">
                    {data.fieldData.source} · {data.fieldData.dateRange}
                  </p>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    {data.fieldData.metrics.map((m) => (
                      <div key={m.label} className="bg-white dark:bg-[#0C1626] border border-[#E2E8F0] dark:border-[#243248] rounded p-1.5">
                        <dt className="text-[#526071] dark:text-[#94A3B8]">{m.label}</dt>
                        <dd className="font-mono font-semibold text-[#0C1626] dark:text-[#F1F5F9] tabular-nums">{m.valueDisplay}</dd>
                        <dd className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{m.category}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  No real-user field data (CrUX) available for this URL. Lab metrics are not substituted for field data.
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="mt-3 text-xs text-[#526071] dark:text-[#CBD5E1] bg-white dark:bg-[#0C1626] border border-[#E2E8F0] dark:border-[#243248] rounded p-3">
            {data.errorMessage || 'Device lab test could not be completed.'}
          </div>
        )}
      </div>
    </div>
  );
}

export function TechnicalSection({
  audit,
  highlightedFindingId,
  onRetryPageSpeed,
  isRetryingPageSpeed,
}: TechnicalSectionProps) {
  return (
    <div className="space-y-6">
      {/* PageSpeed Insights API v5 Lab Tests */}
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">Performance lab tests (PageSpeed Insights v5)</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
              Tested URL: <span className="font-mono">{audit.pagespeed.testedUrl}</span> · {audit.pagespeed.note}
            </p>
          </div>
          {!audit.isSample && onRetryPageSpeed && (
            <button
              type="button"
              onClick={onRetryPageSpeed}
              disabled={isRetryingPageSpeed}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#162338] px-3.5 py-2 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E2F49] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetryingPageSpeed ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isRetryingPageSpeed ? 'Testing…' : 'Retry PageSpeed'}</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <DeviceLabCard label="Mobile" data={audit.pagespeed.mobile} />
          <DeviceLabCard label="Desktop" data={audit.pagespeed.desktop} />
        </div>
      </section>

      {/* Interactive Technical Checklist */}
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Technical SEO checklist</h3>
        <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
          A <span className="font-mono">robots.txt</span> crawl restriction and a <span className="font-mono">noindex</span> directive have different effects. HTML alone cannot prove a page is indexed in search.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#CBD5E1] dark:border-[#334155] text-xs text-[#526071] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-4 font-semibold">Check</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 pr-4 font-semibold">Observed directive / value</th>
                <th className="py-2.5 font-semibold">Guidance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#243248]">
              {audit.technicalChecklist.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-3 pr-4 font-semibold text-[#0C1626] dark:text-[#F1F5F9] whitespace-nowrap">
                    {item.label}
                    {item.categoryNote && (
                      <span className="block text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">{item.categoryNote}</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <OutcomeLabel outcome={item.status} />
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#334155] dark:text-[#CBD5E1] break-all max-w-xs">
                    {item.directiveOrValue}
                  </td>
                  <td className="py-3 text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                    <p>{item.explanation}</p>
                    {item.requiresIntentConfirmation && item.intentNote && (
                      <p className="mt-1 font-medium text-[#9A3412] dark:text-[#FDBA74]">{item.intentNote}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <FindingsExplorer
        findings={audit.findings}
        fixedCategory="technical"
        highlightedFindingId={highlightedFindingId}
        title="Technical SEO findings"
      />
    </div>
  );
}
