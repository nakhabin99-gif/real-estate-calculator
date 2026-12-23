/** NPV помесячного потока; flows[0] не дисконтируется. */
export function npvMonthly(flows: number[], annualRatePct: number): number {
  const monthly = Math.pow(1 + annualRatePct / 100, 1 / 12) - 1;
  return flows.reduce((sum, flow, i) => sum + flow / Math.pow(1 + monthly, i), 0);
}

/** Годовая IRR помесячного потока, %; null, если поток не меняет знак или корень не найден. */
export function irrAnnualPct(flows: number[]): number | null {
  if (!flows.some((f) => f > 0) || !flows.some((f) => f < 0)) return null;
  const value = (r: number) => flows.reduce((sum, flow, i) => sum + flow / Math.pow(1 + r, i), 0);
  let low = -0.2;
  let high = 1;
  let vLow = value(low);
  if (vLow * value(high) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    const vMid = value(mid);
    if (vLow * vMid <= 0) {
      high = mid;
    } else {
      low = mid;
      vLow = vMid;
    }
  }
  return (Math.pow(1 + (low + high) / 2, 12) - 1) * 100;
}
