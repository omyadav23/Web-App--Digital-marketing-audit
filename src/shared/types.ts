import type { CategoryId } from './scoringConfig.ts';

export type ScanMode = 'quick' | 'sample';

export type BusinessGoal = '' | 'leads' | 'sales' | 'bookings' | 'awareness';

export interface TailorInputs {
  location: string;
  audience: string;
  language: string;
  mainOffering: string;
  targetKeywords: string[]; // max 5
  businessGoal: BusinessGoal;
}

export interface AuditRequest {
  url: string;
  mode: ScanMode;
  tailor: TailorInputs;
  clientAuditId?: string;
}

export type AuditStage =
  | 'fetching'
  | 'inspecting'
  | 'performance'
  | 'analyzing'
  | 'preparing';

export interface AuditProgressEvent {
  type: 'progress';
  stage: AuditStage;
  message: string;
  pagesChecked: number;
  pagesTarget: number;
  pagesSkipped: number;
  pagesFailed: number;
  activeUrl?: string;
}

export interface RedirectHop {
  url: string;
  statusCode: number;
  location: string;
}

export type PageStatus = 'checked' | 'blocked' | 'timed_out' | 'failed' | 'skipped' | 'unsupported';

export interface PageHeading {
  level: number;
  text: string;
}

export interface ExtractedLink {
  href: string;
  resolvedUrl: string;
  anchorText: string;
  isInternal: boolean;
  isGenericAnchor: boolean;
}

export interface ExtractedImage {
  src: string;
  hasAltAttr: boolean;
  altText: string;
  isIntentionallyEmptyAlt: boolean;
  isMissingAlt: boolean;
}

export interface JsonLdBlock {
  rawIndex: number;
  validSyntax: boolean;
  types: string[];
  error?: string;
  summary?: string;
}

export interface EvidenceSnippet {
  id: string; // e.g., ev-p1-title
  pageId: string;
  url: string;
  field:
    | 'title'
    | 'meta_description'
    | 'h1'
    | 'heading'
    | 'excerpt'
    | 'cta'
    | 'canonical'
    | 'robots'
    | 'json_ld'
    | 'author_org'
    | 'date'
    | 'link';
  text: string;
}

export interface CrawledPage {
  pageId: string;
  requestedUrl: string;
  finalUrl: string;
  status: PageStatus;
  statusCode?: number;
  contentType?: string;
  durationMs: number;
  reason?: string;
  redirectChain: RedirectHop[];
  xRobotsTag?: string;
  // Extracted fields (present when status === 'checked')
  htmlUsable?: boolean;
  jsDependentSuspected?: boolean;
  title?: string;
  metaDescription?: string;
  h1s?: string[];
  headings?: PageHeading[];
  canonical?: string;
  canonicalCount?: number;
  metaRobots?: string;
  lang?: string;
  viewport?: string;
  mainText?: string;
  wordCount?: number;
  internalLinks?: ExtractedLink[];
  externalLinkCount?: number;
  images?: ExtractedImage[];
  ctas?: string[];
  authorOrOrg?: string[];
  dates?: string[];
  jsonLd?: JsonLdBlock[];
  openGraphTitle?: string;
  openGraphDescription?: string;
  evidence?: EvidenceSnippet[];
}

export interface LinkCheckResult {
  url: string;
  foundOnUrl: string;
  anchorText: string;
  status: 'ok' | 'broken' | 'inaccessible' | 'blocked' | 'timed_out' | 'untested';
  statusCode?: number;
  reason?: string;
}

export interface CrawlSummary {
  submittedUrl: string;
  normalizedStartUrl: string;
  finalLandingUrl: string;
  landingOrigin: string;
  domain: string;
  mode: ScanMode;
  checkedCount: number;
  blockedCount: number;
  timedOutCount: number;
  failedCount: number;
  skippedCount: number;
  unsupportedCount: number;
  scopeLabel: string; // e.g. "7 pages checked · 2 blocked · 1 timed out"
  isSampleNote: string;
  robotsTxt: {
    url: string;
    status: 'allowed' | 'disallowed' | 'missing' | 'inaccessible' | 'error';
    statusCode?: number;
    landingAllowed: boolean;
    sitemapUrls: string[];
    note: string;
  };
  sitemap: {
    status: 'found' | 'invalid' | 'missing' | 'inaccessible' | 'untested';
    url?: string;
    statusCode?: number;
    note: string;
  };
  pages: CrawledPage[];
  checkedLinks: LinkCheckResult[];
}

export type CheckOutcome = 'pass' | 'needs_improvement' | 'fail' | 'not_applicable' | 'not_verified';

export interface CheckResultItem {
  checkId: string;
  category: CategoryId;
  name: string;
  scope: 'page' | 'site';
  evaluator: 'measured' | 'qualitative' | 'pagespeed';
  outcome: CheckOutcome; // Aggregate check outcome for display
  scoreValue: number | null; // 0..1 when eligible, null when excluded
  pageResults?: Array<{
    pageId: string;
    url: string;
    outcome: CheckOutcome;
    evidence: string;
  }>;
  evidenceSummary: string;
  criteriaUsed: string;
  origin: 'measured' | 'ai_suggestion' | 'manual_review';
}

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type FindingStatus = 'open' | 'manual_review' | 'not_verified' | 'passed';
export type FindingOrigin = 'measured' | 'ai_suggestion' | 'manual_review';
export type Effort = 'Low' | 'Medium' | 'High';
export type OwnerRole = 'Developer' | 'Writer' | 'Marketer' | 'Business owner';

export interface AuditFinding {
  id: string;
  checkId?: string;
  category: CategoryId;
  title: string;
  sourceUrl: string;
  affectedUrls: string[]; // Grouped repeated issues
  observedEvidence: string;
  status: FindingStatus;
  severity: Severity;
  origin: FindingOrigin;
  explanation: string;
  fix: string;
  owner: OwnerRole;
  effort: Effort;
  verifyStep: string;
  expectedBenefit: string;
  directive?: string;
  confirmIntentNote?: string;
}

export interface CategoryScore {
  categoryId: CategoryId;
  label: string;
  shortLabel: string;
  weight: number;
  score: number | null; // 0..100 unrounded internal float
  displayScore: number | null; // rounded integer for UI
  available: boolean;
  verifiedChecks: number;
  applicableChecks: number;
  notApplicableCount: number;
  notVerifiedCount: number;
  unavailableReason?: string;
  checks: CheckResultItem[];
}

export interface ScoreBreakdown {
  overallScoreRaw: number | null;
  overallScore: number | null; // Rounded displayed integer
  overallLabel: string; // e.g., "76" or "Insufficient data"
  isPartial: boolean;
  withheldReason?: string;
  availableWeightSum: number;
  verifiedChecksTotal: number;
  applicableChecksTotal: number;
  notApplicableTotal: number;
  notVerifiedTotal: number;
  unavailableCategories: CategoryId[];
  categories: CategoryScore[];
}

export interface PageSpeedOpportunity {
  id: string;
  title: string;
  displayValue?: string;
  savingsMs?: number;
  description?: string;
}

export interface FieldMetric {
  label: 'LCP' | 'INP' | 'CLS';
  valueDisplay: string;
  category: 'FAST' | 'AVERAGE' | 'SLOW' | 'UNKNOWN';
  percentile?: number;
}

export interface PageSpeedDeviceResult {
  strategy: 'mobile' | 'desktop';
  status: 'ok' | 'error' | 'unavailable';
  errorMessage?: string;
  labTest: boolean;
  performanceScore?: number; // 0..100 Lighthouse score
  metrics?: {
    lcp?: string;
    cls?: string;
    tbt?: string;
    fcp?: string;
    speedIndex?: string;
  };
  opportunities: PageSpeedOpportunity[];
  fieldData?: {
    available: boolean;
    source: string; // Chrome UX Report
    scope: 'URL' | 'Origin';
    dateRange: string;
    metrics: FieldMetric[];
  };
}

export interface PageSpeedResult {
  status: 'ok' | 'partial' | 'unavailable';
  fetchedAt: string;
  testedUrl: string;
  keyConfigured: boolean;
  mobile: PageSpeedDeviceResult;
  desktop: PageSpeedDeviceResult;
  note?: string;
}

export interface OnPageRewrite {
  pageId: string;
  url: string;
  currentTitle: string;
  suggestedTitle: string;
  titleReason: string;
  currentMeta: string;
  suggestedMeta: string;
  metaReason: string;
  currentH1: string;
  suggestedH1: string;
  h1Reason: string;
  evidenceIds: string[];
  origin: 'ai_suggestion';
}

export interface ContentImprovement {
  title: string;
  type: 'opening_paragraph' | 'cta' | 'missing_section' | 'internal_link' | 'customer_question' | 'new_page';
  targetUrl: string;
  isProposedNewPage?: boolean;
  beforeQuote: string;
  afterSuggestion: string;
  whyItMatters: string;
  missingFactRequest?: string;
  evidenceIds: string[];
}

export interface ContentIdea {
  workingTitle: string;
  format: 'Article' | 'Landing page' | 'Comparison page' | 'Guide';
  audience: string;
  intent: 'Informational' | 'Commercial' | 'Transactional' | 'Navigational';
  outline: string[];
  nextStep: string;
  missingFactRequest?: string;
}

export interface KeywordIdea {
  id: string;
  keyword: string;
  source: 'observed' | 'ai_opportunity';
  topic: string;
  intent: 'Informational' | 'Commercial' | 'Transactional' | 'Navigational';
  relevance: 'High' | 'Medium' | 'Low';
  isPrimaryForPage: boolean;
  variants: string[];
  targetPage: string;
  suggestedPlacement: string;
  reason: string;
  localVariation?: boolean;
}

export interface AiSearchQuestion {
  question: string;
  answeredStatus: 'answered' | 'partial' | 'missing';
  supportingExcerpt?: string;
  sourceUrl?: string;
  suggestedAnswer: string;
  informationGap?: string;
  recommendedPage: string;
  recommendedSection: string;
}

export interface StructuredDataSuggestion {
  schemaType: string;
  matchesVisibleContent: boolean;
  currentStatus: string;
  recommendation: string;
  exampleNote: string;
  featureEligibilityNote: string;
}

export interface AiAssumptions {
  inferredLocation?: string;
  inferredAudience?: string;
  inferredOffering?: string;
  inferredGoal?: string;
  inferredLanguage?: string;
  isInferred: boolean;
}

export interface QualitativeCheckEvaluation {
  checkId: string;
  outcome: 'pass' | 'needs_improvement' | 'fail' | 'not_verified';
  reasoning: string;
  evidenceIds: string[];
}

export interface AiAnalysisPayload {
  status: 'ok' | 'partial' | 'unavailable';
  model?: string;
  errorMessage?: string;
  attemptsUsed: number;
  droppedUnverifiedQuotes: number;
  assumptions?: AiAssumptions;
  executiveSummary?: {
    overview: string;
    strengths: string[];
    weaknesses: string[];
  };
  qualitativeChecks: QualitativeCheckEvaluation[];
  rewrites: OnPageRewrite[];
  contentAssessment?: {
    offerSummary: string;
    audienceSummary: string;
    ctaSummary: string;
    goalComparison: string;
    quotedPassages: Array<{ label: string; quote: string; url: string; critique: string }>;
  };
  contentImprovements: ContentImprovement[];
  contentIdeas: ContentIdea[];
  keywords: KeywordIdea[];
  aiSearch?: {
    readinessNote: string;
    entityAssessment: string;
    directAnswerAssessment: string;
    claimSupportAssessment: string;
    authorshipAndDatesNote: string;
    visibleVsSchemaNote: string;
    questions: AiSearchQuestion[];
    structuredDataSuggestions: StructuredDataSuggestion[];
  };
}

export type ActionBucket = 'today' | 'next_7_days' | 'next_30_days';

export interface ActionItem {
  id: string;
  findingId?: string;
  bucket: ActionBucket;
  priorityRank: number;
  title: string;
  affectedUrls: string[];
  affectedCount: number;
  evidence: string;
  priorityReason: string;
  expectedBenefit: string;
  effort: Effort;
  owner: OwnerRole;
  verifyStep: string;
  specificFix: string;
  origin: FindingOrigin;
  isBlockingAccess: boolean;
}

export interface TechnicalChecklistItem {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'fail' | 'missing' | 'invalid' | 'inaccessible' | 'untested';
  directiveOrValue: string;
  explanation: string;
  affectedCount: number;
  requiresIntentConfirmation?: boolean;
  intentNote?: string;
  categoryNote?: string;
}

export interface AuditResult {
  id: string;
  createdAt: string; // ISO timestamp
  isSample: boolean;
  domain: string;
  submittedUrl: string;
  finalLandingUrl: string;
  mode: ScanMode;
  tailor: TailorInputs;
  crawl: CrawlSummary;
  scoring: ScoreBreakdown;
  findings: AuditFinding[];
  fixFirst: ActionItem[];
  actionPlan: ActionItem[];
  technicalChecklist: TechnicalChecklistItem[];
  pagespeed: PageSpeedResult;
  ai: AiAnalysisPayload;
  limitations: string[];
  privacySummary: string;
  durationMs: number;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';
