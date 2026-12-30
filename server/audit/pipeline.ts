import crypto from 'node:crypto';
import { computeScores } from '../../src/shared/scoring.ts';
import { CHECK_DEFINITIONS, getCheckDefinition } from '../../src/shared/scoringConfig.ts';
import type {
  AiAnalysisPayload,
  AuditFinding,
  AuditProgressEvent,
  AuditRequest,
  AuditResult,
  CheckOutcome,
  CheckResultItem,
  CrawlSummary,
  PageSpeedResult,
} from '../../src/shared/types.ts';
import { buildActionPlan } from './actionPlan.ts';
import { runCrawl } from './crawler.ts';
import { runGeminiAnalysis } from './gemini.ts';
import { getAveragePageSpeedScore, runPageSpeed } from './pagespeed.ts';
import { runDeterministicChecks } from './technicalChecks.ts';

function buildQualitativeCheckItems(ai: AiAnalysisPayload): {
  onPageQual: CheckResultItem[];
  contentQual: CheckResultItem[];
  aiSearchQual: CheckResultItem[];
  aiFindings: AuditFinding[];
} {
  const qualDefs = CHECK_DEFINITIONS.filter((c) => c.evaluator === 'qualitative');
  const aiMap = new Map(ai.qualitativeChecks.map((c) => [c.checkId, c]));
  const onPageQual: CheckResultItem[] = [];
  const contentQual: CheckResultItem[] = [];
  const aiSearchQual: CheckResultItem[] = [];
  const aiFindings: AuditFinding[] = [];
  let seq = 1;

  for (const def of qualDefs) {
    const evalItem = ai.status === 'ok' ? aiMap.get(def.id) : undefined;
    const outcome: CheckOutcome = evalItem ? evalItem.outcome : 'not_verified';
    const evidenceSummary = evalItem
      ? evalItem.reasoning
      : ai.errorMessage || 'AI editorial review was unavailable for this check.';
    const criteriaUsed =
      outcome === 'pass'
        ? def.criteria.pass
        : outcome === 'needs_improvement'
          ? def.criteria.needsImprovement || 'Partially meets check criteria; review details.'
          : outcome === 'fail'
            ? def.criteria.fail
            : def.criteria.notVerified || 'Could not be verified.';

    const item: CheckResultItem = {
      checkId: def.id,
      category: def.category,
      name: def.name,
      scope: def.scope,
      evaluator: 'qualitative',
      outcome,
      scoreValue: null,
      evidenceSummary,
      criteriaUsed,
      origin: 'ai_suggestion',
    };

    if (def.category === 'on_page') onPageQual.push(item);
    else if (def.category === 'content') contentQual.push(item);
    else if (def.category === 'ai_search') aiSearchQual.push(item);

    // Emit actionable findings for qualitative Needs improvement / Fail items
    if (outcome === 'fail' || outcome === 'needs_improvement') {
      aiFindings.push({
        id: `af-${seq++}`,
        checkId: def.id,
        category: def.category,
        title: `${def.name}: ${outcome === 'fail' ? 'Needs attention' : 'Can be clearer'}`,
        sourceUrl: '',
        affectedUrls: [],
        observedEvidence: evalItem?.evidenceIds.length
          ? `${evalItem.reasoning} (Refs: ${evalItem.evidenceIds.join(', ')})`
          : evalItem?.reasoning || '',
        status: 'open',
        severity: outcome === 'fail' ? 'high' : 'medium',
        origin: 'ai_suggestion',
        explanation:
          def.category === 'ai_search'
            ? `${def.criteria.pass} (Diagnostic AI search readiness estimate, not a measured ranking or citation score.)`
            : def.criteria.pass,
        fix:
          def.category === 'on_page'
            ? 'Review the suggested rewrites under On-page SEO and adjust titles, descriptions, or headings to be more specific.'
            : def.category === 'content'
              ? 'Apply the relevant before/after improvement in the Content section using verified facts from your business.'
              : 'Add concise, fact-backed answers and consistent business details in the recommended section under AI Search.',
        owner: def.category === 'on_page' ? 'Marketer' : 'Writer',
        effort: def.category === 'on_page' ? 'Low' : 'Medium',
        verifyStep: 'Publish the update and run a fresh audit to re-evaluate with new page evidence.',
        expectedBenefit:
          def.category === 'content'
            ? 'Helps visitors quickly understand your offer and take the next step.'
            : def.category === 'ai_search'
              ? 'Makes verified business facts easier for readers and search parsers to find.'
              : 'Improves snippet clarity and page relevance.',
      });
    }
  }

  return { onPageQual, contentQual, aiSearchQual, aiFindings };
}

export function buildLimitations(
  crawl: CrawlSummary,
  pagespeed: PageSpeedResult,
  ai: AiAnalysisPayload
): string[] {
  const list: string[] = [];
  if (crawl.mode === 'sample') {
    list.push(
      `This report covers a sample of ${crawl.checkedCount} checked HTML page(s) (${crawl.scopeLabel}), not the entire domain.`
    );
  } else {
    list.push('Quick audit inspected only the exact submitted URL. Linked pages were not crawled.');
  }
  list.push(
    'MarketRizz parses fetched HTML without executing client-side JavaScript. Pages that render primarily in the browser may have limited checks marked "Not verified".'
  );
  list.push(
    'HTML tags alone cannot confirm whether a page is indexed in Google Search or how it ranks.'
  );
  if (pagespeed.status !== 'ok') {
    list.push(
      pagespeed.status === 'partial'
        ? `PageSpeed Insights completed partially: ${pagespeed.note}`
        : `PageSpeed Insights lab tests were unavailable: ${pagespeed.note}`
    );
  } else {
    list.push(
      'Performance metrics from Lighthouse are simulated lab tests. Field data (CrUX) is shown only when Google reports real-user measurements.'
    );
  }
  if (ai.status !== 'ok') {
    list.push(`AI editorial analysis unavailable: ${ai.errorMessage || 'Check configuration or retry.'}`);
  } else if (ai.droppedUnverifiedQuotes > 0) {
    list.push(
      `${ai.droppedUnverifiedQuotes} unverified AI quote(s) were automatically removed because they did not match retrieved page text.`
    );
  }
  list.push(
    'AI search readiness is a diagnostic estimate — MarketRizz does not measure mentions, citations, or rankings in Google AI Overviews, Gemini, ChatGPT, or Perplexity.'
  );
  if (crawl.blockedCount > 0 || crawl.timedOutCount > 0 || crawl.failedCount > 0) {
    list.push(
      `Some URLs could not be inspected (${crawl.scopeLabel}). See the Audited URLs list for exact reasons.`
    );
  }
  return list;
}

export function assembleAuditResult(params: {
  id: string;
  createdAt: string;
  request: AuditRequest;
  crawl: CrawlSummary;
  pagespeed: PageSpeedResult;
  ai: AiAnalysisPayload;
  durationMs: number;
}): AuditResult {
  const { id, createdAt, request, crawl, pagespeed, ai, durationMs } = params;
  const deterministic = runDeterministicChecks(crawl);
  const { onPageQual, contentQual, aiSearchQual, aiFindings } = buildQualitativeCheckItems(ai);

  // Fill source URL for AI findings
  const landingUrl = crawl.finalLandingUrl || crawl.normalizedStartUrl;
  const hydratedAiFindings = aiFindings.map((f) => ({
    ...f,
    sourceUrl: landingUrl,
    affectedUrls: [landingUrl],
  }));

  const perfDef = getCheckDefinition('perf_lighthouse_avg')!;
  const perfAvg = getAveragePageSpeedScore(pagespeed);
  const perfCheck: CheckResultItem = {
    checkId: perfDef.id,
    category: 'performance',
    name: perfDef.name,
    scope: 'site',
    evaluator: 'pagespeed',
    outcome:
      perfAvg === null
        ? 'not_verified'
        : perfAvg >= 90
          ? 'pass'
          : perfAvg >= 50
            ? 'needs_improvement'
            : 'fail',
    scoreValue: perfAvg !== null ? perfAvg / 100 : null,
    evidenceSummary:
      perfAvg !== null
        ? `Mobile: ${pagespeed.mobile.performanceScore ?? 'N/A'} · Desktop: ${pagespeed.desktop.performanceScore ?? 'N/A'} (Lab test average: ${perfAvg.toFixed(1)})`
        : pagespeed.note || 'PageSpeed Insights unavailable.',
    criteriaUsed: perfDef.criteria.pass,
    origin: 'measured',
  };

  const landingPage = crawl.pages[0];
  const mainPageReadable = Boolean(
    landingPage && landingPage.status === 'checked' && landingPage.htmlUsable
  );
  const mainPageUnreadableReason = !landingPage
    ? 'No landing page data was collected.'
    : landingPage.status === 'blocked'
      ? `The landing page was blocked (${landingPage.reason || 'robots.txt restriction'}).`
      : landingPage.status !== 'checked'
        ? `The landing page could not be loaded (${landingPage.reason || landingPage.status}).`
        : !landingPage.htmlUsable
          ? 'The landing page appears JavaScript-dependent with insufficient static HTML to assess reliably.'
          : undefined;

  const scoring = computeScores(
    [
      {
        categoryId: 'on_page',
        checks: [...deterministic.onPageChecks, ...onPageQual],
        unavailableReason: !mainPageReadable ? mainPageUnreadableReason : undefined,
      },
      {
        categoryId: 'technical',
        checks: deterministic.technicalChecks,
        unavailableReason: crawl.pages.length === 0 ? 'No technical data collected.' : undefined,
      },
      {
        categoryId: 'content',
        checks: contentQual,
        unavailableReason:
          ai.status !== 'ok'
            ? ai.errorMessage || 'Requires Gemini editorial review.'
            : !mainPageReadable
              ? mainPageUnreadableReason
              : undefined,
      },
      {
        categoryId: 'performance',
        checks: [perfCheck],
        overrideScore: perfAvg,
        unavailableReason: perfAvg === null ? pagespeed.note || 'PageSpeed Insights unavailable.' : undefined,
      },
      {
        categoryId: 'ai_search',
        checks: aiSearchQual,
        unavailableReason:
          ai.status !== 'ok'
            ? ai.errorMessage || 'Requires Gemini editorial review.'
            : !mainPageReadable
              ? mainPageUnreadableReason
              : undefined,
      },
    ],
    {
      mainPageReadable,
      mainPageUnreadableReason,
    }
  );

  // Add performance finding if mobile/desktop lab score is low
  const allFindings: AuditFinding[] = [...deterministic.findings, ...hydratedAiFindings];
  if (pagespeed.mobile.status === 'ok' && typeof pagespeed.mobile.performanceScore === 'number' && pagespeed.mobile.performanceScore < 60) {
    const topOpp = pagespeed.mobile.opportunities[0];
    allFindings.push({
      id: 'f-perf-mobile',
      checkId: 'perf_lighthouse_avg',
      category: 'performance',
      title: `Slow mobile Lighthouse lab score (${pagespeed.mobile.performanceScore}/100)`,
      sourceUrl: pagespeed.testedUrl,
      affectedUrls: [pagespeed.testedUrl],
      observedEvidence: `Mobile lab test: score ${pagespeed.mobile.performanceScore}/100 · LCP ${pagespeed.mobile.metrics?.lcp || 'N/A'} · CLS ${pagespeed.mobile.metrics?.cls || 'N/A'} · TBT ${pagespeed.mobile.metrics?.tbt || 'N/A'}`,
      status: 'open',
      severity: pagespeed.mobile.performanceScore < 40 ? 'high' : 'medium',
      origin: 'measured',
      explanation:
        'Lighthouse simulates a throttled mobile connection (lab test). Slow loading increases drop-offs, especially for mobile visitors.',
      fix: topOpp
        ? `Start with the top reported opportunity: ${topOpp.title}${topOpp.displayValue ? ` (${topOpp.displayValue})` : ''}.`
        : 'Review image sizes, render-blocking scripts, and unused CSS/JS in the Technical SEO performance panel.',
      owner: 'Developer',
      effort: 'Medium',
      verifyStep: 'Retry PageSpeed Insights after deploying performance changes.',
      expectedBenefit: 'Faster initial load and smoother mobile experience.',
    });
  }

  const { fixFirst, actionPlan } = buildActionPlan(allFindings);
  const limitations = buildLimitations(crawl, pagespeed, ai);

  return {
    id,
    createdAt,
    isSample: false,
    domain: crawl.domain,
    submittedUrl: request.url,
    finalLandingUrl: crawl.finalLandingUrl,
    mode: request.mode,
    tailor: request.tailor,
    crawl,
    scoring,
    findings: allFindings,
    fixFirst,
    actionPlan,
    technicalChecklist: deterministic.technicalChecklist,
    pagespeed,
    ai,
    limitations,
    privacySummary:
      'Bounded page extracts and verified HTML facts are sent to Google Gemini to generate recommendations. The submitted landing URL is sent to Google PageSpeed Insights v5. Forms, secrets, scripts, and sensitive query parameters are excluded.',
    durationMs,
  };
}

export async function runFullAuditPipeline(
  request: AuditRequest,
  options: {
    signal?: AbortSignal;
    onProgress?: (event: AuditProgressEvent) => void;
    resolveHost?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    skipPageSpeed?: boolean;
    skipGemini?: boolean;
  } = {}
): Promise<AuditResult> {
  const startedAt = Date.now();
  const auditId = crypto.randomUUID();
  const { signal, onProgress, resolveHost } = options;

  // Stage 1 & 2: Crawl & HTML extraction
  const crawl = await runCrawl({
    submittedUrl: request.url,
    mode: request.mode,
    signal,
    onProgress,
    resolveHost,
  });

  if (signal?.aborted) throw new Error('Audit cancelled by user.');

  const landingUrl = crawl.finalLandingUrl || crawl.normalizedStartUrl;
  const maxPages = request.mode === 'sample' ? 10 : 1;

  // Stage 3: PageSpeed Insights (runs only if landing page could be reached safely)
  onProgress?.({
    type: 'progress',
    stage: 'performance',
    message: 'Measuring mobile and desktop lab performance with PageSpeed Insights...',
    pagesChecked: crawl.checkedCount,
    pagesTarget: maxPages,
    pagesSkipped: crawl.skippedCount,
    pagesFailed: crawl.blockedCount + crawl.timedOutCount + crawl.failedCount,
    activeUrl: landingUrl,
  });

  let pagespeed: PageSpeedResult;
  if (options.skipPageSpeed || crawl.checkedCount === 0) {
    pagespeed = {
      status: 'unavailable',
      fetchedAt: new Date().toISOString(),
      testedUrl: landingUrl,
      keyConfigured: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
      mobile: {
        strategy: 'mobile',
        status: 'unavailable',
        errorMessage: crawl.checkedCount === 0 ? 'Skipped because the landing page could not be read.' : 'Skipped for fixture test.',
        labTest: true,
        opportunities: [],
      },
      desktop: {
        strategy: 'desktop',
        status: 'unavailable',
        errorMessage: crawl.checkedCount === 0 ? 'Skipped because the landing page could not be read.' : 'Skipped for fixture test.',
        labTest: true,
        opportunities: [],
      },
      note: crawl.checkedCount === 0 ? 'Performance test skipped because landing page could not be loaded.' : 'PageSpeed skipped.',
    };
  } else {
    pagespeed = await runPageSpeed(landingUrl, signal);
  }

  if (signal?.aborted) throw new Error('Audit cancelled by user.');

  // Stage 4: Gemini analysis
  onProgress?.({
    type: 'progress',
    stage: 'analyzing',
    message: 'Generating evidence-backed recommendations and rewrites with Gemini...',
    pagesChecked: crawl.checkedCount,
    pagesTarget: maxPages,
    pagesSkipped: crawl.skippedCount,
    pagesFailed: crawl.blockedCount + crawl.timedOutCount + crawl.failedCount,
  });

  const ai: AiAnalysisPayload = options.skipGemini
    ? {
        status: 'unavailable',
        errorMessage: 'AI analysis skipped for fixture test.',
        attemptsUsed: 0,
        droppedUnverifiedQuotes: 0,
        qualitativeChecks: [],
        rewrites: [],
        contentImprovements: [],
        contentIdeas: [],
        keywords: [],
      }
    : await runGeminiAnalysis(crawl, request.tailor, signal);

  // Stage 5: Prepare report & score deterministically
  onProgress?.({
    type: 'progress',
    stage: 'preparing',
    message: 'Calculating MarketRizz audit score and assembling your report...',
    pagesChecked: crawl.checkedCount,
    pagesTarget: maxPages,
    pagesSkipped: crawl.skippedCount,
    pagesFailed: crawl.blockedCount + crawl.timedOutCount + crawl.failedCount,
  });

  return assembleAuditResult({
    id: auditId,
    createdAt: new Date().toISOString(),
    request,
    crawl,
    pagespeed,
    ai,
    durationMs: Date.now() - startedAt,
  });
}
