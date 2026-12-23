import { indexToMonth } from "./months";
import type { Assumptions, Metrics, PriceBandResult, Signal } from "./types";

const RUB_THRESHOLD = 500_000;

const mln = (v: number) => `${(v / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} млн ₽`;
const num = (v: number, digits = 0) => v.toLocaleString("ru-RU", { maximumFractionDigits: digits });
const ruMonth = (month: string) => `${month.slice(5)}.${month.slice(0, 4)}`;

export function buildSignals(input: {
  a: Assumptions;
  metrics: Metrics;
  priceBands: PriceBandResult[];
  rnv: number;
  maturity: number;
  subsidyLimitExceededMonth: string | null;
}): Signal[] {
  const { a, metrics, priceBands, rnv, maturity, subsidyLimitExceededMonth } = input;
  const signals: Signal[] = [];

  if (metrics.netProfit < 0) {
    signals.push({
      severity: "critical",
      code: "loss",
      title: "Проект убыточен",
      detail: `Чистый убыток ${mln(-metrics.netProfit)}.`,
    });
  }
  if (metrics.sellOutMonth === null) {
    signals.push({
      severity: "critical",
      code: "not-sold",
      title: "Площади не распродаются",
      detail: "При заданном темпе продаж проект не распродаётся в горизонте расчёта (30 лет).",
    });
  }
  if (metrics.ownTopUpForLoanLimit > RUB_THRESHOLD) {
    signals.push({
      severity: "critical",
      code: "loan-limit",
      title: "Не хватает лимита кредита",
      detail: `Сверх лимита ПФ нужно ${mln(metrics.ownTopUpForLoanLimit)} собственных средств.`,
    });
  }
  if (rnv > maturity) {
    signals.push({
      severity: "critical",
      code: "rnv-after-maturity",
      title: "РНВ позже срока погашения кредита",
      detail: `РНВ ${ruMonth(metrics.rnvMonth)}, срок кредита — ${ruMonth(indexToMonth(maturity))}. Нужна пролонгация.`,
    });
  }
  if (metrics.maturityRepaymentFromOwnFunds > RUB_THRESHOLD) {
    signals.push({
      severity: "critical",
      code: "maturity",
      title: "Долг не погашается в срок",
      detail: `На дату погашения не хватает ${mln(metrics.maturityRepaymentFromOwnFunds)} — закрывается собственными средствами.`,
    });
  }
  if (metrics.coverageAtDisclosurePct !== null && metrics.coverageAtDisclosurePct < 100) {
    signals.push({
      severity: "warning",
      code: "escrow-coverage",
      title: "Эскроу не покрывает долг на раскрытии",
      detail: `Покрытие ${num(metrics.coverageAtDisclosurePct)}%: часть долга переносится на продажи после РНВ.`,
    });
  }

  for (const band of priceBands) {
    if (band.status !== "warning" && band.status !== "violation") continue;
    const range = `${num(band.fromM2)}–${num(band.toM2)} м²`;
    signals.push({
      severity: band.status === "violation" ? "critical" : "warning",
      code: `price-band-${band.fromM2}`,
      title: band.status === "violation" ? "Нарушение ковенанта по цене" : "Цена ниже плана банка",
      detail: `Диапазон ${range}: средняя цена ${num(band.avgPrice ?? 0)} ₽/м² при минимуме ${num(band.minPricePerM2)} ₽/м² (${num(band.deviationPct ?? 0, 1)}%).`,
    });
  }

  if (metrics.bankPlanReceiptsPct !== null && metrics.bankPlanReceiptsPct < 100 - a.covenants.bankPlanTolerancePct) {
    signals.push({
      severity: "warning",
      code: "bank-plan",
      title: "Поступления отстают от банковской модели",
      detail: `До РНВ прогноз поступлений — ${num(metrics.bankPlanReceiptsPct)}% от плана банка.`,
    });
  }
  if (subsidyLimitExceededMonth) {
    signals.push({
      severity: "warning",
      code: "subsidy-limit",
      title: "Лимит ипотечных субсидий будет исчерпан",
      detail: `Лимит ${mln(a.sales.subsidyLimit)} исчерпывается в ${ruMonth(subsidyLimitExceededMonth)}.`,
    });
  }
  const unsoldAtRnv = 100 - metrics.soldBeforeRnvPct;
  if (unsoldAtRnv > a.covenants.unsoldAtRnvWarningPct) {
    signals.push({
      severity: "warning",
      code: "unsold-at-rnv",
      title: "Крупный остаток на РНВ",
      detail: `Не продано на РНВ ${num(unsoldAtRnv)}% площадей.`,
    });
  }

  const order = { critical: 0, warning: 1, info: 2 } as const;
  return signals.sort((x, y) => order[x.severity] - order[y.severity]);
}
