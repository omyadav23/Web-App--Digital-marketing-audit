import { useCallback, useEffect, useRef, useState } from 'react';
import { AuditProgressView } from './components/AuditProgressView.tsx';
import { AuditStartView } from './components/AuditStartView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { applyTheme, getInitialTheme, type ThemeMode } from './components/ThemeToggle.tsx';
import type {
  AuditProgressEvent,
  AuditRequest,
  AuditResult,
  TaskStatus,
} from './shared/types.ts';

const STORAGE_AUDIT_KEY = 'marketrizz_last_audit_v1';
const STORAGE_TASKS_PREFIX = 'marketrizz_tasks_v1_';

type Screen = 'start' | 'progress' | 'dashboard';

type LastDownloadAttempt =
  | { kind: 'pdf'; variant: 'summary' | 'full' }
  | { kind: 'csv'; type: 'keywords' | 'issues' }
  | null;

function readSavedAudit(): AuditResult | null {
  try {
    const raw = localStorage.getItem(STORAGE_AUDIT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuditResult;
    if (parsed && parsed.id && parsed.domain && parsed.crawl && parsed.scoring) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function readTaskStatuses(auditId: string): Record<string, TaskStatus> {
  try {
    const raw = localStorage.getItem(`${STORAGE_TASKS_PREFIX}${auditId}`);
    return raw ? (JSON.parse(raw) as Record<string, TaskStatus>) : {};
  } catch {
    return {};
  }
}

function saveTaskStatuses(auditId: string, statuses: Record<string, TaskStatus>) {
  try {
    localStorage.setItem(`${STORAGE_TASKS_PREFIX}${auditId}`, JSON.stringify(statuses));
  } catch {
    // Ignore storage quota errors
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseDispositionFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = header.match(/filename="?([^";]+)"?/i);
  return match?.[1] || fallback;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [screen, setScreen] = useState<Screen>('start');
  const [savedAudit, setSavedAudit] = useState<AuditResult | null>(() => readSavedAudit());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);
  const [activeAudit, setActiveAudit] = useState<AuditResult | null>(null);
  const [taskStatuses, setTaskStatuses] = useState<Record<string, TaskStatus>>({});
  const [progress, setProgress] = useState<AuditProgressEvent | null>(null);
  const [runningUrl, setRunningUrl] = useState('');
  const [startError, setStartError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRetryingPageSpeed, setIsRetryingPageSpeed] = useState(false);
  const [isRetryingAi, setIsRetryingAi] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [lastDownload, setLastDownload] = useState<LastDownloadAttempt>(null);

  const abortRef = useRef<AbortController | null>(null);
  const clientAuditIdRef = useRef<string>('');
  const lastRequestRef = useRef<AuditRequest | null>(null);

  const persistAudit = useCallback((result: AuditResult) => {
    setActiveAudit(result);
    setSavedAudit(result);
    setTaskStatuses(readTaskStatuses(result.id));
    try {
      localStorage.setItem(STORAGE_AUDIT_KEY, JSON.stringify(result));
    } catch {
      // Non-fatal if session storage is full
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const startAudit = useCallback(
    async (req: AuditRequest) => {
      if (isSubmitting) return;
      setStartError(null);
      setDownloadError(null);
      setIsSubmitting(true);
      setRunningUrl(req.url);
      setProgress(null);
      lastRequestRef.current = req;

      const auditId = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      clientAuditIdRef.current = auditId;
      const controller = new AbortController();
      abortRef.current = controller;

      setScreen('progress');

      try {
        const res = await fetch('/api/audit/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...req, clientAuditId: auditId }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({ error: 'Could not start audit.' }));
          setStartError(data.error || `Server returned HTTP ${res.status}.`);
          setScreen('start');
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) {
          setStartError('Streaming response unavailable in this browser.');
          setScreen('start');
          return;
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let completed = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const rawEvent of events) {
            const dataLine = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;

            try {
              const payload = JSON.parse(dataLine.slice(6));
              if (payload.type === 'progress') {
                setProgress(payload as AuditProgressEvent);
              } else if (payload.type === 'complete' && payload.result) {
                completed = true;
                persistAudit(payload.result as AuditResult);
                setScreen('dashboard');
              } else if (payload.type === 'cancelled') {
                completed = true;
                setStartError('Audit cancelled.');
                setScreen('start');
              } else if (payload.type === 'error') {
                completed = true;
                setStartError(payload.message || 'The audit could not be completed.');
                setScreen('start');
              }
            } catch {
              // Ignore malformed SSE chunk
            }
          }
        }

        if (!completed && !controller.signal.aborted) {
          setStartError('The connection ended before the audit finished. Please try again.');
          setScreen('start');
        }
      } catch (err) {
        if (controller.signal.aborted) {
          setStartError('Audit cancelled.');
        } else {
          setStartError(err instanceof Error ? err.message : 'Network error while running audit.');
        }
        setScreen('start');
      } finally {
        setIsSubmitting(false);
        abortRef.current = null;
      }
    },
    [isSubmitting, persistAudit]
  );

  const handleCancelAudit = useCallback(async () => {
    const id = clientAuditIdRef.current;
    abortRef.current?.abort();
    setIsSubmitting(false);
    setScreen('start');
    setStartError('Audit cancelled.');
    if (id) {
      fetch('/api/audit/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientAuditId: id }),
      }).catch(() => {});
    }
  }, []);

  const handleViewSample = useCallback(async () => {
    setStartError(null);
    setDownloadError(null);
    try {
      const res = await fetch('/api/sample');
      if (!res.ok) throw new Error('Could not load sample report.');
      const sample = (await res.json()) as AuditResult;
      setActiveAudit(sample);
      setTaskStatuses(readTaskStatuses(sample.id));
      setScreen('dashboard');
    } catch {
      setStartError('Unable to load the sample report right now.');
    }
  }, []);

  const handleClearLocal = useCallback(() => {
    try {
      const keysToDelete: string[] = [STORAGE_AUDIT_KEY];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_TASKS_PREFIX)) keysToDelete.push(k);
      }
      keysToDelete.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
    setSavedAudit(null);
    setActiveAudit(null);
    setTaskStatuses({});
    setStartError(null);
    setDownloadError(null);
    setScreen('start');
  }, []);

  const handleUpdateTaskStatus = useCallback(
    (taskId: string, status: TaskStatus) => {
      if (!activeAudit) return;
      setTaskStatuses((prev) => {
        const next = { ...prev, [taskId]: status };
        saveTaskStatuses(activeAudit.id, next);
        return next;
      });
    },
    [activeAudit]
  );

  const handleRunAgain = useCallback(() => {
    if (lastRequestRef.current) {
      startAudit(lastRequestRef.current);
      return;
    }
    if (activeAudit && !activeAudit.isSample) {
      startAudit({
        url: activeAudit.submittedUrl,
        mode: activeAudit.mode,
        tailor: activeAudit.tailor,
      });
    } else {
      setScreen('start');
    }
  }, [activeAudit, startAudit]);

  const handleRetryPageSpeed = useCallback(async () => {
    if (!activeAudit || activeAudit.isSample || isRetryingPageSpeed) return;
    setIsRetryingPageSpeed(true);
    try {
      const res = await fetch('/api/audit/retry-pagespeed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audit: activeAudit }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'PageSpeed retry failed.' }));
        setDownloadError(data.error || 'PageSpeed retry failed.');
        return;
      }
      const updated = (await res.json()) as AuditResult;
      persistAudit(updated);
    } catch {
      setDownloadError('Could not reach the server to retry PageSpeed Insights.');
    } finally {
      setIsRetryingPageSpeed(false);
    }
  }, [activeAudit, isRetryingPageSpeed, persistAudit]);

  const handleRetryAi = useCallback(async () => {
    if (!activeAudit || activeAudit.isSample || isRetryingAi) return;
    setIsRetryingAi(true);
    try {
      const res = await fetch('/api/audit/retry-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audit: activeAudit }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'AI analysis retry failed.' }));
        setDownloadError(data.error || 'AI analysis retry failed.');
        return;
      }
      const updated = (await res.json()) as AuditResult;
      persistAudit(updated);
    } catch {
      setDownloadError('Could not reach the server to retry AI analysis.');
    } finally {
      setIsRetryingAi(false);
    }
  }, [activeAudit, isRetryingAi, persistAudit]);

  const handleDownloadPdf = useCallback(
    async (variant: 'summary' | 'full') => {
      if (!activeAudit || isDownloading) return;
      setDownloadError(null);
      setLastDownload({ kind: 'pdf', variant });
      setIsDownloading(true);
      try {
        const res = await fetch('/api/report/pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ variant, audit: activeAudit }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({ error: 'PDF generation failed.' }));
          setDownloadError(data.error || 'Failed to generate PDF report.');
          return;
        }
        const blob = await res.blob();
        const fallback = `${activeAudit.domain}-${variant === 'summary' ? 'summary' : 'audit'}-${activeAudit.createdAt.slice(0, 10)}.pdf`;
        triggerBlobDownload(blob, parseDispositionFilename(res.headers.get('Content-Disposition'), fallback));
      } catch {
        setDownloadError('Download failed due to a network error. Click Retry download to try again.');
      } finally {
        setIsDownloading(false);
      }
    },
    [activeAudit, isDownloading]
  );

  const handleDownloadCsv = useCallback(
    async (type: 'keywords' | 'issues') => {
      if (!activeAudit || isDownloading) return;
      setDownloadError(null);
      setLastDownload({ kind: 'csv', type });
      setIsDownloading(true);
      try {
        const res = await fetch('/api/report/csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, audit: activeAudit }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({ error: 'CSV export failed.' }));
          setDownloadError(data.error || 'Failed to export CSV.');
          return;
        }
        const blob = await res.blob();
        const fallback = `${activeAudit.domain}-${type}-${activeAudit.createdAt.slice(0, 10)}.csv`;
        triggerBlobDownload(blob, parseDispositionFilename(res.headers.get('Content-Disposition'), fallback));
      } catch {
        setDownloadError('CSV download failed. Click Retry download to try again.');
      } finally {
        setIsDownloading(false);
      }
    },
    [activeAudit, isDownloading]
  );

  const handleRetryDownload = useCallback(() => {
    if (!lastDownload) return;
    if (lastDownload.kind === 'pdf') handleDownloadPdf(lastDownload.variant);
    else handleDownloadCsv(lastDownload.type);
  }, [lastDownload, handleDownloadPdf, handleDownloadCsv]);

  if (screen === 'progress') {
    return (
      <AuditProgressView
        targetUrl={runningUrl}
        progress={progress}
        onCancel={handleCancelAudit}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (screen === 'dashboard' && activeAudit) {
    return (
      <DashboardView
        audit={activeAudit}
        taskStatuses={taskStatuses}
        onUpdateTaskStatus={handleUpdateTaskStatus}
        onNewAudit={() => {
          setStartError(null);
          setDownloadError(null);
          setScreen('start');
        }}
        onRunAgain={handleRunAgain}
        onClearLocal={handleClearLocal}
        onRetryPageSpeed={handleRetryPageSpeed}
        isRetryingPageSpeed={isRetryingPageSpeed}
        onRetryAi={handleRetryAi}
        isRetryingAi={isRetryingAi}
        onDownloadPdf={handleDownloadPdf}
        onDownloadCsv={handleDownloadCsv}
        downloadError={downloadError}
        onRetryDownload={handleRetryDownload}
        isDownloading={isDownloading}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <AuditStartView
      onStartAudit={startAudit}
      onViewSample={handleViewSample}
      onClearLocal={handleClearLocal}
      hasSavedAudit={Boolean(savedAudit)}
      savedDomain={savedAudit?.domain}
      onOpenSaved={() => {
        if (savedAudit) {
          setActiveAudit(savedAudit);
          setTaskStatuses(readTaskStatuses(savedAudit.id));
          setScreen('dashboard');
        }
      }}
      isSubmitting={isSubmitting}
      errorMessage={startError}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
}
