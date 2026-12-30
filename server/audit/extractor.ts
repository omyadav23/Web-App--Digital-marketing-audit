import * as cheerio from 'cheerio';
import type {
  EvidenceSnippet,
  ExtractedImage,
  ExtractedLink,
  JsonLdBlock,
  PageHeading,
} from '../../src/shared/types.ts';

const GENERIC_ANCHOR_PHRASES = new Set([
  'click here',
  'here',
  'read more',
  'learn more',
  'more',
  'more info',
  'see more',
  'view more',
  'find out more',
  'details',
  'link',
  'this link',
  'go',
  'continue',
  'submit',
]);

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'msclkid',
  'mc_eid',
  'mc_cid',
  'yclid',
  '_ga',
  '_gl',
  '_hsenc',
  '_hsmi',
  'ref',
  'ref_src',
]);

export function stripTrackingParams(urlObj: URL): URL {
  const clean = new URL(urlObj.toString());
  clean.hash = '';
  const toDelete: string[] = [];
  clean.searchParams.forEach((_v, key) => {
    const k = key.toLowerCase();
    if (k.startsWith('utm_') || TRACKING_PARAMS.has(k)) {
      toDelete.push(key);
    }
  });
  for (const key of toDelete) {
    clean.searchParams.delete(key);
  }
  return clean;
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export interface ExtractedPageData {
  htmlUsable: boolean;
  jsDependentSuspected: boolean;
  title: string;
  metaDescription: string;
  h1s: string[];
  headings: PageHeading[];
  canonical: string;
  canonicalCount: number;
  metaRobots: string;
  lang: string;
  viewport: string;
  mainText: string;
  wordCount: number;
  internalLinks: ExtractedLink[];
  externalLinkCount: number;
  images: ExtractedImage[];
  ctas: string[];
  authorOrOrg: string[];
  dates: string[];
  jsonLd: JsonLdBlock[];
  openGraphTitle: string;
  openGraphDescription: string;
  evidence: EvidenceSnippet[];
}

/**
 * Parses HTML purely on the server via Cheerio without executing scripts.
 * Extracts verifiable evidence snippets keyed by deterministic evidenceId.
 */
export function extractPageData(
  html: string,
  pageId: string,
  pageUrl: string,
  landingOrigin: string
): ExtractedPageData {
  const $ = cheerio.load(html);
  const evidence: EvidenceSnippet[] = [];

  const pushEvidence = (field: EvidenceSnippet['field'], text: string, suffix: string) => {
    const cleaned = cleanText(text).slice(0, 320);
    if (!cleaned) return;
    evidence.push({
      id: `ev-${pageId}-${suffix}`,
      pageId,
      url: pageUrl,
      field,
      text: cleaned,
    });
  };

  const title = cleanText($('head title').first().text() || $('title').first().text());
  if (title) pushEvidence('title', title, 'title');

  const metaDescription = cleanText(
    $('meta[name="description" i]').first().attr('content') || ''
  );
  if (metaDescription) pushEvidence('meta_description', metaDescription, 'meta');

  const canonicalTags = $('link[rel="canonical" i]');
  const canonicalCount = canonicalTags.length;
  const canonical = cleanText(canonicalTags.first().attr('href') || '');
  if (canonical) pushEvidence('canonical', canonical, 'canonical');

  const metaRobots = cleanText(
    $('meta[name="robots" i]').first().attr('content') ||
      $('meta[name="googlebot" i]').first().attr('content') ||
      ''
  );
  if (metaRobots) pushEvidence('robots', metaRobots, 'robots');

  const lang = cleanText($('html').attr('lang') || '');
  const viewport = cleanText($('meta[name="viewport" i]').first().attr('content') || '');
  const openGraphTitle = cleanText($('meta[property="og:title" i]').first().attr('content') || '');
  const openGraphDescription = cleanText(
    $('meta[property="og:description" i]').first().attr('content') || ''
  );

  // Extract JSON-LD before stripping scripts
  const jsonLd: JsonLdBlock[] = [];
  $('script[type="application/ld+json" i]').each((idx, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed['@graph'])
          ? parsed['@graph']
          : [parsed];
      const types: string[] = [];
      for (const n of nodes) {
        if (n && typeof n === 'object') {
          const t = (n as Record<string, unknown>)['@type'];
          if (typeof t === 'string') types.push(t);
          else if (Array.isArray(t)) {
            t.forEach((x) => {
              if (typeof x === 'string') types.push(x);
            });
          }
        }
      }
      const uniqueTypes = Array.from(new Set(types));
      jsonLd.push({
        rawIndex: idx,
        validSyntax: true,
        types: uniqueTypes,
        summary: uniqueTypes.length > 0 ? uniqueTypes.join(', ') : 'Valid JSON-LD object',
      });
      if (uniqueTypes.length > 0) {
        pushEvidence('json_ld', `JSON-LD types: ${uniqueTypes.join(', ')}`, `jsonld-${idx + 1}`);
      }
    } catch (err) {
      jsonLd.push({
        rawIndex: idx,
        validSyntax: false,
        types: [],
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      });
    }
  });

  // Author or Organisation details
  const authorOrOrgSet = new Set<string>();
  const metaAuthor = cleanText($('meta[name="author" i]').first().attr('content') || '');
  if (metaAuthor) authorOrOrgSet.add(metaAuthor);
  const ogSiteName = cleanText($('meta[property="og:site_name" i]').first().attr('content') || '');
  if (ogSiteName) authorOrOrgSet.add(ogSiteName);
  $('[rel="author"], .author, [itemprop="author"]').each((_i, el) => {
    const t = cleanText($(el).text()).slice(0, 120);
    if (t) authorOrOrgSet.add(t);
  });
  const authorOrOrg = Array.from(authorOrOrgSet).slice(0, 5);
  if (authorOrOrg.length > 0) {
    pushEvidence('author_org', authorOrOrg.join(' · '), 'author');
  }

  // Dates
  const dateSet = new Set<string>();
  $('meta[property="article:published_time" i], meta[property="article:modified_time" i], meta[name="date" i], meta[name="publish-date" i]').each((_i, el) => {
    const c = cleanText($(el).attr('content') || '');
    if (c) dateSet.add(c.slice(0, 40));
  });
  $('time[datetime]').slice(0, 5).each((_i, el) => {
    const dt = cleanText($(el).attr('datetime') || $(el).text());
    if (dt) dateSet.add(dt.slice(0, 40));
  });
  const dates = Array.from(dateSet).slice(0, 5);
  if (dates.length > 0) {
    pushEvidence('date', dates.join(' · '), 'date');
  }

  // Headings in order
  const headings: PageHeading[] = [];
  const h1s: string[] = [];
  $('h1, h2, h3, h4').each((_i, el) => {
    const tag = (el as { tagName?: string }).tagName?.toLowerCase() || '';
    const level = Number(tag.replace('h', ''));
    const text = cleanText($(el).text()).slice(0, 200);
    if (!text) return;
    headings.push({ level, text });
    if (level === 1) {
      h1s.push(text);
    }
  });
  h1s.slice(0, 3).forEach((h, i) => pushEvidence('h1', h, `h1-${i + 1}`));
  headings
    .filter((h) => h.level === 2 || h.level === 3)
    .slice(0, 8)
    .forEach((h, i) => pushEvidence('heading', `H${h.level}: ${h.text}`, `h-${i + 1}`));

  // Links (from full document before removing nav/footer so crawler discovers key pages)
  const internalLinks: ExtractedLink[] = [];
  let externalLinkCount = 0;
  const seenLinkKey = new Set<string>();

  $('a[href]').each((_i, el) => {
    const rawHref = ($(el).attr('href') || '').trim();
    if (
      !rawHref ||
      rawHref.startsWith('#') ||
      /^(mailto:|tel:|javascript:|data:|sms:)/i.test(rawHref)
    ) {
      return;
    }

    let resolved: URL;
    try {
      resolved = new URL(rawHref, pageUrl);
    } catch {
      return;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;

    const cleanedUrl = stripTrackingParams(resolved);
    const isInternal = cleanedUrl.origin.toLowerCase() === landingOrigin.toLowerCase();
    if (!isInternal) {
      externalLinkCount += 1;
      return;
    }

    const anchorText = cleanText($(el).text() || $(el).attr('aria-label') || $(el).find('img').first().attr('alt') || '').slice(0, 120);
    const lowerAnchor = anchorText.toLowerCase().replace(/[.!,:;]+$/g, '');
    const isGenericAnchor = lowerAnchor.length > 0 && GENERIC_ANCHOR_PHRASES.has(lowerAnchor);

    const key = `${cleanedUrl.toString()}|${anchorText}`;
    if (seenLinkKey.has(key)) return;
    seenLinkKey.add(key);

    internalLinks.push({
      href: rawHref,
      resolvedUrl: cleanedUrl.toString(),
      anchorText,
      isInternal: true,
      isGenericAnchor,
    });
  });

  // Images (separate missing alt attribute vs intentionally empty alt="")
  const images: ExtractedImage[] = [];
  $('img').slice(0, 100).each((_i, el) => {
    const src = ($(el).attr('src') || $(el).attr('data-src') || '').trim().slice(0, 300);
    const hasAltAttr = typeof $(el).attr('alt') === 'string';
    const altText = hasAltAttr ? cleanText($(el).attr('alt') || '') : '';
    const isIntentionallyEmptyAlt = hasAltAttr && altText === '';
    const isMissingAlt = !hasAltAttr;
    images.push({
      src,
      hasAltAttr,
      altText,
      isIntentionallyEmptyAlt,
      isMissingAlt,
    });
  });

  // Visible CTAs (buttons and prominent action links)
  const ctaSet = new Set<string>();
  $('button, a[role="button"], a[class*="btn" i], a[class*="cta" i], a[class*="button" i], input[type="submit"]').each((_i, el) => {
    const label = cleanText(
      $(el).text() || $(el).attr('value') || $(el).attr('aria-label') || ''
    ).slice(0, 80);
    if (label && label.length >= 2 && !/^(menu|close|toggle|dismiss|accept|reject|cookie|search|skip)$/i.test(label)) {
      ctaSet.add(label);
    }
  });
  const ctas = Array.from(ctaSet).slice(0, 10);
  if (ctas.length > 0) {
    pushEvidence('cta', ctas.slice(0, 5).join(' | '), 'cta');
  }

  // Detect script count and empty SPA mount points before stripping
  const scriptCount = $('script[src]').length;
  const hasSpaRoot = Boolean($('#root, #app, #__next, #__nuxt, app-root').length);

  // Clone body and remove repeated chrome (menus, footers, cookie banners, scripts, forms)
  const bodyClone = $('body').clone();
  bodyClone
    .find(
      'script, style, noscript, svg, iframe, template, nav, header, footer, aside, form, ' +
        '[role="navigation"], [role="banner"], [role="contentinfo"], [role="dialog"], ' +
        '[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], ' +
        '[id*="gdpr" i], [class*="gdpr" i], [id*="onetrust" i], [class*="popup" i], [class*="modal" i]'
    )
    .remove();

  // Prefer <main> or <article> if it holds substantial text
  const mainContainer = bodyClone.find('main, article, [role="main"]').first();
  const rawMainText =
    mainContainer.length > 0 && cleanText(mainContainer.text()).length >= 120
      ? cleanText(mainContainer.text())
      : cleanText(bodyClone.text());

  // Bounded text extract for safe LLM analysis & quote verification
  const mainText = rawMainText.slice(0, 12_000);
  const wordCount = rawMainText ? rawMainText.split(/\s+/).filter(Boolean).length : 0;

  // Create excerpt evidence snippets from meaningful paragraphs
  const paragraphs: string[] = [];
  const pRoot = mainContainer.length > 0 ? mainContainer : bodyClone;
  pRoot.find('p, li').each((_i, el) => {
    const t = cleanText($(el).text());
    if (t.length >= 35 && t.length <= 420 && paragraphs.length < 8) {
      paragraphs.push(t);
    }
  });
  if (paragraphs.length === 0 && mainText.length >= 40) {
    paragraphs.push(mainText.slice(0, 280));
  }
  paragraphs.slice(0, 6).forEach((p, idx) => {
    pushEvidence('excerpt', p, `ex-${idx + 1}`);
  });

  // Detect JavaScript-dependent shell with very little usable HTML
  const jsDependentSuspected =
    hasSpaRoot && wordCount < 45 && (scriptCount >= 1 || /enable javascript|requires javascript/i.test(html));
  const htmlUsable = wordCount >= 15 && !jsDependentSuspected;

  return {
    htmlUsable,
    jsDependentSuspected,
    title,
    metaDescription,
    h1s,
    headings: headings.slice(0, 40),
    canonical,
    canonicalCount,
    metaRobots,
    lang,
    viewport,
    mainText,
    wordCount,
    internalLinks: internalLinks.slice(0, 120),
    externalLinkCount,
    images,
    ctas,
    authorOrOrg,
    dates,
    jsonLd,
    openGraphTitle,
    openGraphDescription,
    evidence,
  };
}
