import { simulate } from "./simulate";
import type { Assumptions, Levers } from "./types";

export type BreakevenCriterion = "netProfit" | "npv";

export const MAX_BOOST_PCT = 300;
const SCAN_STEP_PCT = 1;

export interface BreakevenResult {
  discountPct: number;
  criterion: BreakevenCriterion;
  /** Значение критерия без скидки и без ускорения */
  target: number;
  /** Минимальный прирост темпа, %, при котором критерий не хуже базы; null — не окупается до MAX_BOOST_PCT */
  requiredBoostPct: number | null;
  /** Лучший из проверенных вариантов (на случай, если скидка не окупается) */
  bestBoostPct: number;
  bestValue: number;
  /** Эластичность спроса, при которой скидка окупается (прирост темпа / скидка) */
  requiredElasticity: number | null;
}

/** Скидка и ускорение темпа накладываются поверх остальных параметров базы сравнения. */
export function withPromo(base: Levers, discountPct: number, boostPct: number): Levers {
  return { ...base, discountPct, useElasticity: false, promoPaceBoostPct: boostPct };
}

export function metricAt(a: Assumptions, levers: Levers, criterion: BreakevenCriterion): number {
  return simulate(a, levers).metrics[criterion];
}

/**
 * Обратная задача: минимальный прирост темпа продаж (в период действия скидки),
 * при котором критерий со скидкой не хуже, чем без скидки.
 * Зависимость не обязана быть монотонной (при росте цены по времени быстрые продажи дешевле),
 * поэтому сначала перебор с шагом 1 п.п., затем уточнение делением пополам.
 */
export function findBreakeven(
  a: Assumptions,
  base: Levers,
  discountPct: number,
  criterion: BreakevenCriterion,
): BreakevenResult {
  const target = metricAt(a, withPromo(base, 0, 0), criterion);
  const reaches = (value: number) => value >= target - 1;
  let bestBoostPct = 0;
  let bestValue = -Infinity;
  let requiredBoostPct: number | null = null;

  for (let boost = 0; boost <= MAX_BOOST_PCT; boost += SCAN_STEP_PCT) {
    const value = metricAt(a, withPromo(base, discountPct, boost), criterion);
    if (value > bestValue + 1) {
      bestValue = value;
      bestBoostPct = boost;
    }
    if (reaches(value)) {
      requiredBoostPct = boost;
      break;
    }
  }

  if (requiredBoostPct !== null && requiredBoostPct > 0) {
    let low = requiredBoostPct - SCAN_STEP_PCT;
    let high = requiredBoostPct;
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      if (reaches(metricAt(a, withPromo(base, discountPct, mid), criterion))) high = mid;
      else low = mid;
    }
    requiredBoostPct = Math.ceil(high * 10 - 1e-6) / 10;
    bestBoostPct = requiredBoostPct;
    bestValue = metricAt(a, withPromo(base, discountPct, requiredBoostPct), criterion);
  }

  return {
    discountPct,
    criterion,
    target,
    requiredBoostPct,
    bestBoostPct,
    bestValue,
    requiredElasticity: requiredBoostPct !== null && discountPct > 0 ? requiredBoostPct / discountPct : null,
  };
}

export function boostCurve(
  a: Assumptions,
  base: Levers,
  discountPct: number,
  criterion: BreakevenCriterion,
  maxBoostPct: number,
  points = 41,
): { boostPct: number; value: number }[] {
  return Array.from({ length: points }, (_, i) => {
    const boostPct = (maxBoostPct * i) / (points - 1);
    return { boostPct, value: metricAt(a, withPromo(base, discountPct, boostPct), criterion) };
  });
}
