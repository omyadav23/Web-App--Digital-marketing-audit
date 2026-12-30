import { useState, type ReactNode } from 'react';
import {
  AlertCircle,
  CheckSquare,
  ChevronDown,
  Download,
  FileText,
  Globe,
  KeyRound,
  LayoutDashboard,
  Menu,
  RefreshCw,
  SearchCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { BRAND } from '../shared/brand.ts';
import type { CategoryId } from '../shared/scoringConfig.ts';
import type { AuditResult, Severity, TaskStatus } from '../shared/types.ts';
import { ActionPlanSection, AiSearchSection } from './AiSearchActionSection.tsx';
import { ContentSection, KeywordsSection } from './ContentKeywordsSection.tsx';
import { FindingsExplorer } from './FindingsExplorer.tsx';
import { OnPageSection } from './OnPageSection.tsx';
import { OverviewSection, type DashboardSectionId } from './OverviewSection.tsx';
import { TechnicalSection } from './TechnicalSection.tsx';
import { ThemeToggle, type ThemeMode } from './ThemeToggle.tsx';

interface DashboardViewProps {
  audit: AuditResult;
  taskStatuses: Record<string, TaskStatus>;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onNewAudit: () => void;
  onRunAgain: () => void;
  onClearLocal: () => void;
  onRetryPageSpeed: () => void;
  isRetryingPageSpeed: boolean;
  onRetryAi: () => void;
  isRetryingAi: boolean;
  onDownloadPdf: (variant: 'summary' | 'full') => Promise<void>;
  onDownloadCsv: (type: 'keywords' | 'issues') => Promise<void>;
  downloadError: string | null;
  onRetryDownload: () => void;
  isDownloading: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: DashboardSectionId; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'on_page', label: 'On-page SEO', Icon: SearchCheck },
  { id: 'technical', label: 'Technical SEO', Icon: Wrench },
  { id: 'content', label: 'Content', Icon: FileText },
  { id: 'keywords', label: 'Keywords', Icon: KeyRound },
  { id: 'ai_search', label: 'AI Search', Icon: Sparkles },
  { id: 'action_plan', label: 'Action Plan', Icon: CheckSquare },
];

export function DashboardView({
  audit,
  taskStatuses,
  onUpdateTaskStatus,
  onNewAudit,
  onRunAgain,
  onClearLocal,
  onRetryPageSpeed,
  isRetryingPageSpeed,
  onRetryAi,
  isRetryingAi,
  onDownloadPdf,
  onDownloadCsv,
  downloadError,
  onRetryDownload,
  isDownloading,
  theme,
  onToggleTheme,
}: DashboardViewProps) {
  const [activeSection, setActiveSection] = useState<DashboardSectionId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [showUrlsDrawer, setShowUrlsDrawer] = useState(false);
  const [highlightedFindingId, setHighlightedFindingId] = useState<string | null>(null);
  const [severityJump, setSeverityJump] = useState<Severity | null>(null);

  const navigateCategory = (cat: CategoryId) => {
    setSeverityJump(null);
    setHighlightedFindingId(null);
    if (cat === 'performance') setActiveSection('technical');
    else setActiveSection(cat as DashboardSectionId);
    setMobileNavOpen(false);
  };

  const jumpToFinding = (findingId: string, cat: CategoryId) => {
    setSeverityJump(null);
    const target: DashboardSectionId = cat === 'performance' ? 'technical' : (cat as DashboardSectionId);
    setActiveSection(target);
    setHighlightedFindingId(findingId);
    setMobileNavOpen(false);
    setTimeout(() => {
      document.getElementById(`finding-${findingId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };

  const filterBySeverity = (sev: Severity) => {
    setSeverityJump(sev);
    setActiveSection('overview');
    setTimeout(() => {
      document.getElementById('all-findings-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const formattedDate = new Date(audit.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handleSelectNav = (id: DashboardSectionId) => {
    setActiveSection(id);
    setSeverityJump(null);
    setHighlightedFindingId(null);
    setMobileNavOpen(false);
  };

  const handleExport = async (fn: () => Promise<void>) => {
    setDownloadMenuOpen(false);
    await fn();
  };

  const sidebarContent: ReactNode = (
    <div className="flex h-full flex-col justify-between bg-[#0C1626] text-white">
      <div>
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={onNewAudit}
            className="text-lg font-bold tracking-tight text-white cursor-pointer"
          >
            {BRAND.name}
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden text-slate-300 hover:text-white p-1 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Audit report sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.Icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FF853D] text-[#0C1626] font-semibold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 space-y-2 text-xs">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="sidebar" />
        <button
          type="button"
          onClick={() => {
            setShowUrlsDrawer(true);
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center gap-2 text-slate-300 hover:text-white py-1.5 cursor-pointer"
        >
          <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Audited URLs ({audit.crawl.pages.length})</span>
        </button>
        <button
          type="button"
          onClick={onClearLocal}
          className="w-full flex items-center gap-2 text-slate-400 hover:text-[#FCA5A5] py-1.5 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Clear local results</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#080F1B] text-[#0C1626] dark:text-[#F1F5F9] flex transition-colors duration-200">
      {/* Desktop compact sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sample Data Banner */}
        {audit.isSample && (
          <div
            role="status"
            className="bg-[#FFF7ED] dark:bg-[#2A1C12] border-b border-[#FDBA74] dark:border-[#7C2D12] px-4 sm:px-6 py-2 text-xs text-[#9A3412] dark:text-[#FDBA74] flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <strong>Sample data:</strong> This is an illustrative demonstration report. No live website was crawled.
            </span>
            <button
              type="button"
              onClick={onNewAudit}
              className="font-semibold underline underline-offset-2 text-[#0C1626] dark:text-[#F1F5F9] cursor-pointer"
            >
              Audit a real website
            </button>
          </div>
        )}

        {/* Compact Top Header */}
        <header className="sticky top-0 z-30 bg-white dark:bg-[#101B2E] border-b border-[#DCE2EA] dark:border-[#243248]">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-2 rounded-md text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-[#0C1626] dark:text-[#F1F5F9] truncate">
                  {audit.domain}
                </h1>
                <p className="text-[11px] text-[#526071] dark:text-[#94A3B8] truncate">
                  {formattedDate} · {audit.crawl.scopeLabel}
                  {audit.isSample ? ' · Sample data' : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="surfaceHeader" />
              <button
                type="button"
                onClick={onNewAudit}
                className="hidden sm:inline-flex items-center rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#101B2E] px-3 py-2 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] whitespace-nowrap cursor-pointer"
              >
                New audit
              </button>

              {!audit.isSample && (
                <button
                  type="button"
                  onClick={onRunAgain}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#101B2E] px-3 py-2 text-xs font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run again</span>
                </button>
              )}

              {/* Download Report Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDownloadMenuOpen((prev) => !prev)}
                  disabled={isDownloading}
                  aria-expanded={downloadMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF853D] hover:bg-[#F07128] px-3.5 py-2 text-xs font-semibold text-[#0C1626] whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isDownloading ? 'Exporting…' : 'Download report'}</span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {downloadMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setDownloadMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-64 rounded-lg border border-[#DCE2EA] dark:border-[#243248] bg-white dark:bg-[#101B2E] shadow-lg py-1.5 z-20"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport(() => onDownloadPdf('summary'))}
                        className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] cursor-pointer"
                      >
                        <span className="block font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Executive summary (PDF)</span>
                        <span className="block text-[#526071] dark:text-[#94A3B8]">One-page A4 overview & top priorities</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport(() => onDownloadPdf('full'))}
                        className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] cursor-pointer"
                      >
                        <span className="block font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Full audit report (PDF)</span>
                        <span className="block text-[#526071] dark:text-[#94A3B8]">Evidence, rewrites, keywords & action plan</span>
                      </button>
                      <div className="my-1 border-t border-[#E2E8F0] dark:border-[#243248]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport(() => onDownloadCsv('issues'))}
                        className="w-full text-left px-4 py-2 text-xs hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] cursor-pointer"
                      >
                        <span className="block font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Issue checklist (CSV)</span>
                        <span className="block text-[#526071] dark:text-[#94A3B8]">UTF-8 spreadsheet export</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport(() => onDownloadCsv('keywords'))}
                        className="w-full text-left px-4 py-2 text-xs hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] cursor-pointer"
                      >
                        <span className="block font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Keywords list (CSV)</span>
                        <span className="block text-[#526071] dark:text-[#94A3B8]">UTF-8 spreadsheet export</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Download Error Alert with Retry */}
        {downloadError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 lg:mx-8 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] px-4 py-3 text-xs text-[#991B1B] dark:text-[#FCA5A5]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{downloadError}</span>
            </div>
            <button
              type="button"
              onClick={onRetryDownload}
              className="font-semibold underline underline-offset-2 text-[#0C1626] dark:text-[#F1F5F9] cursor-pointer"
            >
              Retry download
            </button>
          </div>
        )}

        {/* Active Section Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-6xl w-full mx-auto space-y-6">
          {activeSection === 'overview' && (
            <>
              <OverviewSection
                audit={audit}
                onNavigateCategory={navigateCategory}
                onJumpToFinding={jumpToFinding}
                onFilterBySeverity={filterBySeverity}
                onRetryAi={onRetryAi}
                isRetryingAi={isRetryingAi}
              />
              {severityJump && (
                <div id="all-findings-anchor" className="pt-2">
                  <FindingsExplorer
                    key={severityJump}
                    findings={audit.findings}
                    initialSeverity={severityJump}
                    highlightedFindingId={highlightedFindingId}
                    title="Filtered findings"
                  />
                </div>
              )}
            </>
          )}

          {activeSection === 'on_page' && (
            <OnPageSection audit={audit} highlightedFindingId={highlightedFindingId} />
          )}

          {activeSection === 'technical' && (
            <TechnicalSection
              audit={audit}
              highlightedFindingId={highlightedFindingId}
              onRetryPageSpeed={onRetryPageSpeed}
              isRetryingPageSpeed={isRetryingPageSpeed}
            />
          )}

          {activeSection === 'content' && (
            <ContentSection audit={audit} highlightedFindingId={highlightedFindingId} />
          )}

          {activeSection === 'keywords' && (
            <KeywordsSection
              audit={audit}
              onExportCsv={() => handleExport(() => onDownloadCsv('keywords'))}
              isExporting={isDownloading}
            />
          )}

          {activeSection === 'ai_search' && (
            <AiSearchSection audit={audit} highlightedFindingId={highlightedFindingId} />
          )}

          {activeSection === 'action_plan' && (
            <ActionPlanSection
              audit={audit}
              taskStatuses={taskStatuses}
              onUpdateTaskStatus={onUpdateTaskStatus}
            />
          )}

          {/* Compact Scope & Limitations Footer */}
          <footer className="pt-6 border-t border-[#DCE2EA] dark:border-[#243248] text-xs text-[#526071] dark:text-[#94A3B8] space-y-2">
            <p className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Scope & limitations</p>
            <ul className="list-disc pl-5 space-y-1">
              {audit.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
            <p className="pt-2 text-[11px] text-[#64748B] dark:text-[#64748B]">{BRAND.disclaimer}</p>
          </footer>
        </main>
      </div>

      {/* Audited URLs Drawer */}
      {showUrlsDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setShowUrlsDrawer(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Audited and skipped URLs"
            className="relative z-10 w-full max-w-xl bg-white dark:bg-[#101B2E] h-full overflow-y-auto p-6 shadow-xl border-l border-[#DCE2EA] dark:border-[#243248]"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0] dark:border-[#243248]">
              <div>
                <h2 className="text-base font-bold text-[#0C1626] dark:text-[#F1F5F9]">Audited & skipped URLs</h2>
                <p className="text-xs text-[#526071] dark:text-[#94A3B8]">{audit.crawl.scopeLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowUrlsDrawer(false)}
                aria-label="Close audited URLs panel"
                className="p-1.5 rounded-md hover:bg-[#F4F6F9] dark:hover:bg-[#1B2B44] cursor-pointer"
              >
                <X className="h-5 w-5 text-[#526071] dark:text-[#94A3B8]" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-[#E2E8F0] dark:divide-[#243248] text-xs">
              {audit.crawl.pages.map((p) => (
                <div key={p.pageId} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9] uppercase tracking-wide text-[11px]">
                      {p.status.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-[#526071] dark:text-[#94A3B8] tabular-nums">
                      {p.statusCode ? `HTTP ${p.statusCode}` : '—'}
                      {p.durationMs > 0 ? ` · ${p.durationMs} ms` : ''}
                    </span>
                  </div>
                  <p className="font-mono text-[#0C1626] dark:text-[#E2E8F0] break-all">{p.requestedUrl}</p>
                  {p.finalUrl !== p.requestedUrl && (
                    <p className="font-mono text-[#526071] dark:text-[#94A3B8] break-all">→ {p.finalUrl}</p>
                  )}
                  {p.reason && <p className="text-[#B45309] dark:text-[#FBBF24]">{p.reason}</p>}
                  {p.status === 'checked' && (
                    <p className="text-[#64748B] dark:text-[#94A3B8]">
                      {p.wordCount ?? 0} words · Title: {p.title || '(missing)'}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
