import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  Info,
  MinusCircle,
  ShieldAlert,
} from 'lucide-react';
import type { CheckOutcome, FindingOrigin, FindingStatus, Severity } from '../shared/types.ts';

/** Blocks javascript:, data:, or non-HTTP(S) dynamic URLs in anchor tags */
export function safeHref(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function formatShortPath(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    const full = `${u.pathname}${u.search}`;
    return full === '/' ? '/' : full;
  } catch {
    return urlStr;
  }
}

export function CopyButton({
  text,
  label = 'Copy',
  className = '',
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? 'Copied to clipboard' : `${label} text`}
      className={`inline-flex items-center gap-1.5 rounded-md border border-[#DCE2EA] dark:border-[#2B3B55] bg-white dark:bg-[#162338] px-2.5 py-1.5 text-xs font-medium text-[#0C1626] dark:text-[#F1F5F9] transition-colors hover:bg-[#F4F6F9] dark:hover:bg-[#1E2F49] whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
          <span>Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[#526071] dark:text-[#94A3B8]" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function SeverityLabel({ severity }: { severity: Severity }) {
  const map: Record<Severity, { label: string; color: string; Icon: typeof AlertCircle }> = {
    critical: { label: 'Critical', color: 'text-[#991B1B] dark:text-[#FCA5A5]', Icon: ShieldAlert },
    high: { label: 'High', color: 'text-[#B91C1C] dark:text-[#F87171]', Icon: AlertCircle },
    medium: { label: 'Medium', color: 'text-[#B45309] dark:text-[#FBBF24]', Icon: AlertTriangle },
    low: { label: 'Low', color: 'text-[#334155] dark:text-[#CBD5E1]', Icon: Info },
    info: { label: 'Info', color: 'text-[#526071] dark:text-[#94A3B8]', Icon: Info },
  };
  const cfg = map[severity];
  const Icon = cfg.Icon;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${cfg.color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function OutcomeLabel({ outcome }: { outcome: CheckOutcome | string }) {
  const map: Record<string, { label: string; color: string; Icon: typeof CheckCircle2 }> = {
    pass: { label: 'Pass', color: 'text-[#15803D] dark:text-[#4ADE80]', Icon: CheckCircle2 },
    needs_improvement: { label: 'Needs improvement', color: 'text-[#B45309] dark:text-[#FBBF24]', Icon: AlertTriangle },
    warning: { label: 'Review', color: 'text-[#B45309] dark:text-[#FBBF24]', Icon: AlertTriangle },
    fail: { label: 'Fail', color: 'text-[#B91C1C] dark:text-[#F87171]', Icon: AlertCircle },
    missing: { label: 'Missing', color: 'text-[#B45309] dark:text-[#FBBF24]', Icon: MinusCircle },
    invalid: { label: 'Invalid', color: 'text-[#B91C1C] dark:text-[#F87171]', Icon: AlertCircle },
    inaccessible: { label: 'Inaccessible', color: 'text-[#526071] dark:text-[#94A3B8]', Icon: HelpCircle },
    untested: { label: 'Untested', color: 'text-[#526071] dark:text-[#94A3B8]', Icon: HelpCircle },
    not_verified: { label: 'Not verified', color: 'text-[#526071] dark:text-[#94A3B8]', Icon: HelpCircle },
    not_applicable: { label: 'Not applicable', color: 'text-[#64748B] dark:text-[#94A3B8]', Icon: MinusCircle },
  };
  const cfg = map[outcome] || { label: outcome, color: 'text-[#526071] dark:text-[#94A3B8]', Icon: HelpCircle };
  const Icon = cfg.Icon;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${cfg.color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function OriginLabel({ origin }: { origin: FindingOrigin }) {
  const label =
    origin === 'measured'
      ? 'Measured'
      : origin === 'ai_suggestion'
        ? 'AI suggestion'
        : 'Manual review';
  return (
    <span className="text-xs font-medium text-[#526071] dark:text-[#94A3B8] whitespace-nowrap">
      {label}
    </span>
  );
}

export function StatusLabel({ status }: { status: FindingStatus }) {
  const map: Record<FindingStatus, { label: string; color: string }> = {
    open: { label: 'Open', color: 'text-[#B91C1C] dark:text-[#F87171]' },
    manual_review: { label: 'Manual review', color: 'text-[#B45309] dark:text-[#FBBF24]' },
    not_verified: { label: 'Not verified', color: 'text-[#526071] dark:text-[#94A3B8]' },
    passed: { label: 'Passed', color: 'text-[#15803D] dark:text-[#4ADE80]' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.color}`}>{cfg.label}</span>;
}

export function ScoreBar({ score, className = '' }: { score: number | null; className?: string }) {
  const clamped = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const barColor =
    score === null
      ? 'bg-[#CBD5E1] dark:bg-[#334155]'
      : score >= 80
        ? 'bg-[#15803D] dark:bg-[#22C55E]'
        : score >= 55
          ? 'bg-[#D97706] dark:bg-[#F59E0B]'
          : 'bg-[#B91C1C] dark:bg-[#EF4444]';
  return (
    <div
      className={`h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#243248] ${className}`}
      role="progressbar"
      aria-valuenow={score !== null ? Math.round(score) : undefined}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`h-full transition-all duration-300 ${barColor}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}
