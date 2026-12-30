import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSearch,
  Globe,
  Lock,
  Trash2,
} from 'lucide-react';
import { BRAND } from '../shared/brand.ts';
import type { AuditRequest, BusinessGoal, ScanMode, TailorInputs } from '../shared/types.ts';
import { ThemeToggle, type ThemeMode } from './ThemeToggle.tsx';

interface AuditStartViewProps {
  onStartAudit: (req: AuditRequest) => void;
  onViewSample: () => void;
  onClearLocal: () => void;
  hasSavedAudit: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  onOpenSaved?: () => void;
  savedDomain?: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const EMPTY_TAILOR: TailorInputs = {
  location: '',
  audience: '',
  language: '',
  mainOffering: '',
  targetKeywords: [],
  businessGoal: '',
};

export function AuditStartView({
  onStartAudit,
  onViewSample,
  onClearLocal,
  hasSavedAudit,
  isSubmitting,
  errorMessage,
  onOpenSaved,
  savedDomain,
  theme,
  onToggleTheme,
}: AuditStartViewProps) {
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<ScanMode>('quick');
  const [tailorOpen, setTailorOpen] = useState(false);
  const [tailor, setTailor] = useState<TailorInputs>(EMPTY_TAILOR);
  const [keywordsText, setKeywordsText] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError(null);

    const trimmed = url.trim();
    if (!trimmed) {
      setLocalError('Please enter a website URL such as example.com.');
      return;
    }

    const parsedKeywords = keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 5);

    onStartAudit({
      url: trimmed,
      mode,
      tailor: {
        ...tailor,
        targetKeywords: parsedKeywords,
      },
    });
  };

  const displayError = localError || errorMessage;

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#080F1B] text-[#0C1626] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200">
      {/* Compact single-row top header (3-zone contract) */}
      <header className="bg-[#0C1626] text-white border-b border-white/10">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="text-lg font-bold tracking-tight">{BRAND.name}</span>
          </div>
          <nav className="hidden sm:flex items-center gap-6 text-sm text-slate-300" aria-label="Audit links">
            <span className="whitespace-nowrap shrink-0">{BRAND.tagline}</span>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="navyHeader" />
            {hasSavedAudit && onOpenSaved && (
              <button
                type="button"
                onClick={onOpenSaved}
                className="hidden sm:inline-block text-sm font-medium text-slate-200 hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open last audit
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-5 sm:px-8 py-12 sm:py-16">
        <div className="max-w-2xl">
          <h1
            className="text-3xl sm:text-[2.65rem] font-bold tracking-tight leading-[1.12] text-[#0C1626] dark:text-[#F1F5F9]"
            style={{ textWrap: 'balance' }}
          >
            What’s holding your website back?
          </h1>
          <p className="mt-4 text-base sm:text-lg text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
            Enter your website to see what to fix first, why it matters and how to fix it.
          </p>
        </div>

        {/* Main audit form card */}
        <form
          onSubmit={handleSubmit}
          className="mt-8 bg-white dark:bg-[#101B2E] border border-[#DCE2EA] dark:border-[#243248] rounded-xl p-6 sm:p-8"
          noValidate
        >
          <label
            htmlFor="audit-url-input"
            className="block text-sm font-semibold text-[#0C1626] dark:text-[#F1F5F9]"
          >
            Website URL
          </label>
          <p className="mt-1 text-xs text-[#526071] dark:text-[#94A3B8]">
            Only a public URL is required. Missing <span className="font-mono">https://</span> is added automatically, and any page path you paste is preserved.
          </p>

          <div className="mt-3 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Globe
                className="h-5 w-5 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="audit-url-input"
                type="text"
                inputMode="url"
                autoComplete="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="example.com"
                disabled={isSubmitting}
                className="w-full h-12 sm:h-14 pl-11 pr-4 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-base text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:border-[#0C1626] dark:focus:border-[#FF853D] focus:outline-none disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="h-12 sm:h-14 px-7 rounded-lg bg-[#FF853D] hover:bg-[#F07128] text-[#0C1626] font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>{isSubmitting ? 'Starting…' : 'Run audit'}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {displayError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{displayError}</span>
            </div>
          )}

          {/* Scan Options */}
          <fieldset className="mt-6">
            <legend className="text-sm font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Scan depth</legend>
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                  mode === 'quick'
                    ? 'border-[#0C1626] dark:border-[#FF853D] bg-[#F8FAFC] dark:bg-[#162338]'
                    : 'border-[#DCE2EA] dark:border-[#243248] hover:bg-[#F8FAFC] dark:hover:bg-[#162338]/70'
                }`}
              >
                <input
                  type="radio"
                  name="scan-mode"
                  value="quick"
                  checked={mode === 'quick'}
                  onChange={() => setMode('quick')}
                  className="mt-1 h-4 w-4 accent-[#0C1626] dark:accent-[#FF853D]"
                />
                <span>
                  <span className="block text-sm font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Quick audit</span>
                  <span className="block mt-0.5 text-xs text-[#526071] dark:text-[#94A3B8]">
                    Checks the exact page you entered. Fastest option.
                  </span>
                </span>
              </label>

              <label
                className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                  mode === 'sample'
                    ? 'border-[#0C1626] dark:border-[#FF853D] bg-[#F8FAFC] dark:bg-[#162338]'
                    : 'border-[#DCE2EA] dark:border-[#243248] hover:bg-[#F8FAFC] dark:hover:bg-[#162338]/70'
                }`}
              >
                <input
                  type="radio"
                  name="scan-mode"
                  value="sample"
                  checked={mode === 'sample'}
                  onChange={() => setMode('sample')}
                  className="mt-1 h-4 w-4 accent-[#0C1626] dark:accent-[#FF853D]"
                />
                <span>
                  <span className="block text-sm font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Website sample</span>
                  <span className="block mt-0.5 text-xs text-[#526071] dark:text-[#94A3B8]">
                    Checks that page plus up to 9 linked internal HTML pages (sample only, not the full site).
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          {/* Optional Tailoring Accordion */}
          <div className="mt-6 pt-5 border-t border-[#E2E8F0] dark:border-[#243248]">
            <button
              type="button"
              onClick={() => setTailorOpen((prev) => !prev)}
              aria-expanded={tailorOpen}
              className="w-full flex items-center justify-between text-left text-sm font-semibold text-[#0C1626] dark:text-[#F1F5F9] hover:text-[#1E293B] dark:hover:text-white cursor-pointer"
            >
              <span>Tailor my recommendations (optional)</span>
              {tailorOpen ? (
                <ChevronUp className="h-4 w-4 text-[#526071] dark:text-[#94A3B8]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#526071] dark:text-[#94A3B8]" aria-hidden="true" />
              )}
            </button>
            <p className="mt-1 text-xs text-[#526071] dark:text-[#94A3B8]">
              Leave blank to start right away. Anything inferred from page copy will be labelled as an assumption you can correct.
            </p>

            {tailorOpen && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="tailor-location" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Target country or city
                  </label>
                  <input
                    id="tailor-location"
                    type="text"
                    value={tailor.location}
                    onChange={(e) => setTailor({ ...tailor, location: e.target.value })}
                    placeholder="e.g., Austin, TX or United Kingdom"
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-sm text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div>
                  <label htmlFor="tailor-audience" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Target audience
                  </label>
                  <input
                    id="tailor-audience"
                    type="text"
                    value={tailor.audience}
                    onChange={(e) => setTailor({ ...tailor, audience: e.target.value })}
                    placeholder="e.g., Small business owners"
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-sm text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div>
                  <label htmlFor="tailor-language" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Preferred language
                  </label>
                  <input
                    id="tailor-language"
                    type="text"
                    value={tailor.language}
                    onChange={(e) => setTailor({ ...tailor, language: e.target.value })}
                    placeholder="e.g., English"
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-sm text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div>
                  <label htmlFor="tailor-goal" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Business goal
                  </label>
                  <select
                    id="tailor-goal"
                    value={tailor.businessGoal}
                    onChange={(e) =>
                      setTailor({ ...tailor, businessGoal: e.target.value as BusinessGoal })
                    }
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-sm text-[#0C1626] dark:text-[#F1F5F9]"
                  >
                    <option value="">Not specified</option>
                    <option value="leads">Generate leads / inquiries</option>
                    <option value="sales">Direct online sales</option>
                    <option value="bookings">Bookings or appointments</option>
                    <option value="awareness">Brand awareness & education</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="tailor-offering" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Main product or service
                  </label>
                  <input
                    id="tailor-offering"
                    type="text"
                    value={tailor.mainOffering}
                    onChange={(e) => setTailor({ ...tailor, mainOffering: e.target.value })}
                    placeholder="e.g., Emergency plumbing and boiler repair"
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-sm text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="tailor-keywords" className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                    Target keywords (up to 5, separated by commas)
                  </label>
                  <input
                    id="tailor-keywords"
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="e.g., boiler repair, emergency plumber"
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B3B55] bg-white dark:bg-[#0C1626] text-sm text-[#0C1626] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Privacy Note before submission */}
          <div className="mt-6 flex items-start gap-2.5 rounded-lg bg-[#F4F6F9] dark:bg-[#162338] px-4 py-3 text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
            <Lock className="h-3.5 w-3.5 mt-0.5 text-[#526071] dark:text-[#94A3B8] shrink-0" aria-hidden="true" />
            <p>
              <span className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Privacy note:</span> No sign-in or email required.
              MarketRizz fetches public HTML on the server while respecting <span className="font-mono">robots.txt</span>.
              Bounded text extracts and verified HTML facts are sent to Google Gemini to write recommendations,
              and the submitted landing URL is sent to Google PageSpeed Insights for lab tests.
              Forms, secrets, raw scripts, and tracking parameters are excluded.
            </p>
          </div>
        </form>

        {/* Quiet secondary row: sample demo & saved results */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onViewSample}
              className="inline-flex items-center gap-1.5 font-medium text-[#0C1626] dark:text-[#F1F5F9] hover:text-[#334155] dark:hover:text-[#CBD5E1] underline underline-offset-4 cursor-pointer"
            >
              <Eye className="h-4 w-4 text-[#526071] dark:text-[#94A3B8]" aria-hidden="true" />
              <span>View sample report</span>
            </button>
            {hasSavedAudit && onOpenSaved && (
              <button
                type="button"
                onClick={onOpenSaved}
                className="inline-flex items-center gap-1.5 font-medium text-[#0C1626] dark:text-[#F1F5F9] hover:text-[#334155] dark:hover:text-[#CBD5E1] underline underline-offset-4 cursor-pointer"
              >
                <FileSearch className="h-4 w-4 text-[#526071] dark:text-[#94A3B8]" aria-hidden="true" />
                <span>Resume saved audit{savedDomain ? ` (${savedDomain})` : ''}</span>
              </button>
            )}
          </div>

          {hasSavedAudit && (
            <button
              type="button"
              onClick={onClearLocal}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526071] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear local results</span>
            </button>
          )}
        </div>

        {/* Concise factual capabilities strip */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-[#DCE2EA] dark:border-[#243248] text-sm">
          <div>
            <h2 className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Verifiable evidence</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
              Every finding links back to real fetched HTML, HTTP headers, response codes, or lab tests.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Transparent scoring</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
              Weighted across five categories in application code. Missing checks are excluded and reported honestly.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-[#0C1626] dark:text-[#F1F5F9]">Shareable reports</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#526071] dark:text-[#94A3B8]">
              Export a one-page executive PDF, full A4 audit report, keywords CSV, or issue checklist CSV.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
