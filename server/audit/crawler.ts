import type {
  AuditProgressEvent,
  CrawledPage,
  CrawlSummary,
  LinkCheckResult,
  ScanMode,
} from '../../src/shared/types.ts';
import { extractPageData, stripTrackingParams } from './extractor.ts';
import { fetchRobotsTxt, type ParsedRobots } from './robots.ts';
import { normalizeInputUrl, safeFetch, SafeFetchError } from './safeFetch.ts';

const SKIP_PATH_PATTERNS = [
  /\/(login|log-in|signin|sign-in|signup|sign-up|register|logout|log-out|signout|sign-out)(\/|$)/i,
  /\/(account|my-account|profile|dashboard|settings|billing|admin|wp-admin|wp-login)(\/|$)/i,
  /\/(cart|basket|checkout|order|payment|wishlist|compare)(\/|$)/i,
  /\/(search|results|filter|api|feed|rss|atom|xmlrpc|cdn-cgi)(\/|$)/i,
  /\.(pdf|zip|rar|7z|doc|docx|xls|xlsx|ppt|pptx|png|jpe?g|gif|webp|svg|ico|mp4|mp3|wav|avi|mov|css|js|json|xml|csv|woff2?|ttf)$/i,
];

const HIGH_PRIORITY_PATTERNS: Array<{ re: RegExp; weight: number }> = [
  { re: /\/(services?|solutions?|what-we-do|offerings?)(\/|$)/i, weight: 10 },
  { re: /\/(products?|shop|store|catalog|plans?|pricing)(\/|$)/i, weight: 9 },
  { re: /\/(categor(y|ies)|collections?)(\/|$)/i, weight: 8 },
  { re: /\/(about|about-us|company|team|our-story)(\/|$)/i, weight: 7 },
  { re: /\/(contact|contact-us|book|booking|schedule|quote|get-started)(\/|$)/i, weight: 7 },
  { re: /\/(blog|articles?|guides?|resources?|insights?|news|case-stud(y|ies)|portfolio)(\/|$)/i, weight: 6 },
];

export interface CrawlOptions {
  submittedUrl: string;
  mode: ScanMode;
  signal?: AbortSignal;
  onProgress?: (event: AuditProgressEvent) => void;
  // Injectable DNS resolver solely for unit testing controlled fixtures
  resolveHost?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

function shouldSkipSampleUrl(urlStr: string): string | null {
  let u: URL;
  try {
    u = new URL(urlStr);
  } catch {
    return 'Malformed URL';
  }
  if (SKIP_PATH_PATTERNS.some((p) => p.test(u.pathname))) {
    return 'Skipped utility, account, checkout, search, or non-HTML asset URL';
  }
  if (u.searchParams.has('s') || u.searchParams.has('q') || u.searchParams.has('search')) {
    return 'Skipped internal search query URL';
  }
  if (u.searchParams.has('add-to-cart') || u.searchParams.has('action') && /logout|delete/i.test(u.searchParams.get('action') || '')) {
    return 'Skipped action or cart URL';
  }
  return null;
}

function scorePriority(urlStr: string): number {
  let u: URL;
  try {
    u = new URL(urlStr);
  } catch {
    return 0;
  }
  let score = 1;
  for (const item of HIGH_PRIORITY_PATTERNS) {
    if (item.re.test(u.pathname)) {
      score = Math.max(score, item.weight);
    }
  }
  // Prefer shallower, clean URLs with no heavy query strings
  const depth = u.pathname.split('/').filter(Boolean).length;
  if (depth <= 2) score += 2;
  if (u.search) score -= 2;
  return score;
}

function canonicalKey(urlStr: string): string {
  const u = stripTrackingParams(new URL(urlStr));
  u.hostname = u.hostname.toLowerCase();
  // Normalise trailing slash except root
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) {
    u.pathname = u.pathname.slice(0, -1);
  }
  return u.toString();
}

function buildScopeLabel(counts: {
  checkedCount: number;
  blockedCount: number;
  timedOutCount: number;
  failedCount: number;
  unsupportedCount: number;
}): string {
  const parts: string[] = [];
  parts.push(`${counts.checkedCount} ${counts.checkedCount === 1 ? 'page' : 'pages'} checked`);
  if (counts.blockedCount > 0) parts.push(`${counts.blockedCount} blocked`);
  if (counts.timedOutCount > 0) parts.push(`${counts.timedOutCount} timed out`);
  if (counts.failedCount > 0) parts.push(`${counts.failedCount} failed`);
  if (counts.unsupportedCount > 0) parts.push(`${counts.unsupportedCount} unsupported`);
  return parts.join(' · ');
}

async function probeSitemap(
  origin: string,
  robots: ParsedRobots,
  signal?: AbortSignal,
  resolveHost?: (hostname: string) => Promise<Array<{ address: string; family: number }>>
): Promise<CrawlSummary['sitemap']> {
  const candidates = Array.from(
    new Set([
      ...robots.sitemapUrls.slice(0, 2),
      `${origin.replace(/\/$/, '')}/sitemap.xml`,
    ])
  ).slice(0, 2);

  for (const candidate of candidates) {
    try {
      const res = await safeFetch(candidate, {
        timeoutMs: 6000,
        maxRedirects: 3,
        maxBytes: 500_000,
        signal,
        resolveHost,
      });

      if (res.statusCode >= 200 && res.statusCode < 300) {
        const trimmed = res.body.trim().slice(0, 2000);
        const looksLikeXml =
          /<(urlset|sitemapindex)\b/i.test(trimmed) ||
          (trimmed.startsWith('<?xml') && /loc>/i.test(res.body));
        if (looksLikeXml) {
          const fromRobots = robots.sitemapUrls.includes(candidate);
          return {
            status: 'found',
            url: res.finalUrl,
            statusCode: res.statusCode,
            note: fromRobots
              ? 'XML sitemap declared in robots.txt and reachable.'
              : 'XML sitemap discovered at default /sitemap.xml path.',
          };
        }
        return {
          status: 'invalid',
          url: res.finalUrl,
          statusCode: res.statusCode,
          note: 'Sitemap URL responded with HTTP 200, but content did not look like valid XML sitemap markup.',
        };
      }
      if (res.statusCode === 401 || res.statusCode === 403) {
        return {
          status: 'inaccessible',
          url: candidate,
          statusCode: res.statusCode,
          note: `Sitemap URL returned HTTP ${res.statusCode}.`,
        };
      }
    } catch (err) {
      if (err instanceof SafeFetchError && err.code === 'aborted') throw err;
      if (err instanceof SafeFetchError && err.code === 'blocked_network') {
        return {
          status: 'inaccessible',
          url: candidate,
          note: 'Sitemap URL was refused because it resolved to a restricted network address.',
        };
      }
    }
  }

  return {
    status: 'missing',
    note: 'No XML sitemap was declared in robots.txt or found at /sitemap.xml.',
  };
}

export async function runCrawl(options: CrawlOptions): Promise<CrawlSummary> {
  const { mode, signal, onProgress, resolveHost } = options;
  const maxPages = mode === 'sample' ? 10 : 1;

  // Validate submitted URL upfront (throws SafeFetchError for malformed / unsafe targets)
  const startUrlObj = normalizeInputUrl(options.submittedUrl);
  const normalizedStartUrl = stripTrackingParams(startUrlObj).toString();
  const pages: CrawledPage[] = [];
  const checkedLinks: LinkCheckResult[] = [];
  const visitedKeys = new Set<string>();

  const emitProgress = (stage: AuditProgressEvent['stage'], message: string, activeUrl?: string) => {
    const checked = pages.filter((p) => p.status === 'checked').length;
    const skipped = pages.filter((p) => p.status === 'skipped').length;
    const failed = pages.filter((p) => ['blocked', 'timed_out', 'failed', 'unsupported'].includes(p.status)).length;
    onProgress?.({
      type: 'progress',
      stage,
      message,
      pagesChecked: checked,
      pagesTarget: maxPages,
      pagesSkipped: skipped,
      pagesFailed: failed,
      activeUrl,
    });
  };

  emitProgress('fetching', 'Checking robots.txt and fetching the submitted landing page...', normalizedStartUrl);

  // Fetch robots.txt for initial origin first so crawl restrictions are strictly respected
  const initialRobots = await fetchRobotsTxt(startUrlObj.origin, signal, resolveHost);
  const initialPath = `${startUrlObj.pathname || '/'}${startUrlObj.search || ''}`;

  if (!initialRobots.isAllowed(initialPath)) {
    pages.push({
      pageId: 'p1',
      requestedUrl: normalizedStartUrl,
      finalUrl: normalizedStartUrl,
      status: 'blocked',
      durationMs: 0,
      reason: 'Blocked by robots.txt rules for this path. MarketRizz strictly respects crawl restrictions.',
      redirectChain: [],
    });
    const domain = startUrlObj.hostname.replace(/^www\./i, '');
    return {
      submittedUrl: options.submittedUrl,
      normalizedStartUrl,
      finalLandingUrl: normalizedStartUrl,
      landingOrigin: startUrlObj.origin,
      domain,
      mode,
      checkedCount: 0,
      blockedCount: 1,
      timedOutCount: 0,
      failedCount: 0,
      skippedCount: 0,
      unsupportedCount: 0,
      scopeLabel: '0 pages checked · 1 blocked',
      isSampleNote:
        mode === 'sample'
          ? 'Website sample could not proceed because the landing page is blocked by robots.txt.'
          : 'Quick audit of the exact submitted URL.',
      robotsTxt: {
        url: initialRobots.url,
        status: 'disallowed',
        statusCode: initialRobots.statusCode,
        landingAllowed: false,
        sitemapUrls: initialRobots.sitemapUrls,
        note: 'robots.txt disallows crawling the submitted landing page.',
      },
      sitemap: { status: 'untested', note: 'Sitemap probe skipped because landing page is disallowed.' },
      pages,
      checkedLinks,
    };
  }

  // Fetch the submitted landing page via shared safeFetch
  let landingRes;
  try {
    landingRes = await safeFetch(normalizedStartUrl, {
      timeoutMs: 12_000,
      maxRedirects: 5,
      maxBytes: 2_500_000,
      allowedContentTypes: ['text/html', 'application/xhtml+xml'],
      signal,
      resolveHost,
    });
  } catch (err) {
    if (err instanceof SafeFetchError && err.code === 'aborted') throw err;
    const isBlocked = err instanceof SafeFetchError && err.code === 'blocked_network';
    const isMalformed = err instanceof SafeFetchError && err.code === 'malformed_url';
    if (isBlocked || isMalformed) {
      // Surface critical safety/input errors directly to caller
      throw err;
    }
    const status: CrawledPage['status'] =
      err instanceof SafeFetchError && err.code === 'timeout'
        ? 'timed_out'
        : err instanceof SafeFetchError && err.code === 'unsupported_type'
          ? 'unsupported'
          : 'failed';
    pages.push({
      pageId: 'p1',
      requestedUrl: normalizedStartUrl,
      finalUrl: normalizedStartUrl,
      status,
      durationMs: 0,
      reason: err instanceof Error ? err.message : 'Unable to fetch landing page.',
      redirectChain: err instanceof SafeFetchError ? err.redirectChain : [],
    });
    const domain = startUrlObj.hostname.replace(/^www\./i, '');
    const counts = {
      checkedCount: 0,
      blockedCount: 0,
      timedOutCount: status === 'timed_out' ? 1 : 0,
      failedCount: status === 'failed' ? 1 : 0,
      unsupportedCount: status === 'unsupported' ? 1 : 0,
    };
    return {
      submittedUrl: options.submittedUrl,
      normalizedStartUrl,
      finalLandingUrl: normalizedStartUrl,
      landingOrigin: startUrlObj.origin,
      domain,
      mode,
      ...counts,
      skippedCount: 0,
      scopeLabel: buildScopeLabel(counts),
      isSampleNote: 'Could not read the landing page to sample additional pages.',
      robotsTxt: {
        url: initialRobots.url,
        status: initialRobots.status,
        statusCode: initialRobots.statusCode,
        landingAllowed: true,
        sitemapUrls: initialRobots.sitemapUrls,
        note: initialRobots.note,
      },
      sitemap: { status: 'untested', note: 'Sitemap probe skipped because landing page could not be fetched.' },
      pages,
      checkedLinks,
    };
  }

  const finalLandingObj = stripTrackingParams(new URL(landingRes.finalUrl));
  const finalLandingUrl = finalLandingObj.toString();
  const landingOrigin = finalLandingObj.origin;
  const domain = finalLandingObj.hostname.replace(/^www\./i, '');

  // If redirect changed origin, fetch robots.txt for the final origin as well
  const finalRobots =
    landingOrigin.toLowerCase() !== startUrlObj.origin.toLowerCase()
      ? await fetchRobotsTxt(landingOrigin, signal, resolveHost)
      : initialRobots;

  const finalLandingAllowed = finalRobots.isAllowed(`${finalLandingObj.pathname || '/'}${finalLandingObj.search || ''}`);
  if (!finalLandingAllowed) {
    pages.push({
      pageId: 'p1',
      requestedUrl: normalizedStartUrl,
      finalUrl: finalLandingUrl,
      status: 'blocked',
      statusCode: landingRes.statusCode,
      durationMs: landingRes.durationMs,
      reason: 'Redirect destination is blocked by robots.txt rules.',
      redirectChain: landingRes.redirectChain,
    });
    return {
      submittedUrl: options.submittedUrl,
      normalizedStartUrl,
      finalLandingUrl,
      landingOrigin,
      domain,
      mode,
      checkedCount: 0,
      blockedCount: 1,
      timedOutCount: 0,
      failedCount: 0,
      skippedCount: 0,
      unsupportedCount: 0,
      scopeLabel: '0 pages checked · 1 blocked',
      isSampleNote: 'Redirect destination is disallowed by robots.txt.',
      robotsTxt: {
        url: finalRobots.url,
        status: 'disallowed',
        statusCode: finalRobots.statusCode,
        landingAllowed: false,
        sitemapUrls: finalRobots.sitemapUrls,
        note: 'Final landing page path is disallowed in robots.txt.',
      },
      sitemap: { status: 'untested', note: 'Sitemap probe skipped because final page is disallowed.' },
      pages,
      checkedLinks,
    };
  }

  visitedKeys.add(canonicalKey(normalizedStartUrl));
  visitedKeys.add(canonicalKey(finalLandingUrl));

  emitProgress('inspecting', `Inspecting HTML of ${finalLandingUrl}...`, finalLandingUrl);

  const isHtmlLanding =
    landingRes.statusCode >= 200 &&
    landingRes.statusCode < 400 &&
    (!landingRes.contentType ||
      landingRes.contentType.includes('html') ||
      landingRes.contentType.includes('xhtml'));

  const landingExtracted = isHtmlLanding
    ? extractPageData(landingRes.body, 'p1', finalLandingUrl, landingOrigin)
    : undefined;

  pages.push({
    pageId: 'p1',
    requestedUrl: normalizedStartUrl,
    finalUrl: finalLandingUrl,
    status: landingRes.statusCode >= 400 ? 'failed' : isHtmlLanding ? 'checked' : 'unsupported',
    statusCode: landingRes.statusCode,
    contentType: landingRes.contentType,
    durationMs: landingRes.durationMs,
    reason:
      landingRes.statusCode >= 400
        ? `Page returned HTTP ${landingRes.statusCode}.`
        : !isHtmlLanding
          ? `Unsupported content type: ${landingRes.contentType}`
          : landingExtracted?.jsDependentSuspected
            ? 'Page appears JavaScript-dependent with minimal static HTML.'
            : undefined,
    redirectChain: landingRes.redirectChain,
    xRobotsTag: landingRes.headers['x-robots-tag'],
    ...landingExtracted,
  });

  // Probe sitemap while we have the origin robots
  const sitemap = await probeSitemap(landingOrigin, finalRobots, signal, resolveHost);

  // Sample up to 9 additional unique internal HTML pages if mode === 'sample'
  if (mode === 'sample' && landingExtracted) {
    const candidateMap = new Map<string, { url: string; priority: number; foundOn: string; anchor: string }>();

    const registerLinks = (links: NonNullable<CrawledPage['internalLinks']>, foundOn: string) => {
      for (const link of links) {
        const key = canonicalKey(link.resolvedUrl);
        if (visitedKeys.has(key)) continue;
        const skipReason = shouldSkipSampleUrl(link.resolvedUrl);
        if (skipReason) {
          if (!pages.some((p) => p.requestedUrl === link.resolvedUrl) && pages.filter((p) => p.status === 'skipped').length < 15) {
            pages.push({
              pageId: `skip-${pages.length + 1}`,
              requestedUrl: link.resolvedUrl,
              finalUrl: link.resolvedUrl,
              status: 'skipped',
              durationMs: 0,
              reason: skipReason,
              redirectChain: [],
            });
          }
          visitedKeys.add(key);
          continue;
        }
        if (!candidateMap.has(key)) {
          candidateMap.set(key, {
            url: stripTrackingParams(new URL(link.resolvedUrl)).toString(),
            priority: scorePriority(link.resolvedUrl),
            foundOn,
            anchor: link.anchorText,
          });
        }
      }
    };

    registerLinks(landingExtracted.internalLinks, finalLandingUrl);

    const queue = Array.from(candidateMap.values())
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 18); // Small buffer in case some fail/block

    let nextPageNum = 2;
    const targetExtra = 9;
    let attemptedExtra = 0;

    // Controlled concurrency of 3
    const concurrency = 3;
    let cursor = 0;

    const worker = async () => {
      while (cursor < queue.length && attemptedExtra < targetExtra) {
        if (signal?.aborted) throw new SafeFetchError('aborted', 'Audit cancelled by user.');
        const item = queue[cursor++];
        const key = canonicalKey(item.url);
        if (visitedKeys.has(key)) continue;
        visitedKeys.add(key);

        const u = new URL(item.url);
        const pAndS = `${u.pathname || '/'}${u.search || ''}`;
        if (!finalRobots.isAllowed(pAndS)) {
          pages.push({
            pageId: `blk-${nextPageNum++}`,
            requestedUrl: item.url,
            finalUrl: item.url,
            status: 'blocked',
            durationMs: 0,
            reason: 'Disallowed by robots.txt.',
            redirectChain: [],
          });
          checkedLinks.push({
            url: item.url,
            foundOnUrl: item.foundOn,
            anchorText: item.anchor,
            status: 'blocked',
            reason: 'Disallowed by robots.txt.',
          });
          attemptedExtra += 1;
          emitProgress('fetching', `Skipped robots-blocked page: ${u.pathname}`, item.url);
          continue;
        }

        attemptedExtra += 1;
        const pageId = `p${nextPageNum++}`;
        emitProgress('fetching', `Fetching sample page ${attemptedExtra} of ${targetExtra}...`, item.url);

        try {
          const res = await safeFetch(item.url, {
            timeoutMs: 9_000,
            maxRedirects: 4,
            maxBytes: 2_000_000,
            allowedContentTypes: ['text/html', 'application/xhtml+xml'],
            signal,
            resolveHost,
          });

          const fUrlObj = new URL(res.finalUrl);
          // Stay on the final landing page origin
          if (fUrlObj.origin.toLowerCase() !== landingOrigin.toLowerCase()) {
            pages.push({
              pageId,
              requestedUrl: item.url,
              finalUrl: res.finalUrl,
              status: 'skipped',
              statusCode: res.statusCode,
              durationMs: res.durationMs,
              reason: 'Redirected to a different domain outside the website sample.',
              redirectChain: res.redirectChain,
            });
            continue;
          }

          visitedKeys.add(canonicalKey(res.finalUrl));

          if (res.statusCode >= 400) {
            pages.push({
              pageId,
              requestedUrl: item.url,
              finalUrl: res.finalUrl,
              status: 'failed',
              statusCode: res.statusCode,
              contentType: res.contentType,
              durationMs: res.durationMs,
              reason: `HTTP ${res.statusCode}`,
              redirectChain: res.redirectChain,
              xRobotsTag: res.headers['x-robots-tag'],
            });
            checkedLinks.push({
              url: item.url,
              foundOnUrl: item.foundOn,
              anchorText: item.anchor,
              status: 'broken',
              statusCode: res.statusCode,
              reason: `Returned HTTP ${res.statusCode}`,
            });
            continue;
          }

          const extracted = extractPageData(res.body, pageId, res.finalUrl, landingOrigin);
          pages.push({
            pageId,
            requestedUrl: item.url,
            finalUrl: res.finalUrl,
            status: 'checked',
            statusCode: res.statusCode,
            contentType: res.contentType,
            durationMs: res.durationMs,
            redirectChain: res.redirectChain,
            xRobotsTag: res.headers['x-robots-tag'],
            ...extracted,
          });
          checkedLinks.push({
            url: item.url,
            foundOnUrl: item.foundOn,
            anchorText: item.anchor,
            status: 'ok',
            statusCode: res.statusCode,
          });
        } catch (err) {
          if (err instanceof SafeFetchError && err.code === 'aborted') throw err;
          const status: CrawledPage['status'] =
            err instanceof SafeFetchError && err.code === 'timeout'
              ? 'timed_out'
              : err instanceof SafeFetchError && err.code === 'blocked_network'
                ? 'blocked'
                : err instanceof SafeFetchError && err.code === 'unsupported_type'
                  ? 'unsupported'
                  : 'failed';
          pages.push({
            pageId,
            requestedUrl: item.url,
            finalUrl: item.url,
            status,
            durationMs: 0,
            reason: err instanceof Error ? err.message : 'Request failed.',
            redirectChain: err instanceof SafeFetchError ? err.redirectChain : [],
          });
          checkedLinks.push({
            url: item.url,
            foundOnUrl: item.foundOn,
            anchorText: item.anchor,
            status:
              status === 'timed_out'
                ? 'timed_out'
                : status === 'blocked'
                  ? 'blocked'
                  : 'inaccessible',
            reason: err instanceof Error ? err.message : 'Request failed.',
          });
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, () => worker()));
  }

  // Record untested links note (for Quick audit or links beyond budget)
  if (landingExtracted && checkedLinks.length === 0 && landingExtracted.internalLinks.length > 0) {
    for (const l of landingExtracted.internalLinks.slice(0, 5)) {
      if (canonicalKey(l.resolvedUrl) === canonicalKey(finalLandingUrl)) continue;
      checkedLinks.push({
        url: l.resolvedUrl,
        foundOnUrl: finalLandingUrl,
        anchorText: l.anchorText,
        status: 'untested',
        reason: mode === 'quick' ? 'Not requested in Quick audit (single-page scan).' : 'Outside sample budget.',
      });
    }
  }

  const checkedCount = pages.filter((p) => p.status === 'checked').length;
  const blockedCount = pages.filter((p) => p.status === 'blocked').length;
  const timedOutCount = pages.filter((p) => p.status === 'timed_out').length;
  const failedCount = pages.filter((p) => p.status === 'failed').length;
  const skippedCount = pages.filter((p) => p.status === 'skipped').length;
  const unsupportedCount = pages.filter((p) => p.status === 'unsupported').length;

  const scopeLabel = buildScopeLabel({
    checkedCount,
    blockedCount,
    timedOutCount,
    failedCount,
    unsupportedCount,
  });

  emitProgress('inspecting', `Completed HTML inspection (${scopeLabel}).`);

  return {
    submittedUrl: options.submittedUrl,
    normalizedStartUrl,
    finalLandingUrl,
    landingOrigin,
    domain,
    mode,
    checkedCount,
    blockedCount,
    timedOutCount,
    failedCount,
    skippedCount,
    unsupportedCount,
    scopeLabel,
    isSampleNote:
      mode === 'sample'
        ? `Sample of up to 10 pages starting from the submitted page (${checkedCount} checked). Findings apply only to the checked sample, not the entire domain.`
        : 'Quick audit of the exact submitted page only. Run a Website sample to check up to 9 linked internal pages.',
    robotsTxt: {
      url: finalRobots.url,
      status: finalRobots.status,
      statusCode: finalRobots.statusCode,
      landingAllowed: true,
      sitemapUrls: finalRobots.sitemapUrls,
      note: finalRobots.note,
    },
    sitemap,
    pages,
    checkedLinks,
  };
}
