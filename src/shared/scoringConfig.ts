export type CategoryId =
  | 'on_page'
  | 'technical'
  | 'content'
  | 'performance'
  | 'ai_search';

export type CheckScope = 'page' | 'site';

export type CheckEvaluator = 'measured' | 'qualitative' | 'pagespeed';

export interface CheckDefinition {
  id: string;
  category: CategoryId;
  name: string;
  scope: CheckScope;
  evaluator: CheckEvaluator;
  criteria: {
    pass: string;
    needsImprovement?: string;
    fail: string;
    notApplicable?: string;
    notVerified?: string;
  };
}

export interface CategoryDefinition {
  id: CategoryId;
  label: string;
  shortLabel: string;
  weight: number; // Editable default weight; weights sum to 1.00
  description: string;
}

/**
 * Editable scoring weights and named checklist criteria.
 * Keywords are intentionally kept outside the score as recommendations.
 * No check is counted twice.
 */
export const SCORING_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'on_page',
    label: 'On-page SEO',
    shortLabel: 'On-page',
    weight: 0.25,
    description: 'Titles, meta descriptions, headings, image alt markup, link text, and sample-wide duplication.',
  },
  {
    id: 'technical',
    label: 'Technical SEO',
    shortLabel: 'Technical',
    weight: 0.25,
    description: 'HTTPS, redirects, status codes, robots.txt, sitemap discovery, canonicals, indexing directives, viewport, internal links, and JSON-LD syntax.',
  },
  {
    id: 'content',
    label: 'Content quality',
    shortLabel: 'Content',
    weight: 0.20,
    description: 'Clarity of offer, audience fit, completeness of useful details, and next-step clarity.',
  },
  {
    id: 'performance',
    label: 'Performance',
    shortLabel: 'Performance',
    weight: 0.15,
    description: 'Average of available mobile and desktop Lighthouse performance scores from PageSpeed Insights lab tests.',
  },
  {
    id: 'ai_search',
    label: 'AI search readiness',
    shortLabel: 'AI Search',
    weight: 0.15,
    description: 'Diagnostic estimate of direct answers, entity consistency, claim support, and findability of key facts.',
  },
];

export const SCORE_VALUES = {
  pass: 1,
  needs_improvement: 0.5,
  fail: 0,
} as const;

export const CHECK_DEFINITIONS: CheckDefinition[] = [
  // On-page SEO (measured + qualitative, no duplicate counting)
  {
    id: 'onpage_title_presence',
    category: 'on_page',
    name: 'Title tag present',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'Title tag contains meaningful non-empty text.',
      needsImprovement: 'Title tag exists but is a generic placeholder such as "Home" or "Untitled".',
      fail: 'Title tag is missing or empty.',
      notVerified: 'Usable HTML could not be extracted.',
    },
  },
  {
    id: 'onpage_title_usefulness',
    category: 'on_page',
    name: 'Title clarity and relevance',
    scope: 'page',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Clearly names the page topic or offer for visitors and search previews.',
      needsImprovement: 'Identifies the site or topic loosely but misses specificity or page intent.',
      fail: 'Vague, misleading, or unrelated to the visible page offer.',
      notVerified: 'Requires readable page HTML and AI editorial review.',
    },
  },
  {
    id: 'onpage_meta_presence',
    category: 'on_page',
    name: 'Meta description present',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'Meta description contains non-empty descriptive text.',
      needsImprovement: 'Meta description is very brief or generic boilerplate.',
      fail: 'Meta description is missing or empty.',
      notVerified: 'Usable HTML could not be extracted.',
    },
  },
  {
    id: 'onpage_meta_usefulness',
    category: 'on_page',
    name: 'Meta description usefulness',
    scope: 'page',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Summarises the specific page offer and helps a visitor decide to click.',
      needsImprovement: 'Readable but generic or misses key offer/action details.',
      fail: 'Confusing, stuffed, or unrelated to the visible page content.',
      notVerified: 'Requires readable page HTML and AI editorial review.',
    },
  },
  {
    id: 'onpage_h1_presence',
    category: 'on_page',
    name: 'Main heading (H1) present',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'At least one non-empty H1 heading is present.',
      needsImprovement: 'H1 exists but contains only a single generic word such as "Welcome" or "Home".',
      fail: 'No H1 heading found in the HTML.',
      notVerified: 'Usable HTML could not be extracted or page appears JavaScript-dependent.',
    },
  },
  {
    id: 'onpage_heading_clarity',
    category: 'on_page',
    name: 'Heading clarity and page purpose',
    scope: 'page',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Headings form a clear, scannable outline describing the page purpose.',
      needsImprovement: 'Some headings are vague or skip helpful context.',
      fail: 'Headings do not communicate what the page offers.',
      notVerified: 'Requires readable page HTML and AI editorial review.',
    },
  },
  {
    id: 'onpage_duplicate_titles',
    category: 'on_page',
    name: 'Unique titles across sampled pages',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'All successfully sampled pages have distinct titles.',
      needsImprovement: 'One pair of sampled pages shares an identical title.',
      fail: 'Multiple sampled pages share identical titles.',
      notApplicable: 'Only one page was sampled (Quick audit or single usable page).',
    },
  },
  {
    id: 'onpage_duplicate_metas',
    category: 'on_page',
    name: 'Unique meta descriptions across sampled pages',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'All sampled pages with meta descriptions use distinct text.',
      needsImprovement: 'One pair of sampled pages shares an identical meta description.',
      fail: 'Multiple sampled pages share identical meta descriptions.',
      notApplicable: 'Only one page with a meta description was sampled.',
    },
  },
  {
    id: 'onpage_image_alt',
    category: 'on_page',
    name: 'Image alt attributes',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'All <img> elements declare an alt attribute (empty alt="" is respected as intentionally decorative).',
      needsImprovement: 'Some images are missing the alt attribute (fewer than 30%).',
      fail: 'Many images (30% or more) are missing the alt attribute.',
      notApplicable: 'No <img> elements found on the page.',
      notVerified: 'HTML could not be assessed.',
    },
  },
  {
    id: 'onpage_link_text',
    category: 'on_page',
    name: 'Descriptive link text',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'Internal links generally use descriptive anchor text rather than generic labels.',
      needsImprovement: '1–2 internal links use vague text such as "click here" or "read more".',
      fail: '3 or more internal links use vague non-descriptive anchor text.',
      notApplicable: 'No internal links found on the page.',
      notVerified: 'HTML could not be assessed.',
    },
  },

  // Technical SEO (100% deterministic measured checks)
  {
    id: 'tech_https',
    category: 'technical',
    name: 'HTTPS encryption',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'Final landing page served over HTTPS.',
      fail: 'Final landing page served over unencrypted HTTP.',
    },
  },
  {
    id: 'tech_status',
    category: 'technical',
    name: 'HTTP status codes',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'Page returns HTTP 200 OK.',
      needsImprovement: 'Page resolves with a non-200 2xx/3xx edge condition.',
      fail: 'Page returns a 4xx or 5xx error status.',
      notVerified: 'Request timed out or was blocked.',
    },
  },
  {
    id: 'tech_redirects',
    category: 'technical',
    name: 'Clean redirect chain',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'No redirect or single clean redirect hop to the final URL.',
      needsImprovement: '2 redirect hops before reaching the final URL.',
      fail: '3 or more redirect hops, or redirect loop/failure.',
    },
  },
  {
    id: 'tech_robots_txt',
    category: 'technical',
    name: 'Robots.txt accessibility',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'robots.txt responds cleanly and allows auditing the submitted landing page.',
      needsImprovement: 'robots.txt is missing (404) or could not be parsed cleanly.',
      fail: 'robots.txt blocks access to the submitted landing page.',
      notVerified: 'robots.txt request failed due to timeout or network error.',
    },
  },
  {
    id: 'tech_sitemap',
    category: 'technical',
    name: 'XML sitemap discovery',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'Sitemap declared in robots.txt or reachable at /sitemap.xml with valid XML content.',
      needsImprovement: 'Sitemap URL referenced or found but returns unexpected content or non-200 status.',
      fail: 'No XML sitemap found via robots.txt or /sitemap.xml.',
      notVerified: 'Sitemap probe timed out or was blocked.',
    },
  },
  {
    id: 'tech_canonical',
    category: 'technical',
    name: 'Canonical URL tag',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'Single valid absolute canonical URL matching the final page URL (or clearly formatted HTTPS URL).',
      needsImprovement: 'Canonical tag missing, relative, or points to a different URL (confirm intent before changing).',
      fail: 'Multiple conflicting canonical tags or malformed canonical URL.',
      notVerified: 'HTML could not be assessed.',
    },
  },
  {
    id: 'tech_index_directives',
    category: 'technical',
    name: 'Indexability directives',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'No noindex directive detected in meta robots or X-Robots-Tag header.',
      needsImprovement: 'Directives such as nofollow/noarchive present; confirm intent.',
      fail: 'Page contains noindex in meta robots or X-Robots-Tag (confirm intent before removing).',
      notVerified: 'HTML and headers could not be assessed.',
    },
  },
  {
    id: 'tech_viewport',
    category: 'technical',
    name: 'Mobile viewport tag',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'Meta viewport includes width=device-width.',
      needsImprovement: 'Meta viewport tag exists but lacks width=device-width.',
      fail: 'Meta viewport tag is missing.',
      notVerified: 'HTML could not be assessed.',
    },
  },
  {
    id: 'tech_internal_links',
    category: 'technical',
    name: 'Internal link integrity (tested subset)',
    scope: 'site',
    evaluator: 'measured',
    criteria: {
      pass: 'All requested internal links responded without 4xx/5xx errors.',
      needsImprovement: 'Some internal links timed out or could not be verified.',
      fail: 'One or more requested internal links returned 4xx or 5xx errors.',
      notApplicable: 'No additional internal links were requested within the scan budget.',
    },
  },
  {
    id: 'tech_jsonld',
    category: 'technical',
    name: 'JSON-LD structured data syntax',
    scope: 'page',
    evaluator: 'measured',
    criteria: {
      pass: 'At least one valid JSON-LD block found (note: valid syntax does not guarantee search feature eligibility).',
      needsImprovement: 'No JSON-LD structured data found on this page.',
      fail: 'One or more JSON-LD script blocks contain invalid JSON syntax.',
      notVerified: 'HTML could not be assessed.',
    },
  },

  // Content quality (qualitative checks graded with evidence)
  {
    id: 'content_offer_clarity',
    category: 'content',
    name: 'Clarity of the offer',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'A visitor immediately understands what product or service is offered from visible copy.',
      needsImprovement: 'The offer is mentioned but buried, jargon-heavy, or vague.',
      fail: 'Visible copy does not clearly explain what the business offers.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
  {
    id: 'content_audience_fit',
    category: 'content',
    name: 'Audience fit',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Copy clearly speaks to an identifiable audience and addresses their needs.',
      needsImprovement: 'Copy reads broadly and could clarify who the offer is best for.',
      fail: 'Audience is unclear or misaligned with stated business goal/inputs.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
  {
    id: 'content_completeness',
    category: 'content',
    name: 'Completeness of decision details',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Covers essential details visitors need to evaluate the offer (process, scope, proof, or answers).',
      needsImprovement: 'Covers basics but omits helpful sections or supporting facts.',
      fail: 'Thin or incomplete content leaving major visitor questions unanswered.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
  {
    id: 'content_next_step',
    category: 'content',
    name: 'Clarity of next step (CTA)',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Features a clear, prominent, action-oriented call to action aligned with the page goal.',
      needsImprovement: 'Has a call to action, but wording or visibility is weak or generic.',
      fail: 'No clear next step or call to action is visible.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },

  // Performance (PageSpeed Insights v5 lab test scores)
  {
    id: 'perf_lighthouse_avg',
    category: 'performance',
    name: 'Lighthouse lab performance score (Mobile & Desktop average)',
    scope: 'site',
    evaluator: 'pagespeed',
    criteria: {
      pass: 'Uses exact 0–100 average of available Mobile and Desktop Lighthouse performance lab scores.',
      needsImprovement: 'When only one device completes, displays that device score labelled Partial.',
      fail: 'Unavailable if PageSpeed Insights fails or hits quota.',
      notVerified: 'PageSpeed Insights lab tests did not complete.',
    },
  },

  // AI search readiness (diagnostic estimate)
  {
    id: 'ai_direct_answers',
    category: 'ai_search',
    name: 'Direct answers to common questions',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Sampled pages directly and concisely answer key visitor questions in plain language.',
      needsImprovement: 'Some answers are present but indirect or incomplete.',
      fail: 'Key questions lack direct answers in the visible text.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
  {
    id: 'ai_entity_consistency',
    category: 'ai_search',
    name: 'Business & entity consistency',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Business name, core services, and stated location (if any) are consistent across visible text and metadata/JSON-LD.',
      needsImprovement: 'Minor inconsistencies or missing organisation/author identifiers.',
      fail: 'Conflicting or missing basic business identity information.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
  {
    id: 'ai_claim_support',
    category: 'ai_search',
    name: 'Evidence and support for claims',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Major claims are supported with concrete facts, examples, sources, dates, or authorship.',
      needsImprovement: 'Mix of factual details and unsupported marketing claims.',
      fail: 'Relies primarily on generic or unsubstantiated superlatives.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
  {
    id: 'ai_fact_findability',
    category: 'ai_search',
    name: 'Findability of key facts',
    scope: 'site',
    evaluator: 'qualitative',
    criteria: {
      pass: 'Key details (what, who, where, how to start) are clearly structured with descriptive headings or lists.',
      needsImprovement: 'Facts exist but are tucked inside dense paragraphs or inconsistent layouts.',
      fail: 'Critical facts are difficult for readers or search parsers to locate.',
      notVerified: 'Requires readable page copy and AI editorial review.',
    },
  },
];

export function getCheckDefinition(id: string): CheckDefinition | undefined {
  return CHECK_DEFINITIONS.find((c) => c.id === id);
}
