export interface RateTerms {
  baseRatePct: number;
  escrowRatePct: number;
  minRatePct: number;
  coverageForMinRatePct: number;
}

/**
 * Ставка ПФ в зависимости от покрытия долга эскроу (coverage = эскроу / долг).
 * До 100% — средневзвешенная базовой и специальной ставки по покрытой и непокрытой частям долга.
 * Выше 100% — линейное снижение от специальной до минимальной ставки.
 */
export function loanRatePct(coverage: number, terms: RateTerms): number {
  const { baseRatePct, escrowRatePct, minRatePct, coverageForMinRatePct } = terms;
  if (coverage <= 1) {
    const covered = Math.max(0, coverage);
    return baseRatePct * (1 - covered) + escrowRatePct * covered;
  }
  const fullAt = coverageForMinRatePct / 100;
  if (fullAt <= 1) return minRatePct;
  const share = Math.min(1, (coverage - 1) / (fullAt - 1));
  return escrowRatePct - (escrowRatePct - minRatePct) * share;
}
