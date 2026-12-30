import { getCheckDefinition } from '../../src/shared/scoringConfig.ts';
import type {
  AuditFinding,
  CheckOutcome,
  CheckResultItem,
  CrawledPage,
  CrawlSummary,
  TechnicalChecklistItem,
} from '../../src/shared/types.ts';

const GENERIC_TITLES = new Set([
  'home',
  'homepage',
  'welcome',
  'untitled',
  'untitled document',
  'index',
  'page',
  'new page',
  'my site',
  'website',
]);

const GENERIC_H1S = new Set([
  'home',
  'welcome',
  'hello',
  'hello world',
  'untitled',
  'index',
  'about',
  'main',
]);

function makeCheck(
  checkId: string,
  outcome: CheckOutcome,
  evidenceSummary: string,
  pageResults?: CheckResultItem['pageResults'],
  origin: CheckResultItem['origin'] = 'measured'
): CheckResultItem {
  const def = getCheckDefinition(checkId)!;
  const criteriaUsed =
    outcome === 'pass'
      ? def.criteria.pass
      : outcome === 'needs_improvement'
        ? def.criteria.needsImprovement || 'Partially meets check criteria; review details.'
        : outcome === 'fail'
          ? def.criteria.fail
          : outcome === 'not_applicable'
            ? def.criteria.notApplicable || 'Not applicable for this scan.'
            : def.criteria.notVerified || 'Could not be verified.';

  return {
    checkId,
    category: def.category,
    name: def.name,
    scope: def.scope,
    evaluator: def.evaluator,
    outcome,
    scoreValue: null, // populated by computeScores
    pageResults,
    evidenceSummary,
    criteriaUsed,
    origin,
  };
}

function parseDirectives(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .toLowerCase()
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export interface DeterministicAuditOutput {
  onPageChecks: CheckResultItem[];
  technicalChecks: CheckResultItem[];
  findings: AuditFinding[];
  technicalChecklist: TechnicalChecklistItem[];
}

export function runDeterministicChecks(crawl: CrawlSummary): DeterministicAuditOutput {
  const checkedPages = crawl.pages.filter((p) => p.status === 'checked');
  const usablePages = checkedPages.filter((p) => p.htmlUsable);
  const findings: AuditFinding[] = [];
  const technicalChecklist: TechnicalChecklistItem[] = [];
  const onPageChecks: CheckResultItem[] = [];
  const technicalChecks: CheckResultItem[] = [];

  let findingSeq = 1;
  const addFinding = (f: Omit<AuditFinding, 'id'>) => {
    findings.push({ id: `f-${findingSeq++}`, ...f });
  };

  // --- ON-PAGE SEO MEASURED CHECKS ---

  // 1. Title presence
  const titlePageResults = checkedPages.map((p) => {
    if (!p.htmlUsable && !p.title) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_verified' as CheckOutcome, evidence: 'HTML could not be reliably assessed.' };
    }
    const t = (p.title || '').trim();
    if (!t) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: 'Missing or empty <title> tag.' };
    }
    if (GENERIC_TITLES.has(t.toLowerCase())) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: `Generic title: "${t}"` };
    }
    return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `Title (${t.length} chars): "${t}"` };
  });
  const missingTitles = titlePageResults.filter((r) => r.outcome === 'fail');
  const genericTitles = titlePageResults.filter((r) => r.outcome === 'needs_improvement');
  const overallTitlePresence: CheckOutcome =
    titlePageResults.length === 0
      ? 'not_verified'
      : titlePageResults.every((r) => r.outcome === 'not_verified')
        ? 'not_verified'
        : missingTitles.length > 0
          ? 'fail'
          : genericTitles.length > 0
            ? 'needs_improvement'
            : 'pass';

  onPageChecks.push(
    makeCheck(
      'onpage_title_presence',
      overallTitlePresence,
      missingTitles.length > 0
        ? `${missingTitles.length} page(s) missing a <title> tag.`
        : genericTitles.length > 0
          ? `${genericTitles.length} page(s) use a generic title.`
          : titlePageResults.length > 0
            ? 'All checked pages contain a non-empty title.'
            : 'No readable HTML pages to verify.',
      titlePageResults
    )
  );

  if (missingTitles.length > 0) {
    addFinding({
      checkId: 'onpage_title_presence',
      category: 'on_page',
      title: 'Missing or empty page title tag',
      sourceUrl: missingTitles[0].url,
      affectedUrls: missingTitles.map((r) => r.url),
      observedEvidence: `Empty or absent <title> element on ${missingTitles.length} checked page(s).`,
      status: 'open',
      severity: 'high',
      origin: 'measured',
      explanation:
        'The HTML <title> tag is the primary label shown in browser tabs and often used as the headline in search results. Without one, visitors and search engines lose clear context about the page.',
      fix: 'Add a unique, descriptive <title> element inside <head> that states the page topic or offer and brand name.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Re-run the audit and confirm the <title> tag contains descriptive text for each affected URL.',
      expectedBenefit: 'Improves clarity in search snippets and browser tabs.',
    });
  } else if (genericTitles.length > 0) {
    addFinding({
      checkId: 'onpage_title_presence',
      category: 'on_page',
      title: 'Generic placeholder page title',
      sourceUrl: genericTitles[0].url,
      affectedUrls: genericTitles.map((r) => r.url),
      observedEvidence: genericTitles.map((r) => r.evidence).join('; '),
      status: 'open',
      severity: 'medium',
      origin: 'measured',
      explanation: 'A generic title such as "Home" or "Welcome" does not tell prospective visitors what the page offers.',
      fix: 'Replace with a specific title describing the main service, product, or topic and your brand name.',
      owner: 'Marketer',
      effort: 'Low',
      verifyStep: 'View page source or run a fresh audit to confirm the updated title.',
      expectedBenefit: 'Helps searchers immediately recognise relevance before clicking.',
    });
  }

  // Note: title length treated as context for review, never an automatic penalty
  const longOrShortTitles = checkedPages.filter(
    (p) => p.title && (p.title.length > 65 || p.title.length < 20)
  );
  if (longOrShortTitles.length > 0) {
    addFinding({
      category: 'on_page',
      title: 'Review title length context (informational)',
      sourceUrl: longOrShortTitles[0].finalUrl,
      affectedUrls: longOrShortTitles.map((p) => p.finalUrl),
      observedEvidence: longOrShortTitles
        .map((p) => `${p.finalUrl}: ${p.title?.length} chars ("${p.title}")`)
        .slice(0, 4)
        .join(' | '),
      status: 'manual_review',
      severity: 'info',
      origin: 'manual_review',
      explanation:
        'Titles under 20 characters may lack context, while titles over 65 characters may truncate in search previews. Length alone is not an automatic penalty.',
      fix: 'Review whether the key message stays clear and readable in search previews. Keep concise or longer titles when they accurately serve users.',
      owner: 'Marketer',
      effort: 'Low',
      verifyStep: 'Check the search preview in On-page SEO after editing.',
      expectedBenefit: 'Reduces unexpected truncation of important words.',
    });
  }

  // 2. Meta description presence
  const metaPageResults = checkedPages.map((p) => {
    if (!p.htmlUsable && !p.metaDescription) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_verified' as CheckOutcome, evidence: 'HTML could not be reliably assessed.' };
    }
    const m = (p.metaDescription || '').trim();
    if (!m) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: 'Missing or empty meta description.' };
    }
    if (m.length < 25) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: `Very brief meta description (${m.length} chars): "${m}"` };
    }
    return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `Meta description (${m.length} chars) present.` };
  });
  const missingMetas = metaPageResults.filter((r) => r.outcome === 'fail');
  const briefMetas = metaPageResults.filter((r) => r.outcome === 'needs_improvement');
  const overallMetaPresence: CheckOutcome =
    metaPageResults.length === 0 || metaPageResults.every((r) => r.outcome === 'not_verified')
      ? 'not_verified'
      : missingMetas.length > 0
        ? 'fail'
        : briefMetas.length > 0
          ? 'needs_improvement'
          : 'pass';

  onPageChecks.push(
    makeCheck(
      'onpage_meta_presence',
      overallMetaPresence,
      missingMetas.length > 0
        ? `${missingMetas.length} page(s) missing a meta description.`
        : briefMetas.length > 0
          ? `${briefMetas.length} page(s) have a very brief meta description.`
          : metaPageResults.length > 0
            ? 'All checked pages contain a meta description.'
            : 'No readable HTML pages to verify.',
      metaPageResults
    )
  );

  if (missingMetas.length > 0) {
    addFinding({
      checkId: 'onpage_meta_presence',
      category: 'on_page',
      title: 'Missing meta description',
      sourceUrl: missingMetas[0].url,
      affectedUrls: missingMetas.map((r) => r.url),
      observedEvidence: `No <meta name="description"> content found on ${missingMetas.length} page(s).`,
      status: 'open',
      severity: 'medium',
      origin: 'measured',
      explanation:
        'Search engines may still generate a snippet from page text, so missing a meta description does not block indexing, but it reduces your control over how the page is summarised.',
      fix: 'Write a clear, natural 1–2 sentence summary describing what the page offers and who it helps.',
      owner: 'Marketer',
      effort: 'Low',
      verifyStep: 'Re-run the audit to verify the meta description appears in page HTML.',
      expectedBenefit: 'Improves snippet clarity and click appeal in search results.',
    });
  }

  // 3. H1 presence
  const h1PageResults = checkedPages.map((p) => {
    if (!p.htmlUsable) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_verified' as CheckOutcome, evidence: 'HTML could not be reliably assessed or appears JavaScript-dependent.' };
    }
    const h1s = p.h1s || [];
    if (h1s.length === 0) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: 'No <h1> heading found.' };
    }
    if (h1s.length === 1 && GENERIC_H1S.has(h1s[0].toLowerCase().trim())) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: `Generic H1: "${h1s[0]}"` };
    }
    const extra = h1s.length > 1 ? ` (${h1s.length} H1 tags present — review for hierarchy)` : '';
    return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `H1: "${h1s[0]}"${extra}` };
  });
  const missingH1 = h1PageResults.filter((r) => r.outcome === 'fail');
  const genericH1 = h1PageResults.filter((r) => r.outcome === 'needs_improvement');
  const overallH1: CheckOutcome =
    h1PageResults.length === 0 || h1PageResults.every((r) => r.outcome === 'not_verified')
      ? 'not_verified'
      : missingH1.length > 0
        ? 'fail'
        : genericH1.length > 0
          ? 'needs_improvement'
          : 'pass';

  onPageChecks.push(
    makeCheck(
      'onpage_h1_presence',
      overallH1,
      missingH1.length > 0
        ? `${missingH1.length} page(s) missing an H1 heading.`
        : genericH1.length > 0
          ? `${genericH1.length} page(s) use a generic H1 heading.`
          : 'Checked readable pages contain a non-empty H1 heading.',
      h1PageResults
    )
  );

  if (missingH1.length > 0) {
    addFinding({
      checkId: 'onpage_h1_presence',
      category: 'on_page',
      title: 'Missing main H1 heading',
      sourceUrl: missingH1[0].url,
      affectedUrls: missingH1.map((r) => r.url),
      observedEvidence: `No <h1> tag found in static HTML on ${missingH1.length} page(s).`,
      status: 'open',
      severity: 'medium',
      origin: 'measured',
      explanation: 'A clear H1 heading helps visitors and screen readers immediately understand the primary subject of the page.',
      fix: 'Add one clear <h1> heading near the top of the main content area describing the specific page offer or topic.',
      owner: 'Writer',
      effort: 'Low',
      verifyStep: 'Re-run the audit and inspect the H1 extracted from the live HTML.',
      expectedBenefit: 'Strengthens scannability, accessibility, and topical clarity.',
    });
  } else if (genericH1.length > 0) {
    addFinding({
      checkId: 'onpage_h1_presence',
      category: 'on_page',
      title: 'Generic H1 heading',
      sourceUrl: genericH1[0].url,
      affectedUrls: genericH1.map((r) => r.url),
      observedEvidence: genericH1.map((r) => r.evidence).join('; '),
      status: 'open',
      severity: 'medium',
      origin: 'measured',
      explanation: 'Generic greetings such as "Welcome" or "Home" miss the opportunity to explain what visitors will get on this page.',
      fix: 'Replace the H1 with a concise phrase naming the core service, product, or article subject.',
      owner: 'Writer',
      effort: 'Low',
      verifyStep: 'Publish the heading and confirm it appears in a fresh audit.',
      expectedBenefit: 'Improves immediate comprehension for first-time visitors.',
    });
  }

  // Multiple H1s: context for review only, never automatic penalty
  const multiH1Pages = usablePages.filter((p) => (p.h1s?.length || 0) > 1);
  if (multiH1Pages.length > 0) {
    addFinding({
      category: 'on_page',
      title: 'Multiple H1 headings detected (context for review)',
      sourceUrl: multiH1Pages[0].finalUrl,
      affectedUrls: multiH1Pages.map((p) => p.finalUrl),
      observedEvidence: multiH1Pages
        .map((p) => `${p.finalUrl}: ${p.h1s?.length} H1s (${p.h1s?.slice(0, 3).map((h) => `"${h}"`).join(', ')})`)
        .slice(0, 3)
        .join(' | '),
      status: 'manual_review',
      severity: 'info',
      origin: 'manual_review',
      explanation:
        'Modern HTML allows multiple H1 elements in valid layouts, so this is not an automatic penalty. However, using one primary H1 often makes page hierarchy clearer.',
      fix: 'Review whether secondary H1 tags are styled headings or logos that would be better marked as H2 or plain text.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Inspect the heading outline after any template adjustment.',
      expectedBenefit: 'Cleaner document outline for assistive technologies.',
    });
  }

  // 4. Duplicate titles across sampled pages ONLY
  if (checkedPages.length >= 2) {
    const titleGroups = new Map<string, CrawledPage[]>();
    for (const p of checkedPages) {
      const key = (p.title || '').trim().toLowerCase();
      if (!key) continue;
      if (!titleGroups.has(key)) titleGroups.set(key, []);
      titleGroups.get(key)!.push(p);
    }
    const dupTitleGroups = Array.from(titleGroups.entries()).filter(([, pages]) => pages.length > 1);
    const dupOutcome: CheckOutcome =
      dupTitleGroups.length === 0 ? 'pass' : dupTitleGroups.length === 1 && dupTitleGroups[0][1].length === 2 ? 'needs_improvement' : 'fail';

    onPageChecks.push(
      makeCheck(
        'onpage_duplicate_titles',
        dupOutcome,
        dupTitleGroups.length === 0
          ? `All ${checkedPages.length} sampled pages have unique titles.`
          : `${dupTitleGroups.length} duplicate title group(s) found across the ${checkedPages.length} sampled pages.`
      )
    );

    if (dupTitleGroups.length > 0) {
      const allDupUrls = Array.from(new Set(dupTitleGroups.flatMap(([, ps]) => ps.map((p) => p.finalUrl))));
      addFinding({
        checkId: 'onpage_duplicate_titles',
        category: 'on_page',
        title: 'Duplicate page titles across sampled pages',
        sourceUrl: allDupUrls[0],
        affectedUrls: allDupUrls,
        observedEvidence: dupTitleGroups
          .map(([t, ps]) => `"${ps[0].title || t}" shared by ${ps.length} pages`)
          .join('; '),
        status: 'open',
        severity: 'medium',
        origin: 'measured',
        explanation:
          'Checked only across successfully sampled pages: sharing identical titles makes it harder for visitors and search systems to tell different pages apart.',
        fix: 'Write a distinct title reflecting the specific content or purpose of each page.',
        owner: 'Marketer',
        effort: 'Low',
        verifyStep: 'Run a fresh Website sample audit and confirm titles are unique.',
        expectedBenefit: 'Better page differentiation in search results and open browser tabs.',
      });
    }
  } else {
    onPageChecks.push(
      makeCheck(
        'onpage_duplicate_titles',
        'not_applicable',
        'Only one page was sampled; duplicate-title checking requires at least two sampled pages.'
      )
    );
  }

  // 5. Duplicate meta descriptions across sampled pages ONLY
  const pagesWithMeta = checkedPages.filter((p) => (p.metaDescription || '').trim().length > 0);
  if (pagesWithMeta.length >= 2) {
    const metaGroups = new Map<string, CrawledPage[]>();
    for (const p of pagesWithMeta) {
      const key = (p.metaDescription || '').trim().toLowerCase();
      if (!metaGroups.has(key)) metaGroups.set(key, []);
      metaGroups.get(key)!.push(p);
    }
    const dupMetaGroups = Array.from(metaGroups.entries()).filter(([, ps]) => ps.length > 1);
    const dupMetaOutcome: CheckOutcome =
      dupMetaGroups.length === 0 ? 'pass' : dupMetaGroups.length === 1 && dupMetaGroups[0][1].length === 2 ? 'needs_improvement' : 'fail';

    onPageChecks.push(
      makeCheck(
        'onpage_duplicate_metas',
        dupMetaOutcome,
        dupMetaGroups.length === 0
          ? `All ${pagesWithMeta.length} sampled pages with meta descriptions use unique text.`
          : `${dupMetaGroups.length} duplicate meta description group(s) found in sampled pages.`
      )
    );

    if (dupMetaGroups.length > 0) {
      const dupUrls = Array.from(new Set(dupMetaGroups.flatMap(([, ps]) => ps.map((p) => p.finalUrl))));
      addFinding({
        checkId: 'onpage_duplicate_metas',
        category: 'on_page',
        title: 'Duplicate meta descriptions across sampled pages',
        sourceUrl: dupUrls[0],
        affectedUrls: dupUrls,
        observedEvidence: dupMetaGroups
          .map(([, ps]) => `"${(ps[0].metaDescription || '').slice(0, 80)}..." shared by ${ps.length} pages`)
          .join('; '),
        status: 'open',
        severity: 'low',
        origin: 'measured',
        explanation: 'Reusing identical meta descriptions across pages prevents each listing from summarising its own value.',
        fix: 'Customise the meta description on each affected page to match its unique content.',
        owner: 'Marketer',
        effort: 'Low',
        verifyStep: 'Re-run the Website sample audit to confirm descriptions are distinct.',
        expectedBenefit: 'More accurate, click-worthy previews for individual pages.',
      });
    }
  } else {
    onPageChecks.push(
      makeCheck(
        'onpage_duplicate_metas',
        'not_applicable',
        'Fewer than two sampled pages had meta descriptions.'
      )
    );
  }

  // 6. Image alt attributes (separate missing alt from intentionally empty alt="")
  const altPageResults = checkedPages.map((p) => {
    const imgs = p.images || [];
    if (imgs.length === 0) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_applicable' as CheckOutcome, evidence: 'No <img> elements found.' };
    }
    const missingCount = imgs.filter((i) => i.isMissingAlt).length;
    const emptyAltCount = imgs.filter((i) => i.isIntentionallyEmptyAlt).length;
    if (missingCount === 0) {
      return {
        pageId: p.pageId,
        url: p.finalUrl,
        outcome: 'pass' as CheckOutcome,
        evidence: `${imgs.length} image(s) checked: 0 missing alt attribute (${emptyAltCount} intentionally empty decorative alt="").`,
      };
    }
    const ratio = missingCount / imgs.length;
    return {
      pageId: p.pageId,
      url: p.finalUrl,
      outcome: (ratio >= 0.3 ? 'fail' : 'needs_improvement') as CheckOutcome,
      evidence: `${missingCount} of ${imgs.length} image(s) missing the alt attribute (${emptyAltCount} use intentionally empty alt="").`,
    };
  });
  const missingAltPages = altPageResults.filter((r) => r.outcome === 'fail' || r.outcome === 'needs_improvement');
  const altOutcome: CheckOutcome =
    altPageResults.length === 0 || altPageResults.every((r) => r.outcome === 'not_applicable')
      ? 'not_applicable'
      : altPageResults.some((r) => r.outcome === 'fail')
        ? 'fail'
        : altPageResults.some((r) => r.outcome === 'needs_improvement')
          ? 'needs_improvement'
          : 'pass';

  onPageChecks.push(
    makeCheck(
      'onpage_image_alt',
      altOutcome,
      missingAltPages.length > 0
        ? `${missingAltPages.length} page(s) have images missing the alt attribute.`
        : altOutcome === 'not_applicable'
          ? 'No <img> elements found on checked pages.'
          : 'All <img> elements declare an alt attribute.',
      altPageResults
    )
  );

  if (missingAltPages.length > 0) {
    addFinding({
      checkId: 'onpage_image_alt',
      category: 'on_page',
      title: 'Images missing alt attribute',
      sourceUrl: missingAltPages[0].url,
      affectedUrls: missingAltPages.map((r) => r.url),
      observedEvidence: missingAltPages.map((r) => `${r.url}: ${r.evidence}`).slice(0, 3).join(' | '),
      status: 'open',
      severity: 'medium',
      origin: 'measured',
      explanation:
        'Missing alt attributes hurt screen-reader accessibility and prevent search systems from reading image context. Intentionally empty alt="" attributes on decorative images were kept separate and not flagged.',
      fix: 'Inspect each image visually and add concise descriptive alt text for informative images, or empty alt="" if purely decorative. Do not guess descriptions from filenames.',
      owner: 'Writer',
      effort: 'Low',
      verifyStep: 'Re-run the audit and verify 0 images are missing the alt attribute.',
      expectedBenefit: 'Improves accessibility compliance and image context.',
    });
  }

  // 7. Descriptive link text
  const linkTextResults = checkedPages.map((p) => {
    const links = p.internalLinks || [];
    if (links.length === 0) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_applicable' as CheckOutcome, evidence: 'No internal links detected.' };
    }
    const genericLinks = links.filter((l) => l.isGenericAnchor);
    if (genericLinks.length === 0) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `${links.length} internal link(s) reviewed; no generic anchor phrases found.` };
    }
    return {
      pageId: p.pageId,
      url: p.finalUrl,
      outcome: (genericLinks.length >= 3 ? 'fail' : 'needs_improvement') as CheckOutcome,
      evidence: `${genericLinks.length} generic anchor(s): ${Array.from(new Set(genericLinks.map((g) => `"${g.anchorText}"`))).slice(0, 4).join(', ')}`,
    };
  });
  const genericLinkPages = linkTextResults.filter((r) => r.outcome === 'fail' || r.outcome === 'needs_improvement');
  const linkTextOutcome: CheckOutcome =
    linkTextResults.length === 0 || linkTextResults.every((r) => r.outcome === 'not_applicable')
      ? 'not_applicable'
      : linkTextResults.some((r) => r.outcome === 'fail')
        ? 'fail'
        : linkTextResults.some((r) => r.outcome === 'needs_improvement')
          ? 'needs_improvement'
          : 'pass';

  onPageChecks.push(
    makeCheck(
      'onpage_link_text',
      linkTextOutcome,
      genericLinkPages.length > 0
        ? `${genericLinkPages.length} page(s) contain vague internal link text.`
        : linkTextOutcome === 'not_applicable'
          ? 'No internal links found.'
          : 'Internal links use descriptive anchor text.',
      linkTextResults
    )
  );

  if (genericLinkPages.length > 0) {
    addFinding({
      checkId: 'onpage_link_text',
      category: 'on_page',
      title: 'Non-descriptive internal link text',
      sourceUrl: genericLinkPages[0].url,
      affectedUrls: genericLinkPages.map((r) => r.url),
      observedEvidence: genericLinkPages.map((r) => r.evidence).slice(0, 3).join(' | '),
      status: 'open',
      severity: 'low',
      origin: 'measured',
      explanation: 'Phrases like "click here" or "read more" do not tell visitors or screen-reader users where the link goes.',
      fix: 'Replace vague anchor text with specific descriptions of the destination page (for example, "See pricing plans" instead of "Learn more").',
      owner: 'Writer',
      effort: 'Low',
      verifyStep: 'Re-run the audit to confirm generic anchor labels are resolved.',
      expectedBenefit: 'Improves navigation clarity and internal link context.',
    });
  }

  // Word count info notice only (never an automatic penalty)
  const thinContextPages = usablePages.filter((p) => (p.wordCount || 0) < 150);
  if (thinContextPages.length > 0) {
    addFinding({
      category: 'on_page',
      title: 'Low main-text word count (review in context)',
      sourceUrl: thinContextPages[0].finalUrl,
      affectedUrls: thinContextPages.map((p) => p.finalUrl),
      observedEvidence: thinContextPages.map((p) => `${p.finalUrl}: ${p.wordCount} words`).slice(0, 4).join(' | '),
      status: 'manual_review',
      severity: 'info',
      origin: 'manual_review',
      explanation:
        'Short pages (under ~150 main-content words) can be completely fine for contact or booking forms. Word count is shared as context for review, not an automatic penalty.',
      fix: 'Check whether visitors have enough information to act confidently on this page.',
      owner: 'Writer',
      effort: 'Medium',
      verifyStep: 'Confirm the page answers key visitor questions without filler.',
      expectedBenefit: 'Helps ensure important pages are thorough enough to convert.',
    });
  }

  // --- TECHNICAL SEO DETERMINISTIC CHECKS ---

  // 1. HTTPS
  const isHttps = crawl.finalLandingUrl.toLowerCase().startsWith('https://');
  technicalChecks.push(
    makeCheck(
      'tech_https',
      isHttps ? 'pass' : 'fail',
      isHttps
        ? `Final landing URL served over HTTPS (${crawl.finalLandingUrl}).`
        : `Final landing URL served over unencrypted HTTP (${crawl.finalLandingUrl}).`
    )
  );
  technicalChecklist.push({
    id: 'cl-https',
    label: 'HTTPS encryption',
    status: isHttps ? 'pass' : 'fail',
    directiveOrValue: isHttps ? 'HTTPS active' : 'HTTP only (unencrypted)',
    explanation: isHttps
      ? 'The landing page loaded over HTTPS.'
      : 'Unencrypted HTTP exposes visitors to interception and triggers browser warnings.',
    affectedCount: isHttps ? 0 : 1,
  });
  if (!isHttps) {
    addFinding({
      checkId: 'tech_https',
      category: 'technical',
      title: 'Site is not redirecting to HTTPS',
      sourceUrl: crawl.finalLandingUrl,
      affectedUrls: [crawl.finalLandingUrl],
      observedEvidence: `Landing URL protocol is HTTP: ${crawl.finalLandingUrl}`,
      status: 'open',
      severity: 'critical',
      origin: 'measured',
      directive: 'http://',
      explanation: 'Serving a public site over HTTP triggers "Not secure" browser warnings and hurts visitor trust.',
      fix: 'Install a valid TLS certificate and add a permanent 301 redirect from HTTP to HTTPS.',
      owner: 'Developer',
      effort: 'Medium',
      verifyStep: 'Run a fresh audit and confirm the final landing URL starts with https://.',
      expectedBenefit: 'Protects visitor security and restores browser trust indicators.',
    });
  }

  // 2. HTTP status codes
  const landing = crawl.pages[0];
  const nonOkPages = crawl.pages.filter((p) => p.status === 'failed' || p.status === 'timed_out');
  const statusResults = crawl.pages
    .filter((p) => p.status !== 'skipped')
    .map((p) => {
      if (p.status === 'checked' && p.statusCode === 200) {
        return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: 'HTTP 200 OK' };
      }
      if (p.status === 'blocked' || p.status === 'timed_out' || p.status === 'unsupported') {
        return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_verified' as CheckOutcome, evidence: p.reason || p.status };
      }
      if (p.statusCode && p.statusCode >= 400) {
        return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: `HTTP ${p.statusCode}` };
      }
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: p.reason || `HTTP ${p.statusCode || 'unknown'}` };
    });

  const statusOutcome: CheckOutcome =
    statusResults.length === 0 || statusResults.every((r) => r.outcome === 'not_verified')
      ? 'not_verified'
      : statusResults.some((r) => r.outcome === 'fail')
        ? 'fail'
        : statusResults.some((r) => r.outcome === 'needs_improvement')
          ? 'needs_improvement'
          : 'pass';

  technicalChecks.push(
    makeCheck(
      'tech_status',
      statusOutcome,
      nonOkPages.length === 0
        ? 'All reachable audited pages returned HTTP 200.'
        : `${nonOkPages.length} requested page(s) returned errors or timed out.`,
      statusResults
    )
  );

  technicalChecklist.push({
    id: 'cl-status',
    label: 'HTTP status codes',
    status: statusOutcome === 'pass' ? 'pass' : statusOutcome === 'fail' ? 'fail' : statusOutcome === 'not_verified' ? 'inaccessible' : 'warning',
    directiveOrValue: landing?.statusCode ? `Landing: HTTP ${landing.statusCode}` : landing?.status || 'Unknown',
    explanation: nonOkPages.length === 0
      ? 'All checked pages responded with HTTP 200.'
      : `${nonOkPages.length} page(s) failed or timed out during sampling.`,
    affectedCount: nonOkPages.length,
  });

  if (landing && (landing.status === 'failed' || (landing.statusCode && landing.statusCode >= 400))) {
    addFinding({
      checkId: 'tech_status',
      category: 'technical',
      title: `Submitted landing page returned HTTP ${landing.statusCode || 'error'}`,
      sourceUrl: landing.requestedUrl,
      affectedUrls: [landing.requestedUrl],
      observedEvidence: landing.reason || `HTTP ${landing.statusCode}`,
      status: 'open',
      severity: 'critical',
      origin: 'measured',
      directive: landing.statusCode ? `HTTP ${landing.statusCode}` : undefined,
      explanation: 'Visitors and search crawlers cannot read a page that returns an error status.',
      fix: 'Check server routing, hosting health, or firewall rules so the public URL returns HTTP 200 OK.',
      owner: 'Developer',
      effort: 'Medium',
      verifyStep: 'Confirm the URL loads HTTP 200 in a browser and re-run the audit.',
      expectedBenefit: 'Restores public access to your primary landing page.',
    });
  }

  // 3. Redirect chain
  const hops = landing?.redirectChain.length || 0;
  const redirectOutcome: CheckOutcome = hops <= 1 ? 'pass' : hops === 2 ? 'needs_improvement' : 'fail';
  technicalChecks.push(
    makeCheck(
      'tech_redirects',
      redirectOutcome,
      hops === 0
        ? 'No redirect required for the landing URL.'
        : `Landing URL followed ${hops} redirect hop(s): ${landing?.redirectChain.map((h) => `${h.statusCode}`).join(' -> ')}`
    )
  );
  technicalChecklist.push({
    id: 'cl-redirects',
    label: 'Redirects',
    status: hops <= 1 ? 'pass' : hops === 2 ? 'warning' : 'fail',
    directiveOrValue: hops === 0 ? '0 hops (direct)' : `${hops} hop(s) -> ${crawl.finalLandingUrl}`,
    explanation:
      hops <= 1
        ? 'Clean direct load or single standard redirect.'
        : 'Multiple chained redirects add latency and can weaken link signals.',
    affectedCount: hops > 1 ? 1 : 0,
  });
  if (hops >= 2) {
    addFinding({
      checkId: 'tech_redirects',
      category: 'technical',
      title: 'Multi-hop redirect chain on landing URL',
      sourceUrl: crawl.normalizedStartUrl,
      affectedUrls: [crawl.normalizedStartUrl],
      observedEvidence: landing!.redirectChain.map((h) => `${h.statusCode} ${h.url} -> ${h.location}`).join(' | '),
      status: 'open',
      severity: hops >= 3 ? 'high' : 'low',
      origin: 'measured',
      explanation: 'Chained redirects slow down initial page delivery.',
      fix: 'Point the initial redirect directly to the final destination URL in a single 301 hop.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Re-run the audit and confirm 0 or 1 redirect hop.',
      expectedBenefit: 'Faster initial response and cleaner URL canonicalisation.',
    });
  }

  // 4. robots.txt
  const robotsOutcome: CheckOutcome = !crawl.robotsTxt.landingAllowed
    ? 'fail'
    : crawl.robotsTxt.status === 'allowed'
      ? 'pass'
      : crawl.robotsTxt.status === 'missing'
        ? 'needs_improvement'
        : 'not_verified';

  technicalChecks.push(
    makeCheck('tech_robots_txt', robotsOutcome, crawl.robotsTxt.note)
  );
  technicalChecklist.push({
    id: 'cl-robots',
    label: 'robots.txt',
    status:
      !crawl.robotsTxt.landingAllowed
        ? 'fail'
        : crawl.robotsTxt.status === 'allowed'
          ? 'pass'
          : crawl.robotsTxt.status === 'missing'
            ? 'missing'
            : 'inaccessible',
    directiveOrValue:
      crawl.robotsTxt.statusCode
        ? `HTTP ${crawl.robotsTxt.statusCode} (${crawl.robotsTxt.status})`
        : crawl.robotsTxt.status,
    explanation: `${crawl.robotsTxt.note} Note: a crawl restriction in robots.txt prevents crawling, which is different from a noindex directive (which asks search engines not to show a crawled page).`,
    affectedCount: crawl.robotsTxt.landingAllowed ? 0 : 1,
    requiresIntentConfirmation: !crawl.robotsTxt.landingAllowed,
    intentNote: !crawl.robotsTxt.landingAllowed
      ? 'Confirm whether this page is meant to stay blocked from crawlers before updating robots.txt.'
      : undefined,
  });
  if (!crawl.robotsTxt.landingAllowed) {
    addFinding({
      checkId: 'tech_robots_txt',
      category: 'technical',
      title: 'robots.txt blocks access to the landing page',
      sourceUrl: crawl.robotsTxt.url,
      affectedUrls: [crawl.normalizedStartUrl],
      observedEvidence: crawl.robotsTxt.note,
      status: 'open',
      severity: 'critical',
      origin: 'measured',
      directive: 'Disallow rule in robots.txt',
      explanation:
        'A crawl restriction in robots.txt stops compliant crawlers from fetching the page. Unlike a noindex directive, robots.txt does not always prevent a URL from appearing without a snippet if linked externally.',
      fix: 'If this page is intended for public discovery, adjust the Disallow rule in robots.txt to permit access.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Check robots.txt and re-run the audit to confirm crawling is allowed.',
      expectedBenefit: 'Allows search engines and audit tools to read the intended public page.',
      confirmIntentNote: 'Confirm this URL should be publicly crawlable before changing robots.txt.',
    });
  }

  // 5. XML Sitemap
  const smOutcome: CheckOutcome =
    crawl.sitemap.status === 'found'
      ? 'pass'
      : crawl.sitemap.status === 'missing'
        ? 'fail'
        : crawl.sitemap.status === 'invalid'
          ? 'needs_improvement'
          : 'not_verified';
  technicalChecks.push(makeCheck('tech_sitemap', smOutcome, crawl.sitemap.note));
  technicalChecklist.push({
    id: 'cl-sitemap',
    label: 'XML sitemap discovery',
    status:
      crawl.sitemap.status === 'found'
        ? 'pass'
        : crawl.sitemap.status === 'missing'
          ? 'missing'
          : crawl.sitemap.status === 'invalid'
            ? 'invalid'
            : crawl.sitemap.status === 'inaccessible'
              ? 'inaccessible'
              : 'untested',
    directiveOrValue: crawl.sitemap.url || crawl.sitemap.status,
    explanation: crawl.sitemap.note,
    affectedCount: crawl.sitemap.status === 'found' ? 0 : 1,
  });
  if (crawl.sitemap.status === 'missing' || crawl.sitemap.status === 'invalid') {
    addFinding({
      checkId: 'tech_sitemap',
      category: 'technical',
      title: crawl.sitemap.status === 'missing' ? 'No XML sitemap discovered' : 'Invalid XML sitemap response',
      sourceUrl: crawl.sitemap.url || `${crawl.landingOrigin}/sitemap.xml`,
      affectedUrls: [crawl.sitemap.url || `${crawl.landingOrigin}/sitemap.xml`],
      observedEvidence: crawl.sitemap.note,
      status: 'open',
      severity: 'low',
      origin: 'measured',
      explanation: 'An XML sitemap helps search engines discover important canonical URLs, especially on larger or newer websites.',
      fix: 'Publish a valid XML sitemap listing public indexable URLs and reference its location in robots.txt.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Fetch /sitemap.xml and verify valid <urlset> or <sitemapindex> XML.',
      expectedBenefit: 'Improves discovery efficiency for newly published or updated pages.',
    });
  }

  // 6. Canonical URLs
  const canonicalResults = checkedPages.map((p) => {
    if (!p.htmlUsable && !p.canonical) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'not_verified' as CheckOutcome, evidence: 'HTML could not be assessed.' };
    }
    if ((p.canonicalCount || 0) > 1) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: `${p.canonicalCount} canonical link tags found.` };
    }
    if (!p.canonical) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: 'No canonical link tag declared.' };
    }
    try {
      const cUrl = new URL(p.canonical);
      if (cUrl.protocol !== 'http:' && cUrl.protocol !== 'https:') {
        return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: `Invalid canonical scheme: ${p.canonical}` };
      }
      const normCanon = `${cUrl.origin}${cUrl.pathname.replace(/\/$/, '')}${cUrl.search}`.toLowerCase();
      const pObj = new URL(p.finalUrl);
      const normPage = `${pObj.origin}${pObj.pathname.replace(/\/$/, '')}${pObj.search}`.toLowerCase();
      if (normCanon === normPage) {
        return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `Self-referencing canonical: ${p.canonical}` };
      }
      return {
        pageId: p.pageId,
        url: p.finalUrl,
        outcome: 'needs_improvement' as CheckOutcome,
        evidence: `Canonical points elsewhere: ${p.canonical}`,
      };
    } catch {
      return {
        pageId: p.pageId,
        url: p.finalUrl,
        outcome: 'needs_improvement' as CheckOutcome,
        evidence: `Relative or malformed canonical href: "${p.canonical}"`,
      };
    }
  });
  const badCanon = canonicalResults.filter((r) => r.outcome === 'fail');
  const warnCanon = canonicalResults.filter((r) => r.outcome === 'needs_improvement');
  const canonOutcome: CheckOutcome =
    canonicalResults.length === 0 || canonicalResults.every((r) => r.outcome === 'not_verified')
      ? 'not_verified'
      : badCanon.length > 0
        ? 'fail'
        : warnCanon.length > 0
          ? 'needs_improvement'
          : 'pass';

  technicalChecks.push(
    makeCheck(
      'tech_canonical',
      canonOutcome,
      badCanon.length > 0
        ? `${badCanon.length} page(s) have conflicting or invalid canonical tags.`
        : warnCanon.length > 0
          ? `${warnCanon.length} page(s) have missing, relative, or cross-URL canonical tags.`
          : 'Checked pages declare valid self-referencing canonical URLs.',
      canonicalResults
    )
  );
  technicalChecklist.push({
    id: 'cl-canonical',
    label: 'Canonical URLs',
    status: canonOutcome === 'pass' ? 'pass' : canonOutcome === 'fail' ? 'invalid' : canonOutcome === 'needs_improvement' ? 'warning' : 'untested',
    directiveOrValue: landing?.canonical || 'Not declared on landing page',
    explanation: 'Confirm intent before changing a canonical target — pointing to another URL may be deliberate for syndicated or filtered pages.',
    affectedCount: badCanon.length + warnCanon.length,
    requiresIntentConfirmation: badCanon.length + warnCanon.length > 0,
    intentNote: 'Ask the site owner to confirm whether cross-URL canonicals are intentional before updating.',
  });
  if (badCanon.length > 0 || warnCanon.length > 0) {
    const affected = [...badCanon, ...warnCanon];
    addFinding({
      checkId: 'tech_canonical',
      category: 'technical',
      title: badCanon.length > 0 ? 'Conflicting or invalid canonical tags' : 'Review canonical URL declarations',
      sourceUrl: affected[0].url,
      affectedUrls: affected.map((r) => r.url),
      observedEvidence: affected.map((r) => r.evidence).slice(0, 3).join(' | '),
      status: 'manual_review',
      severity: badCanon.length > 0 ? 'high' : 'low',
      origin: 'measured',
      directive: affected[0].evidence,
      explanation: 'Clear absolute canonical tags help search engines consolidate duplicate URL variants. Never change a canonical target without confirming it is unintentional.',
      fix: 'Use a single absolute HTTPS canonical URL on each page pointing to the preferred version.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Re-run the audit to confirm a single valid canonical href is present.',
      expectedBenefit: 'Prevents accidental duplicate-URL confusion.',
      confirmIntentNote: 'Confirm intended canonical target before modifying existing tags.',
    });
  }

  // 7. Index directives (meta robots + X-Robots-Tag)
  const indexResults = checkedPages.map((p) => {
    const metaDirs = parseDirectives(p.metaRobots);
    const headerDirs = parseDirectives(p.xRobotsTag);
    const combined = new Set([...metaDirs, ...headerDirs]);
    const hasNoindex = combined.has('noindex') || combined.has('none');
    const hasNofollow = combined.has('nofollow');
    if (hasNoindex) {
      const src = metaDirs.has('noindex') || metaDirs.has('none')
        ? `meta robots="${p.metaRobots}"`
        : `X-Robots-Tag: ${p.xRobotsTag}`;
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: `noindex directive detected (${src})` };
    }
    if (hasNofollow) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: `nofollow directive present (${p.metaRobots || p.xRobotsTag})` };
    }
    return {
      pageId: p.pageId,
      url: p.finalUrl,
      outcome: 'pass' as CheckOutcome,
      evidence: p.metaRobots || p.xRobotsTag ? `Directives: ${[p.metaRobots, p.xRobotsTag].filter(Boolean).join(' · ')}` : 'No noindex directive in HTML or headers.',
    };
  });
  const noindexPages = indexResults.filter((r) => r.outcome === 'fail');
  const indexOutcome: CheckOutcome =
    indexResults.length === 0
      ? 'not_verified'
      : noindexPages.length > 0
        ? 'fail'
        : indexResults.some((r) => r.outcome === 'needs_improvement')
          ? 'needs_improvement'
          : 'pass';

  technicalChecks.push(
    makeCheck(
      'tech_index_directives',
      indexOutcome,
      noindexPages.length > 0
        ? `${noindexPages.length} page(s) carry a noindex directive.`
        : 'No noindex directive found. (Note: HTML alone cannot confirm whether a page is actually indexed in Google.)',
      indexResults
    )
  );
  technicalChecklist.push({
    id: 'cl-index',
    label: 'Indexability directives (meta robots & X-Robots-Tag)',
    status: indexOutcome === 'pass' ? 'pass' : indexOutcome === 'fail' ? 'fail' : indexOutcome === 'needs_improvement' ? 'warning' : 'untested',
    directiveOrValue:
      noindexPages.length > 0
        ? noindexPages[0].evidence
        : landing?.metaRobots || landing?.xRobotsTag || 'Default (index allowed; indexing not verifiable from HTML alone)',
    explanation: 'A noindex directive asks search engines not to include a crawled page in results — distinct from a robots.txt crawl block. HTML alone never proves a page is indexed.',
    affectedCount: noindexPages.length,
    requiresIntentConfirmation: noindexPages.length > 0,
    intentNote: 'Confirm whether these pages are meant to stay hidden from search results before removing noindex.',
  });
  if (noindexPages.length > 0) {
    addFinding({
      checkId: 'tech_index_directives',
      category: 'technical',
      title: 'noindex directive found on audited page',
      sourceUrl: noindexPages[0].url,
      affectedUrls: noindexPages.map((r) => r.url),
      observedEvidence: noindexPages.map((r) => `${r.url}: ${r.evidence}`).slice(0, 3).join(' | '),
      status: 'manual_review',
      severity: 'critical',
      origin: 'measured',
      directive: noindexPages[0].evidence,
      explanation:
        'A noindex tag or X-Robots-Tag header prevents search engines from showing the page in results. This is different from robots.txt, which blocks crawling instead of indexing.',
      fix: 'If the page is intended to attract organic search traffic, remove the noindex directive. Keep it if the page is private, staging, or thank-you content.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Check both <meta name="robots"> and HTTP X-Robots-Tag response headers in a fresh audit.',
      expectedBenefit: 'Allows intended public pages to be eligible for search indexing.',
      confirmIntentNote: 'Confirm intent with the site owner before removing any noindex directive.',
    });
  }

  // 8. Mobile viewport
  const vpResults = checkedPages.map((p) => {
    const vp = (p.viewport || '').toLowerCase();
    if (!vp) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: 'Missing <meta name="viewport"> tag.' };
    }
    if (vp.includes('width=device-width')) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `viewport="${p.viewport}"` };
    }
    return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: `viewport="${p.viewport}" (missing width=device-width)` };
  });
  const missingVp = vpResults.filter((r) => r.outcome === 'fail');
  const vpOutcome: CheckOutcome =
    vpResults.length === 0
      ? 'not_verified'
      : missingVp.length > 0
        ? 'fail'
        : vpResults.some((r) => r.outcome === 'needs_improvement')
          ? 'needs_improvement'
          : 'pass';

  technicalChecks.push(
    makeCheck(
      'tech_viewport',
      vpOutcome,
      missingVp.length > 0 ? `${missingVp.length} page(s) missing mobile viewport tag.` : 'Mobile viewport meta tag is properly configured.',
      vpResults
    )
  );
  technicalChecklist.push({
    id: 'cl-viewport',
    label: 'Mobile viewport',
    status: vpOutcome === 'pass' ? 'pass' : vpOutcome === 'fail' ? 'missing' : vpOutcome === 'needs_improvement' ? 'warning' : 'untested',
    directiveOrValue: landing?.viewport || 'Missing',
    explanation: 'The viewport tag ensures pages scale cleanly on phones and tablets.',
    affectedCount: missingVp.length,
  });
  if (missingVp.length > 0) {
    addFinding({
      checkId: 'tech_viewport',
      category: 'technical',
      title: 'Missing mobile viewport meta tag',
      sourceUrl: missingVp[0].url,
      affectedUrls: missingVp.map((r) => r.url),
      observedEvidence: 'No <meta name="viewport"> tag found in HTML.',
      status: 'open',
      severity: 'high',
      origin: 'measured',
      explanation: 'Without width=device-width, mobile browsers render desktop layouts zoomed out, hurting readability and mobile usability.',
      fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> inside <head>.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Inspect page source and test layout on a narrow mobile screen.',
      expectedBenefit: 'Improves mobile readability and touch usability.',
    });
  }

  // 9. Internal link failures (only requested links)
  const testedLinks = crawl.checkedLinks.filter((l) => l.status !== 'untested');
  const brokenLinks = testedLinks.filter((l) => l.status === 'broken');
  const inaccessibleLinks = testedLinks.filter((l) => l.status === 'inaccessible' || l.status === 'timed_out' || l.status === 'blocked');

  let linkOutcome: CheckOutcome;
  if (testedLinks.length === 0) {
    linkOutcome = 'not_applicable';
  } else if (brokenLinks.length > 0) {
    linkOutcome = 'fail';
  } else if (inaccessibleLinks.length > 0) {
    linkOutcome = 'needs_improvement';
  } else {
    linkOutcome = 'pass';
  }

  technicalChecks.push(
    makeCheck(
      'tech_internal_links',
      linkOutcome,
      testedLinks.length === 0
        ? 'No internal links were requested beyond the landing page within the scan budget.'
        : `${testedLinks.length} internal link(s) tested: ${brokenLinks.length} broken, ${inaccessibleLinks.length} blocked/inaccessible.`
    )
  );
  technicalChecklist.push({
    id: 'cl-links',
    label: 'Internal link integrity (tested subset)',
    status:
      testedLinks.length === 0
        ? 'untested'
        : brokenLinks.length > 0
          ? 'fail'
          : inaccessibleLinks.length > 0
            ? 'inaccessible'
            : 'pass',
    directiveOrValue:
      testedLinks.length === 0
        ? `${crawl.checkedLinks.length} untested (Quick audit / budget)`
        : `${testedLinks.length} tested · ${brokenLinks.length} broken · ${inaccessibleLinks.length} blocked/unverified`,
    explanation: 'Only internal links actually requested during this audit are reported. Untested links are never assumed valid.',
    affectedCount: brokenLinks.length,
  });
  if (brokenLinks.length > 0) {
    addFinding({
      checkId: 'tech_internal_links',
      category: 'technical',
      title: 'Broken internal link detected in sample',
      sourceUrl: brokenLinks[0].foundOnUrl,
      affectedUrls: brokenLinks.map((b) => b.url),
      observedEvidence: brokenLinks
        .map((b) => `${b.url} (${b.statusCode ? `HTTP ${b.statusCode}` : b.reason}) linked from ${b.foundOnUrl}`)
        .slice(0, 4)
        .join(' | '),
      status: 'open',
      severity: 'high',
      origin: 'measured',
      explanation: 'Broken internal links frustrate visitors and waste crawler requests inside the sampled pages.',
      fix: 'Update the href to point to the live destination URL, restore the missing page, or add a 301 redirect.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Re-run a Website sample audit and confirm the link returns HTTP 200.',
      expectedBenefit: 'Eliminates dead ends for visitors and improves internal navigation.',
    });
  }

  // 10. Image markup checklist item (shares status visually; scored ONLY once under On-page SEO!)
  const totalImgs = checkedPages.reduce((sum, p) => sum + (p.images?.length || 0), 0);
  const totalMissingAlt = checkedPages.reduce((sum, p) => sum + (p.images?.filter((i) => i.isMissingAlt).length || 0), 0);
  const totalEmptyAlt = checkedPages.reduce((sum, p) => sum + (p.images?.filter((i) => i.isIntentionallyEmptyAlt).length || 0), 0);
  technicalChecklist.push({
    id: 'cl-images',
    label: 'Image markup (alt attributes)',
    status: totalImgs === 0 ? 'untested' : totalMissingAlt === 0 ? 'pass' : 'warning',
    directiveOrValue:
      totalImgs === 0
        ? 'No <img> elements found'
        : `${totalImgs} images · ${totalMissingAlt} missing alt · ${totalEmptyAlt} intentionally empty alt=""`,
    explanation: 'Missing alt attributes are flagged separately from empty alt="" attributes. (Scored once under On-page SEO — not double-counted here.)',
    affectedCount: totalMissingAlt,
    categoryNote: 'Scored under On-page SEO',
  });

  // 11. JSON-LD syntax parsing
  const jsonLdResults = checkedPages.map((p) => {
    const blocks = p.jsonLd || [];
    if (blocks.length === 0) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'needs_improvement' as CheckOutcome, evidence: 'No JSON-LD structured data found.' };
    }
    const invalid = blocks.filter((b) => !b.validSyntax);
    if (invalid.length > 0) {
      return { pageId: p.pageId, url: p.finalUrl, outcome: 'fail' as CheckOutcome, evidence: `${invalid.length} JSON-LD block(s) failed JSON parsing: ${invalid[0].error}` };
    }
    const types = Array.from(new Set(blocks.flatMap((b) => b.types))).join(', ') || 'Generic';
    return { pageId: p.pageId, url: p.finalUrl, outcome: 'pass' as CheckOutcome, evidence: `${blocks.length} valid JSON-LD block(s): ${types}` };
  });
  const invalidJsonLd = jsonLdResults.filter((r) => r.outcome === 'fail');
  const jsonLdOutcome: CheckOutcome =
    jsonLdResults.length === 0
      ? 'not_verified'
      : invalidJsonLd.length > 0
        ? 'fail'
        : jsonLdResults.some((r) => r.outcome === 'pass')
          ? 'pass'
          : 'needs_improvement';

  technicalChecks.push(
    makeCheck(
      'tech_jsonld',
      jsonLdOutcome,
      invalidJsonLd.length > 0
        ? `${invalidJsonLd.length} page(s) have invalid JSON-LD syntax.`
        : jsonLdOutcome === 'pass'
          ? 'Valid JSON-LD syntax detected. Note: syntax validity does not guarantee eligibility for search rich results.'
          : 'No JSON-LD structured data found on sampled pages.',
      jsonLdResults
    )
  );
  technicalChecklist.push({
    id: 'cl-jsonld',
    label: 'JSON-LD structured data parsing',
    status: jsonLdOutcome === 'pass' ? 'pass' : jsonLdOutcome === 'fail' ? 'invalid' : jsonLdOutcome === 'needs_improvement' ? 'missing' : 'untested',
    directiveOrValue:
      invalidJsonLd.length > 0
        ? 'Invalid JSON syntax'
        : landing?.jsonLd && landing.jsonLd.length > 0
          ? landing.jsonLd.map((b) => b.summary || 'JSON-LD').join(', ')
          : 'None detected',
    explanation: 'This check verifies JSON parsing syntax only — valid JSON does not guarantee rich-result eligibility.',
    affectedCount: invalidJsonLd.length,
  });
  if (invalidJsonLd.length > 0) {
    addFinding({
      checkId: 'tech_jsonld',
      category: 'technical',
      title: 'Invalid JSON-LD structured data syntax',
      sourceUrl: invalidJsonLd[0].url,
      affectedUrls: invalidJsonLd.map((r) => r.url),
      observedEvidence: invalidJsonLd.map((r) => r.evidence).slice(0, 3).join(' | '),
      status: 'open',
      severity: 'medium',
      origin: 'measured',
      explanation: 'Malformed JSON-LD cannot be parsed reliably by search systems.',
      fix: 'Fix trailing commas, missing quotes, or unescaped characters so the script parses cleanly as valid JSON.',
      owner: 'Developer',
      effort: 'Low',
      verifyStep: 'Validate JSON-LD syntax and re-run the audit to confirm clean parsing.',
      expectedBenefit: 'Ensures search parsers can read your structured data accurately.',
    });
  }

  // Flag JS-dependent limitation clearly
  const jsPages = checkedPages.filter((p) => p.jsDependentSuspected);
  if (jsPages.length > 0) {
    addFinding({
      category: 'technical',
      title: 'Page appears dependent on JavaScript — static HTML checks limited',
      sourceUrl: jsPages[0].finalUrl,
      affectedUrls: jsPages.map((p) => p.finalUrl),
      observedEvidence: 'Detected empty app mount container and minimal static body text.',
      status: 'not_verified',
      severity: 'medium',
      origin: 'manual_review',
      explanation:
        'MarketRizz inspects fetched HTML without executing JavaScript. Affected heading, alt, and content checks were marked "Not verified" rather than guessed.',
      fix: 'Verify rendered content manually in a browser, or consider server-side rendering / pre-rendering for key landing pages.',
      owner: 'Developer',
      effort: 'High',
      verifyStep: 'Inspect the live DOM with curl or View Source to verify meaningful HTML is served directly.',
      expectedBenefit: 'Improves reliability for crawlers and faster initial content visibility.',
    });
  }

  return { onPageChecks, technicalChecks, findings, technicalChecklist };
}
