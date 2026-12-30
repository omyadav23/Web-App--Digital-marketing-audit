import type {
  ActionBucket,
  ActionItem,
  AuditFinding,
  Effort,
  Severity,
} from '../../src/shared/types.ts';

const SEVERITY_SCORE: Record<Severity, number> = {
  critical: 100,
  high: 75,
  medium: 45,
  low: 20,
  info: 5,
};

const EFFORT_BONUS: Record<Effort, number> = {
  Low: 25,
  Medium: 10,
  High: 0,
};

function isBlockingPublicAccess(f: AuditFinding): boolean {
  if (f.origin === 'ai_suggestion') return false;
  return (
    f.checkId === 'tech_robots_txt' ||
    f.checkId === 'tech_index_directives' ||
    f.checkId === 'tech_status' ||
    f.checkId === 'tech_https'
  ) && (f.severity === 'critical' || f.severity === 'high');
}

function chooseBucket(f: AuditFinding, blocking: boolean): ActionBucket {
  if (blocking) return 'today';
  if (f.severity === 'high' && f.effort === 'Low') return 'today';
  if (f.severity === 'high' || (f.severity === 'medium' && f.effort === 'Low')) return 'next_7_days';
  return 'next_30_days';
}

export function buildActionPlan(findings: AuditFinding[]): {
  fixFirst: ActionItem[];
  actionPlan: ActionItem[];
} {
  // Exclude pure informational notices from mandatory action items unless actionable
  const actionable = findings.filter(
    (f) => f.status !== 'passed' && f.severity !== 'info'
  );

  const scored = actionable.map((f) => {
    const blocking = isBlockingPublicAccess(f);
    const affectedCount = Math.max(1, f.affectedUrls.length);
    const rankScore =
      (blocking ? 200 : 0) +
      SEVERITY_SCORE[f.severity] +
      EFFORT_BONUS[f.effort] +
      Math.min(20, affectedCount * 4);
    const bucket = chooseBucket(f, blocking);
    return { f, blocking, affectedCount, rankScore, bucket };
  });

  scored.sort((a, b) => b.rankScore - a.rankScore);

  const actionPlan: ActionItem[] = scored.map((item, idx) => {
    const reasonParts: string[] = [];
    if (item.blocking) reasonParts.push('Affects public crawl/access or HTTPS security');
    reasonParts.push(`${item.f.severity} severity`);
    reasonParts.push(`${item.affectedCount} ${item.affectedCount === 1 ? 'page' : 'pages'} affected`);
    reasonParts.push(`${item.f.effort.toLowerCase()} effort`);
    if (item.f.origin === 'manual_review') reasonParts.push('confirm intent first');

    return {
      id: `act-${idx + 1}`,
      findingId: item.f.id,
      bucket: item.bucket,
      priorityRank: idx + 1,
      title: item.f.title,
      affectedUrls: item.f.affectedUrls,
      affectedCount: item.affectedCount,
      evidence: item.f.observedEvidence,
      priorityReason: reasonParts.join(' · '),
      expectedBenefit: item.f.expectedBenefit,
      effort: item.f.effort,
      owner: item.f.owner,
      verifyStep: item.f.verifyStep,
      specificFix: item.f.fix,
      origin: item.f.origin,
      isBlockingAccess: item.blocking,
    };
  });

  // Top 3 urgent priorities for Overview ("Fix these first")
  const fixFirst = actionPlan
    .filter((a) => a.isBlockingAccess || a.bucket === 'today' || a.bucket === 'next_7_days')
    .slice(0, 3);

  return { fixFirst, actionPlan };
}
