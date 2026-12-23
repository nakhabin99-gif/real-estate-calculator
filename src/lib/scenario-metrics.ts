import type { Metrics } from "../engine/types";
import { money, month, num, percent, signed } from "./format";

interface MetricDef {
  label: string;
  value: (m: Metrics) => number | string | null;
  format: (v: number) => string;
  better: "up" | "down" | "none";
  deltaFormat?: (v: number) => string;
}

const points = (v: number) => `${num(v, 1)} п.п.`;
const monthsDelta = (v: number) => `${num(v)} мес.`;
const price = (v: number) => `${num(v)} ₽`;

const monthValue = (value: string | null) =>
  value === null ? null : Number(value.slice(0, 4)) * 12 + Number(value.slice(5)) - 1;
const monthFormat = (v: number) => month(`${Math.floor(v / 12)}-${String((v % 12) + 1).padStart(2, "0")}`);

export const SCENARIO_METRICS: MetricDef[] = [
  { label: "Чистая прибыль", value: (m) => m.netProfit, format: money, better: "up" },
  { label: "Выручка", value: (m) => m.revenueTotal, format: money, better: "up" },
  { label: "Проценты по ПФ", value: (m) => m.interestTotal, format: money, better: "down" },
  { label: "NPV будущих потоков", value: (m) => m.npv, format: money, better: "up" },
  { label: "Маржинальность", value: (m) => m.marginPct, format: (v) => percent(v), better: "up", deltaFormat: points },
  { label: "Средневзв. ставка ПФ", value: (m) => m.weightedRatePct, format: (v) => percent(v), better: "down", deltaFormat: points },
  { label: "Покрытие эскроу на раскрытии", value: (m) => m.coverageAtDisclosurePct, format: (v) => percent(v, 0), better: "up", deltaFormat: points },
  { label: "Пиковый долг", value: (m) => m.peakDebt, format: money, better: "down" },
  { label: "Собственные средства (пик)", value: (m) => m.peakOwnFunds, format: money, better: "down" },
  { label: "Средняя цена м²", value: (m) => m.avgPricePerM2, format: price, better: "up" },
  { label: "Долг погашен", value: (m) => monthValue(m.debtRepaidMonth), format: monthFormat, better: "down", deltaFormat: monthsDelta },
  { label: "Всё продано", value: (m) => monthValue(m.sellOutMonth), format: monthFormat, better: "down", deltaFormat: monthsDelta },
];

export function formatMetric(def: MetricDef, metrics: Metrics): string {
  const v = def.value(metrics);
  return typeof v === "number" ? def.format(v) : "—";
}

export function metricDelta(def: MetricDef, current: Metrics, base: Metrics) {
  const a = def.value(current);
  const b = def.value(base);
  if (typeof a !== "number" || typeof b !== "number") return null;
  const diff = a - b;
  const format = def.deltaFormat ?? def.format;
  const text = signed(diff, format);
  if (text === format(0)) return null;
  const tone: "good" | "bad" | "neutral" = def.better === "none" ? "neutral" : diff > 0 === (def.better === "up") ? "good" : "bad";
  return { text, tone };
}
