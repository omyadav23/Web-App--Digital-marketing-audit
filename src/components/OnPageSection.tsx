import type { AuditResult } from '../shared/types.ts';
import { FindingsExplorer } from './FindingsExplorer.tsx';
import { CopyButton, formatShortPath } from './StatusUI.tsx';

interface OnPageSectionProps {
  audit: AuditResult;
  highlightedFindingId?: string | null;
}

export function OnPageSection({ audit, highlightedFindingId }: OnPageSectionProps) {
  const checkedPages = audit.crawl.pages.filter((p) => p.status === 'checked');
  const rewrites = audit.ai.rewrites;
  const primaryRewrite = rewrites[0];
  const landing = checkedPages[0];

  const totalImgs = checkedPages.reduce((s, p) => s + (p.images?.length || 0), 0);
  const missingAlt = checkedPages.reduce(
    (s, p) => s + (p.images?.filter((i) => i.isMissingAlt).length || 0),
    0
  );
  const emptyAlt = checkedPages.reduce(
    (s, p) => s + (p.images?.filter((i) => i.isIntentionallyEmptyAlt).length || 0),
    0
  );
  const presentAlt = totalImgs - missingAlt - emptyAlt;

  return (
    <div className="space-y-6">
      {/* Side-by-side Suggested Rewrites */}
      <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9]">Current vs suggested copy</h2>
            <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
              AI suggestions based strictly on fetched HTML. Review before publishing. Length is shown for context, never as an automatic penalty.
            </p>
          </div>
        </div>

        {rewrites.length === 0 ? (
          <div className="mt-4 rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#DCE2EA] dark:border-[#243248] p-4 text-sm text-[#526071] dark:text-[#94A3B8]">
            {audit.ai.status === 'ok'
              ? 'No page rewrites were generated for this scan.'
              : 'Suggested rewrites require Gemini analysis. Retry AI analysis from Overview to generate rewrites.'}
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {rewrites.map((rw) => (
              <div key={rw.pageId} className="border-t border-[#E2E8F0] dark:border-[#243248] pt-5 first:border-t-0 first:pt-0 space-y-4">
                <p className="text-xs font-mono text-[#526071] dark:text-[#94A3B8] break-all">{rw.url}</p>

                {/* Title */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-3.5">
                    <div className="flex items-center justify-between text-xs text-[#526071] dark:text-[#94A3B8]">
                      <span className="font-semibold">Current title</span>
                      <span className="font-mono tabular-nums">{rw.currentTitle.length} chars</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#0C1626] dark:text-[#E2E8F0]">
                      {rw.currentTitle || <span className="italic text-[#B91C1C] dark:text-[#F87171]">Missing title tag</span>}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#0C1626] border border-[#CBD5E1] dark:border-[#2B3B55] p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#0C1626] dark:text-[#F1F5F9]">
                      <span className="font-semibold">Suggested title</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#526071] dark:text-[#94A3B8]">{rw.suggestedTitle.length} chars</span>
                        <CopyButton text={rw.suggestedTitle} label="Copy" />
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-[#0C1626] dark:text-[#F1F5F9]">{rw.suggestedTitle}</p>
                    <p className="mt-1.5 text-xs text-[#526071] dark:text-[#94A3B8]">{rw.titleReason}</p>
                  </div>
                </div>

                {/* Meta Description */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-3.5">
                    <div className="flex items-center justify-between text-xs text-[#526071] dark:text-[#94A3B8]">
                      <span className="font-semibold">Current meta description</span>
                      <span className="font-mono tabular-nums">{rw.currentMeta.length} chars</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#0C1626] dark:text-[#E2E8F0]">
                      {rw.currentMeta || <span className="italic text-[#B45309] dark:text-[#FBBF24]">Missing meta description</span>}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#0C1626] border border-[#CBD5E1] dark:border-[#2B3B55] p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#0C1626] dark:text-[#F1F5F9]">
                      <span className="font-semibold">Suggested meta description</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#526071] dark:text-[#94A3B8]">{rw.suggestedMeta.length} chars</span>
                        <CopyButton text={rw.suggestedMeta} label="Copy" />
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm text-[#0C1626] dark:text-[#F1F5F9]">{rw.suggestedMeta}</p>
                    <p className="mt-1.5 text-xs text-[#526071] dark:text-[#94A3B8]">{rw.metaReason}</p>
                  </div>
                </div>

                {/* H1 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#162338] border border-[#E2E8F0] dark:border-[#243248] p-3.5">
                    <div className="flex items-center justify-between text-xs text-[#526071] dark:text-[#94A3B8]">
                      <span className="font-semibold">Current H1 heading</span>
                      <span className="font-mono tabular-nums">{rw.currentH1.length} chars</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#0C1626] dark:text-[#E2E8F0]">
                      {rw.currentH1 || <span className="italic text-[#B45309] dark:text-[#FBBF24]">Missing H1 heading</span>}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#0C1626] border border-[#CBD5E1] dark:border-[#2B3B55] p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#0C1626] dark:text-[#F1F5F9]">
                      <span className="font-semibold">Suggested H1 heading</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[#526071] dark:text-[#94A3B8]">{rw.suggestedH1.length} chars</span>
                        <CopyButton text={rw.suggestedH1} label="Copy" />
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-[#0C1626] dark:text-[#F1F5F9]">{rw.suggestedH1}</p>
                    <p className="mt-1.5 text-xs text-[#526071] dark:text-[#94A3B8]">{rw.h1Reason}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Illustrative Search Preview + Image Alt Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
          <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Illustrative search preview</h3>
          <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
            Preview uses the suggested landing page copy. Actual search engines may rewrite titles or snippets differently.
          </p>
          <div className="mt-4 rounded-lg border border-[#E2E8F0] dark:border-[#2B3B55] bg-[#FFFFFF] dark:bg-[#0C1626] p-4 max-w-xl">
            <p className="text-xs text-[#334155] dark:text-[#94A3B8] truncate">
              {audit.domain} › {formatShortPath(audit.finalLandingUrl)}
            </p>
            <p className="mt-1 text-lg font-medium text-[#1A0DAB] dark:text-[#8AB4F8] leading-snug">
              {primaryRewrite?.suggestedTitle || landing?.title || audit.domain}
            </p>
            <p className="mt-1 text-sm text-[#4D5156] dark:text-[#BDC1C6] leading-relaxed">
              {primaryRewrite?.suggestedMeta ||
                landing?.metaDescription ||
                'No meta description is currently present in the HTML.'}
            </p>
          </div>
        </section>

        <section className="bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6">
          <h3 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Image alt attribute breakdown</h3>
          <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">
            Missing <span className="font-mono">alt</span> attributes are flagged separately from intentionally empty decorative <span className="font-mono">alt=&quot;&quot;</span>. MarketRizz never guesses image subjects from filenames.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-4 text-center border-t border-[#E2E8F0] dark:border-[#243248] pt-4">
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#15803D] dark:text-[#4ADE80]">{presentAlt}</p>
              <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">Descriptive alt</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#526071] dark:text-[#CBD5E1]">{emptyAlt}</p>
              <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">Empty alt=&quot;&quot;</p>
            </div>
            <div>
              <p className={`text-2xl font-bold tabular-nums ${missingAlt > 0 ? 'text-[#B45309] dark:text-[#FBBF24]' : 'text-[#0C1626] dark:text-[#F1F5F9]'}`}>
                {missingAlt}
              </p>
              <p className="text-xs text-[#526071] dark:text-[#94A3B8] mt-0.5">Missing alt</p>
            </div>
          </div>
          {totalImgs === 0 && (
            <p className="mt-3 text-xs text-[#64748B] dark:text-[#94A3B8] text-center">No &lt;img&gt; elements found across the checked pages.</p>
          )}
        </section>
      </div>

      <FindingsExplorer
        findings={audit.findings}
        fixedCategory="on_page"
        highlightedFindingId={highlightedFindingId}
        title="On-page SEO findings"
      />
    </div>
  );
}
