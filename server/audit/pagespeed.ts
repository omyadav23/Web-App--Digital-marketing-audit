import type {
  FieldMetric,
  PageSpeedDeviceResult,
  PageSpeedOpportunity,
  PageSpeedResult,
} from '../../src/shared/types.ts';

function formatMsOrSec(ms: number | undefined): string | undefined {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return undefined;
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

function mapCruxCategory(cat: unknown): FieldMetric['category'] {
  if (cat === 'FAST' || cat === 'AVERAGE' || cat === 'SLOW') return cat;
  return 'UNKNOWN';
}

function extractFieldData(
  loadingExperience: Record<string, unknown> | undefined,
  originExperience: Record<string, unknown> | undefined
): PageSpeedDeviceResult['fieldData'] | undefined {
  const trySource = (exp: Record<string, unknown> | undefined, scope: 'URL' | 'Origin') => {
    if (!exp || typeof exp !== 'object') return undefined;
    const metrics = exp.metrics as Record<string, { percentile?: number; category?: string }> | undefined;
    if (!metrics) return undefined;

    const result: FieldMetric[] = [];
    const lcp = metrics.LARGEST_CONTENTFUL_PAINT_MS;
    if (lcp && typeof lcp.percentile === 'number') {
      result.push({
        label: 'LCP',
        valueDisplay: `${(lcp.percentile / 1000).toFixed(2)} s`,
        category: mapCruxCategory(lcp.category),
        percentile: lcp.percentile,
      });
    }
    const inp = metrics.INTERACTION_TO_NEXT_PAINT;
    if (inp && typeof inp.percentile === 'number') {
      result.push({
        label: 'INP',
        valueDisplay: `${Math.round(inp.percentile)} ms`,
        category: mapCruxCategory(inp.category),
        percentile: inp.percentile,
      });
    }
    const cls = metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE;
    if (cls && typeof cls.percentile === 'number') {
      // CrUX reports CLS percentile multiplied by 100
      result.push({
        label: 'CLS',
        valueDisplay: (cls.percentile / 100).toFixed(2),
        category: mapCruxCategory(cls.category),
        percentile: cls.percentile,
      });
    }

    if (result.length === 0) return undefined;
    return {
      available: true,
      source: 'Chrome UX Report (CrUX) via PageSpeed Insights',
      scope,
      dateRange: 'Previous 28 days of real-user field measurements',
      metrics: result,
    };
  };

  return trySource(loadingExperience, 'URL') || trySource(originExperience, 'Origin');
}

async function runSingleStrategy(
  url: string,
  strategy: 'mobile' | 'desktop',
  apiKey: string | undefined,
  signal?: AbortSignal
): Promise<PageSpeedDeviceResult> {
  const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  endpoint.searchParams.set('url', url);
  endpoint.searchParams.set('strategy', strategy);
  endpoint.searchParams.set('category', 'performance');
  if (apiKey) {
    endpoint.searchParams.set('key', apiKey);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28_000);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const res = await fetch(endpoint.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      let friendly = `PageSpeed Insights returned HTTP ${res.status}.`;
      if (res.status === 429) {
        friendly = apiKey
          ? 'PageSpeed Insights quota limit reached (HTTP 429). Try again later.'
          : 'Anonymous PageSpeed Insights quota reached (HTTP 429). Configure PAGESPEED_API_KEY in Settings > Secrets for dedicated quota.';
      } else if (res.status === 400) {
        friendly = 'PageSpeed Insights could not analyse this URL (it may be inaccessible or non-public).';
      }
      return {
        strategy,
        status: 'unavailable',
        errorMessage: friendly,
        labTest: true,
        opportunities: [],
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const lr = data.lighthouseResult as Record<string, unknown> | undefined;
    const categories = lr?.categories as Record<string, { score?: number | null }> | undefined;
    const perfScoreRaw = categories?.performance?.score;
    const performanceScore =
      typeof perfScoreRaw === 'number' && Number.isFinite(perfScoreRaw)
        ? Math.round(perfScoreRaw * 100)
        : undefined;

    const audits = (lr?.audits || {}) as Record<
      string,
      {
        id?: string;
        title?: string;
        displayValue?: string;
        numericValue?: number;
        score?: number | null;
        description?: string;
        details?: { type?: string; overallSavingsMs?: number };
      }
    >;

    const metrics = {
      lcp: audits['largest-contentful-paint']?.displayValue || formatMsOrSec(audits['largest-contentful-paint']?.numericValue),
      cls: audits['cumulative-layout-shift']?.displayValue,
      tbt: audits['total-blocking-time']?.displayValue || formatMsOrSec(audits['total-blocking-time']?.numericValue),
      fcp: audits['first-contentful-paint']?.displayValue || formatMsOrSec(audits['first-contentful-paint']?.numericValue),
      speedIndex: audits['speed-index']?.displayValue || formatMsOrSec(audits['speed-index']?.numericValue),
    };

    const opportunities: PageSpeedOpportunity[] = Object.values(audits)
      .filter(
        (a) =>
          a &&
          a.title &&
          typeof a.score === 'number' &&
          a.score < 0.9 &&
          (a.details?.type === 'opportunity' || (typeof a.details?.overallSavingsMs === 'number' && a.details.overallSavingsMs > 50))
      )
      .sort((a, b) => (b.details?.overallSavingsMs || 0) - (a.details?.overallSavingsMs || 0))
      .slice(0, 5)
      .map((a) => ({
        id: a.id || a.title!,
        title: a.title!,
        displayValue: a.displayValue,
        savingsMs: a.details?.overallSavingsMs,
        description: a.description?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 220),
      }));

    // ONLY include real measured field data from CrUX if returned — never substitute lab data!
    const fieldData = extractFieldData(
      data.loadingExperience as Record<string, unknown> | undefined,
      data.originLoadingExperience as Record<string, unknown> | undefined
    );

    return {
      strategy,
      status: typeof performanceScore === 'number' ? 'ok' : 'unavailable',
      errorMessage: typeof performanceScore === 'number' ? undefined : 'Lighthouse did not return a performance score.',
      labTest: true,
      performanceScore,
      metrics,
      opportunities,
      fieldData,
    };
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      strategy,
      status: 'unavailable',
      errorMessage: isTimeout
        ? 'PageSpeed Insights request timed out after 28 seconds.'
        : 'Could not reach Google PageSpeed Insights API.',
      labTest: true,
      opportunities: [],
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export async function runPageSpeed(
  testedUrl: string,
  signal?: AbortSignal
): Promise<PageSpeedResult> {
  const apiKey = process.env.PAGESPEED_API_KEY?.trim() || undefined;
  const fetchedAt = new Date().toISOString();

  const [mobile, desktop] = await Promise.all([
    runSingleStrategy(testedUrl, 'mobile', apiKey, signal),
    runSingleStrategy(testedUrl, 'desktop', apiKey, signal),
  ]);

  const mOk = mobile.status === 'ok' && typeof mobile.performanceScore === 'number';
  const dOk = desktop.status === 'ok' && typeof desktop.performanceScore === 'number';

  const status: PageSpeedResult['status'] = mOk && dOk ? 'ok' : mOk || dOk ? 'partial' : 'unavailable';
  const note =
    status === 'ok'
      ? 'Lighthouse lab scores measured via Google PageSpeed Insights API v5.'
      : status === 'partial'
        ? `Only ${mOk ? 'mobile' : 'desktop'} lab test completed; the missing device result is excluded from the average.`
        : 'PageSpeed Insights lab tests could not be completed. The rest of your audit remains fully usable.';

  return {
    status,
    fetchedAt,
    testedUrl,
    keyConfigured: Boolean(apiKey),
    mobile,
    desktop,
    note,
  };
}

export function getAveragePageSpeedScore(ps: PageSpeedResult): number | null {
  const vals: number[] = [];
  if (ps.mobile.status === 'ok' && typeof ps.mobile.performanceScore === 'number') {
    vals.push(ps.mobile.performanceScore);
  }
  if (ps.desktop.status === 'ok' && typeof ps.desktop.performanceScore === 'number') {
    vals.push(ps.desktop.performanceScore);
  }
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
