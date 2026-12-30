import {
  CHECK_DEFINITIONS,
  SCORING_CATEGORIES,
  SCORE_VALUES,
  type CategoryId,
} from './scoringConfig.ts';
import type {
  CategoryScore,
  CheckOutcome,
  CheckResultItem,
  ScoreBreakdown,
} from './types.ts';

export function outcomeToValue(outcome: CheckOutcome): number | null {
  if (outcome === 'pass') return SCORE_VALUES.pass;
  if (outcome === 'needs_improvement') return SCORE_VALUES.needs_improvement;
  if (outcome === 'fail') return SCORE_VALUES.fail;
  return null;
}

export interface RawCategoryInput {
  categoryId: CategoryId;
  checks: CheckResultItem[];
  overrideScore?: number | null; // Used strictly for Performance (Lighthouse avg 0..100)
  unavailableReason?: string;
}

/**
 * Pure, reproducible MarketRizz audit score calculation.
 *
 * Rules:
 * - Pass = 1, Needs improvement = 0.5, Fail = 0
 * - Not applicable and Not verified excluded from grade; counted separately
 * - Per check: average verified page results (site-level checks counted once)
 * - Per category: average eligible check values × 100
 * - Performance: average available mobile & desktop Lighthouse scores (0–100)
 * - Overall: sum(availableScore * weight) / sum(availableWeight), round only displayed int
 * - Fewer than 2 categories OR main page unreadable => withhold overall score
 */
export function computeScores(
  inputs: RawCategoryInput[],
  options: { mainPageReadable: boolean; mainPageUnreadableReason?: string }
): ScoreBreakdown {
  const categories: CategoryScore[] = [];
  let weightedSum = 0;
  let availableWeightSum = 0;
  let verifiedChecksTotal = 0;
  let applicableChecksTotal = 0;
  let notApplicableTotal = 0;
  let notVerifiedTotal = 0;
  const unavailableCategories: CategoryId[] = [];

  for (const catDef of SCORING_CATEGORIES) {
    const input = inputs.find((i) => i.categoryId === catDef.id);
    const checks = input?.checks ?? [];

    let verifiedChecks = 0;
    let applicableChecks = 0;
    let notApplicableCount = 0;
    let notVerifiedCount = 0;
    const eligibleValues: number[] = [];

    for (const check of checks) {
      if (check.outcome === 'not_applicable') {
        notApplicableCount += 1;
        continue;
      }

      applicableChecks += 1;

      if (check.scope === 'page' && check.pageResults && check.pageResults.length > 0) {
        const pageVals = check.pageResults
          .map((pr) => outcomeToValue(pr.outcome))
          .filter((v): v is number => v !== null);
        if (pageVals.length > 0) {
          const avg = pageVals.reduce((a, b) => a + b, 0) / pageVals.length;
          check.scoreValue = avg;
          eligibleValues.push(avg);
          verifiedChecks += 1;
        } else {
          check.scoreValue = null;
          notVerifiedCount += 1;
        }
      } else {
        const val = outcomeToValue(check.outcome);
        if (val !== null) {
          check.scoreValue = val;
          eligibleValues.push(val);
          verifiedChecks += 1;
        } else {
          check.scoreValue = null;
          notVerifiedCount += 1;
        }
      }
    }

    let score: number | null = null;
    let unavailableReason: string | undefined = input?.unavailableReason;

    if (catDef.id === 'performance') {
      if (typeof input?.overrideScore === 'number' && Number.isFinite(input.overrideScore)) {
        score = Math.max(0, Math.min(100, input.overrideScore));
        verifiedChecks = Math.max(verifiedChecks, 1);
        applicableChecks = Math.max(applicableChecks, 1);
      } else {
        score = null;
        if (!unavailableReason) {
          unavailableReason = 'PageSpeed Insights lab tests could not be completed.';
        }
      }
    } else {
      if (eligibleValues.length > 0) {
        score = (eligibleValues.reduce((a, b) => a + b, 0) / eligibleValues.length) * 100;
      } else {
        score = null;
        if (!unavailableReason) {
          unavailableReason = 'No verifiable checks available for this category.';
        }
      }
    }

    const available = score !== null;
    if (available && score !== null) {
      weightedSum += score * catDef.weight;
      availableWeightSum += catDef.weight;
    } else {
      unavailableCategories.push(catDef.id);
    }

    verifiedChecksTotal += verifiedChecks;
    applicableChecksTotal += applicableChecks;
    notApplicableTotal += notApplicableCount;
    notVerifiedTotal += notVerifiedCount;

    categories.push({
      categoryId: catDef.id,
      label: catDef.label,
      shortLabel: catDef.shortLabel,
      weight: catDef.weight,
      score,
      displayScore: score !== null ? Math.round(score) : null,
      available,
      verifiedChecks,
      applicableChecks,
      notApplicableCount,
      notVerifiedCount,
      unavailableReason: available ? undefined : unavailableReason,
      checks,
    });
  }

  const availableCount = categories.filter((c) => c.available).length;
  let overallScoreRaw: number | null = null;
  let overallScore: number | null = null;
  let overallLabel = 'Insufficient data';
  let withheldReason: string | undefined;

  if (!options.mainPageReadable) {
    withheldReason =
      options.mainPageUnreadableReason ||
      'Overall score withheld because the submitted main page could not be read reliably.';
  } else if (availableCount < 2 || availableWeightSum <= 0) {
    withheldReason =
      'Overall score withheld because fewer than two audit categories could be assessed.';
  } else {
    overallScoreRaw = weightedSum / availableWeightSum;
    overallScore = Math.round(overallScoreRaw);
    overallLabel = String(overallScore);
  }

  const isPartial =
    options.mainPageReadable &&
    availableCount >= 2 &&
    (unavailableCategories.length > 0 || notVerifiedTotal > 0);

  return {
    overallScoreRaw,
    overallScore,
    overallLabel,
    isPartial,
    withheldReason,
    availableWeightSum,
    verifiedChecksTotal,
    applicableChecksTotal,
    notApplicableTotal,
    notVerifiedTotal,
    unavailableCategories,
    categories,
  };
}

/**
 * Helper strictly for unit-testing exact weighted score calculations from category numbers.
 * Example: [80, 60, 90, 70, 80] => 75.5 (displayed 76)
 * Without technical (60): 60.5 / 0.75 = 80.666... (displayed 81, Partial)
 */
export function computeWeightedFromCategoryScores(
  scores: Partial<Record<CategoryId, number | null>>,
  mainPageReadable = true
): { raw: number | null; rounded: number | null; isPartial: boolean; label: string } {
  let weighted = 0;
  let totalWeight = 0;
  let count = 0;
  let missing = 0;

  for (const cat of SCORING_CATEGORIES) {
    const val = scores[cat.id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      weighted += val * cat.weight;
      totalWeight += cat.weight;
      count += 1;
    } else {
      missing += 1;
    }
  }

  if (!mainPageReadable || count < 2 || totalWeight <= 0) {
    return { raw: null, rounded: null, isPartial: false, label: 'Insufficient data' };
  }

  const raw = weighted / totalWeight;
  const rounded = Math.round(raw);
  return { raw, rounded, isPartial: missing > 0, label: String(rounded) };
}

export function getChecklistForCategory(categoryId: CategoryId) {
  return CHECK_DEFINITIONS.filter((d) => d.category === categoryId);
}
