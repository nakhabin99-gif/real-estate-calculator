import { irrAnnualPct, npvMonthly } from "./finance";
import { indexToMonth, monthToIndex } from "./months";
import { sliceByBands } from "./pricing";
import { loanRatePct } from "./rates";
import { buildSignals } from "./signals";
import {
  BASE_LEVERS,
  type Assumptions,
  type CovenantStatus,
  type Levers,
  type Metrics,
  type MonthRow,
  type Phase,
  type PhaseSummary,
  type PriceBandResult,
  type SimulationResult,
} from "./types";

export const MAX_HORIZON_MONTHS = 360;
const EPS_M2 = 0.01;
const EPS_RUB = 0.5;

interface BandAccumulator {
  volume: number;
  value: number;
  actualVolume: number;
  actualValue: number;
}

export function promoPaceBoostPct(levers: Levers): number {
  return levers.useElasticity ? levers.elasticity * levers.discountPct : levers.promoPaceBoostPct;
}

export function simulate(a: Assumptions, levers: Levers = BASE_LEVERS): SimulationResult {
  const start = monthToIndex(a.timeline.projectStart);
  const pfStart = monthToIndex(a.timeline.pfStart);
  const asOf = monthToIndex(a.timeline.actualsThrough);
  const rnv = monthToIndex(a.timeline.rnvMonth) + Math.round(levers.delayMonths);
  const disclosure = rnv + Math.max(0, Math.round(a.timeline.disclosureLagMonths));
  const maturity = monthToIndex(a.timeline.loanMaturityMonth);
  const firstForecast = asOf + 1;

  const actuals = new Map(a.actuals.map((m) => [monthToIndex(m.month), m]));
  const bands = [...a.covenants.priceBands].sort((x, y) => x.fromM2 - y.fromM2);
  const bandAcc = new Map(bands.map((b) => [b, { volume: 0, value: 0, actualVolume: 0, actualValue: 0 } as BandAccumulator]));

  const area = a.project.sellableAreaM2;
  const avgUnitM2 = a.project.unitsCount > 0 ? area / a.project.unitsCount : 0;
  const growthPct = levers.priceGrowthMonthlyPct ?? a.sales.priceGrowthMonthlyPct;
  const installmentShare = clamp((levers.installmentSharePct ?? a.sales.installmentSharePct) / 100, 0, 1);
  const downShare = clamp(a.sales.installmentDownPaymentPct / 100, 0, 1);
  const boost = promoPaceBoostPct(levers);

  const preProjectTotal = a.preProject.land + a.preProject.design + a.preProject.other;
  const preProjectMonths = Math.max(1, pfStart - start);

  const constructionByMonth = constructionSchedule(a, levers, firstForecast, rnv);

  const rows: MonthRow[] = [];
  const scheduledInstallments = new Map<number, number>();
  let unsold = area;
  let cumSold = 0;
  let escrow = 0;
  let principal = 0;
  let accruedInterest = 0;
  let drawnTotal = 0;
  let cumReceipts = 0;
  let cumCosts = 0;
  let cumInterest = 0;
  let taxPaid = 0;
  let cumulativeEquity = 0;
  let ownTopUpForLimit = 0;
  let maturityOwn = 0;
  let subsidyForecast = 0;
  let subsidyLimitExceededMonth: string | null = null;
  let repaidIndex: number | null = null;
  let sellOutIndex: number | null = null;
  let frozenMoneyCost = 0;
  let escrowAtDisclosure = 0;
  let debtAtDisclosure = 0;

  const end = start + MAX_HORIZON_MONTHS;
  for (let t = start; t <= end; t++) {
    const isActual = t <= asOf;
    const unsoldOpen = unsold;

    // Продажи
    let sold = 0;
    let salesValue = 0;
    let listPrice: number | null = null;
    if (isActual) {
      const fact = actuals.get(t);
      if (fact) {
        sold = Math.min(fact.soldM2, unsold);
        salesValue = fact.revenue;
        const factPrice = fact.soldM2 > 0 ? fact.revenue / fact.soldM2 : 0;
        for (const slice of sliceByBands(cumSold, sold, bands)) {
          const acc = slice.band && bandAcc.get(slice.band);
          if (!acc) continue;
          acc.volume += slice.volumeM2;
          acc.value += slice.volumeM2 * factPrice;
          acc.actualVolume += slice.volumeM2;
          acc.actualValue += slice.volumeM2 * factPrice;
        }
        if (sold > 0) listPrice = factPrice;
      }
    } else if (unsold > EPS_M2) {
      const k = t - firstForecast;
      const inPromo = levers.promoMonths === null || k < levers.promoMonths;
      const afterRnv = t > rnv;
      const basePace = afterRnv ? a.sales.paceAfterRnvM2 : a.sales.paceBeforeRnvM2;
      const pace =
        basePace *
        Math.max(0, 1 + levers.paceChangePct / 100) *
        (inPromo ? Math.max(0, 1 + boost / 100) : 1);
      sold = Math.min(pace, unsold);

      const indexedMonths = Math.max(0, Math.min(t, rnv) - asOf);
      const timePrice = a.sales.currentPricePerM2 * Math.pow(1 + growthPct / 100, indexedMonths);
      const multiplier =
        (afterRnv ? 1 + a.sales.postRnvPriceChangePct / 100 : 1) *
        (1 + levers.priceChangePct / 100) *
        (inPromo ? 1 - levers.discountPct / 100 : 1);
      for (const slice of sliceByBands(cumSold, sold, bands)) {
        const ladder = a.sales.followBankPriceLadder && slice.band ? slice.band.minPricePerM2 : 0;
        const price = Math.max(timePrice, ladder) * multiplier;
        salesValue += slice.volumeM2 * price;
        const acc = slice.band && bandAcc.get(slice.band);
        if (acc) {
          acc.volume += slice.volumeM2;
          acc.value += slice.volumeM2 * price;
        }
      }
      listPrice = sold > 0 ? salesValue / sold : null;
    }
    unsold -= sold;
    cumSold += sold;
    if (sellOutIndex === null && unsold <= EPS_M2) sellOutIndex = t;

    // Поступления денег покупателей
    let receipts = scheduledInstallments.get(t) ?? 0;
    scheduledInstallments.delete(t);
    if (isActual || t >= rnv || installmentShare === 0) {
      receipts += salesValue;
    } else {
      const installmentValue = salesValue * installmentShare;
      receipts += salesValue - installmentValue + installmentValue * downShare;
      const rest = installmentValue * (1 - downShare);
      const n = rnv - t;
      for (let j = 1; j <= n; j++) {
        scheduledInstallments.set(t + j, (scheduledInstallments.get(t + j) ?? 0) + rest / n);
      }
    }

    // Расходы
    const costs = {
      preProject: t < pfStart ? preProjectTotal / preProjectMonths : 0,
      construction: 0,
      overhead: 0,
      salesCosts: 0,
      subsidies: 0,
      finishing: 0,
      holding: 0,
      fees: 0,
      total: 0,
    };
    if (isActual) {
      costs.construction = actuals.get(t)?.spend ?? 0;
    } else {
      costs.construction = constructionByMonth.get(t) ?? 0;
      const projectRunning = t <= rnv || unsoldOpen > EPS_M2;
      if (t >= pfStart && projectRunning) {
        costs.overhead = t <= rnv ? a.construction.overheadBeforeRnvMonthly : a.construction.overheadAfterRnvMonthly;
      }
      costs.salesCosts = (salesValue * a.sales.salesCostPct) / 100;
      if (avgUnitM2 > 0) {
        costs.subsidies = (sold / avgUnitM2) * (a.sales.subsidyDealSharePct / 100) * a.sales.subsidyPerDeal;
        subsidyForecast += costs.subsidies;
        if (subsidyLimitExceededMonth === null && a.sales.subsidyUsed + subsidyForecast > a.sales.subsidyLimit + EPS_RUB) {
          subsidyLimitExceededMonth = indexToMonth(t);
        }
      }
      const finishingMonths = Math.max(1, Math.round(a.construction.finishingMonths));
      if (t > rnv && t <= rnv + finishingMonths) costs.finishing = a.construction.finishingCost / finishingMonths;
      if (t > rnv) costs.holding = unsoldOpen * a.construction.holdingCostPerM2Month;
      if (t === pfStart) costs.fees += (a.finance.loanLimit * a.finance.originationFeePct) / 100;
      if (t >= pfStart && t <= disclosure) {
        costs.fees += (Math.max(0, a.finance.loanLimit - drawnTotal) * a.finance.unusedLimitFeePct) / 100 / 12;
      }
    }
    costs.total =
      costs.preProject +
      costs.construction +
      costs.overhead +
      costs.salesCosts +
      costs.subsidies +
      costs.finishing +
      costs.holding +
      costs.fees;

    // Проценты: по остатку долга и эскроу на начало месяца
    const debtOpen = principal + accruedInterest;
    let ratePct = 0;
    if (debtOpen > EPS_RUB) {
      const base = a.finance.baseRatePct + (isActual ? 0 : levers.baseRateChangePp);
      ratePct = t <= disclosure ? loanRatePct(escrow / debtOpen, { ...a.finance, baseRatePct: base }) : base;
      if (!isActual && a.finance.covenantPenaltyPp !== 0 && hasViolatedBand(bands, bandAcc, a.covenants.priceTolerancePct)) {
        ratePct += a.finance.covenantPenaltyPp;
      }
    }
    const interest = (debtOpen * ratePct) / 100 / 12;
    accruedInterest += interest;
    cumInterest += interest;

    // Финансирование расходов
    let loanDraw = 0;
    let cashCosts = costs.total;
    if (t >= pfStart && t <= disclosure) {
      loanDraw = Math.min(costs.total, Math.max(0, a.finance.loanLimit - drawnTotal));
      principal += loanDraw;
      drawnTotal += loanDraw;
      cashCosts = costs.total - loanDraw;
      ownTopUpForLimit += cashCosts;
    }

    // Эскроу и раскрытие
    let cashIn = 0;
    let escrowRelease = 0;
    if (t < pfStart) {
      cashIn = receipts;
    } else if (t < disclosure) {
      escrow += receipts;
    } else if (t === disclosure) {
      escrow += receipts;
      escrowRelease = escrow;
      escrowAtDisclosure = escrow;
      debtAtDisclosure = principal + accruedInterest;
      escrow = 0;
      cashIn = escrowRelease;
    } else {
      cashIn = receipts;
    }
    cumReceipts += receipts;
    cumCosts += costs.total;

    // Налог на прибыль: с раскрытия эскроу, нарастающим итогом с перерасчётом
    let tax = 0;
    if (t >= disclosure) {
      const due = (Math.max(0, cumReceipts - cumCosts - cumInterest) * a.tax.profitTaxPct) / 100;
      tax = due - taxPaid;
      taxPaid = due;
    }

    // Погашение долга
    let net = cashIn - cashCosts - tax;
    let repayment = 0;
    if (t >= disclosure) {
      const debt = principal + accruedInterest;
      if (debt > 0) {
        repayment = Math.min(Math.max(0, net), debt);
        if (t >= maturity && debt - repayment > EPS_RUB) {
          maturityOwn += debt - repayment;
          repayment = debt;
        }
        net -= repayment;
        const interestPaid = Math.min(repayment, accruedInterest);
        accruedInterest -= interestPaid;
        principal -= repayment - interestPaid;
        if (principal + accruedInterest < EPS_RUB) {
          principal = 0;
          accruedInterest = 0;
        }
      }
      if (repaidIndex === null && principal + accruedInterest === 0) repaidIndex = t;
    }

    const ownContribution = Math.max(0, -net);
    const distribution = Math.max(0, net);
    const equityFlow = distribution - ownContribution;
    cumulativeEquity += equityFlow;

    if (t > rnv && listPrice !== null) {
      frozenMoneyCost += (unsoldOpen * listPrice * a.valuation.discountRatePct) / 100 / 12;
    }

    const debtClose = principal + accruedInterest;
    rows.push({
      month: indexToMonth(t),
      isActual,
      phase: 2,
      soldM2: sold,
      unsoldM2: unsold,
      pricePerM2: listPrice,
      salesValue,
      receipts,
      costs,
      loanDraw,
      interest,
      ratePct,
      repayment,
      debt: debtClose,
      escrow,
      coveragePct: debtClose > EPS_RUB ? (escrow / debtClose) * 100 : null,
      escrowRelease,
      tax,
      ownContribution,
      distribution,
      equityFlow,
      cumulativeEquityFlow: cumulativeEquity,
    });

    const finished =
      t >= disclosure &&
      t >= asOf &&
      t >= rnv + Math.round(a.construction.finishingMonths) &&
      unsold <= EPS_M2 &&
      debtClose <= EPS_RUB &&
      scheduledInstallments.size === 0;
    if (finished) break;
  }

  // Фазы: 1 — до первой выборки ПФ, 2 — до раскрытия эскроу и полного погашения долга, 3 — далее
  const phase2End = Math.max(disclosure, repaidIndex ?? end);
  for (const row of rows) {
    const t = monthToIndex(row.month);
    row.phase = t < pfStart ? 1 : t <= phase2End ? 2 : 3;
  }

  const priceBands = summarizeBands(bands, bandAcc, a.covenants.priceTolerancePct);
  const phases = summarizePhases(rows);
  const metrics = computeMetrics({
    a,
    rows,
    asOf,
    rnv,
    disclosure,
    drawnTotal,
    ownTopUpForLimit,
    maturityOwn,
    escrowAtDisclosure,
    debtAtDisclosure,
    repaidIndex,
    sellOutIndex,
    frozenMoneyCost,
    subsidyTotal: a.sales.subsidyUsed + subsidyForecast,
  });
  const signals = buildSignals({ a, metrics, priceBands, rnv, maturity, subsidyLimitExceededMonth });

  return { rows, metrics, priceBands, phases, signals };
}

function constructionSchedule(a: Assumptions, levers: Levers, firstForecast: number, rnv: number): Map<number, number> {
  const delay = Math.max(0, Math.round(levers.delayMonths));
  const total =
    a.construction.remainingBudget *
    (1 + levers.constructionCostChangePct / 100) *
    (1 + (a.construction.delayCostEscalationPctPerMonth / 100) * delay);
  const last = Math.max(firstForecast, rnv);
  const n = last - firstForecast + 1;
  const weights = Array.from({ length: n }, (_, i) =>
    a.construction.profile === "s-curve" ? Math.sin((Math.PI * (i + 0.5)) / n) : 1,
  );
  const sum = weights.reduce((s, w) => s + w, 0);
  return new Map(weights.map((w, i) => [firstForecast + i, (total * w) / sum]));
}

function bandStatus(avg: number | null, min: number, tolerancePct: number): CovenantStatus {
  if (avg === null) return "nodata";
  if (avg >= min - EPS_RUB) return "ok";
  return avg >= min * (1 - tolerancePct / 100) ? "warning" : "violation";
}

function hasViolatedBand(
  bands: Assumptions["covenants"]["priceBands"],
  acc: Map<Assumptions["covenants"]["priceBands"][number], BandAccumulator>,
  tolerancePct: number,
): boolean {
  return bands.some((band) => {
    const { volume, value } = acc.get(band)!;
    return volume > EPS_M2 && bandStatus(value / volume, band.minPricePerM2, tolerancePct) === "violation";
  });
}

function summarizeBands(
  bands: Assumptions["covenants"]["priceBands"],
  acc: Map<Assumptions["covenants"]["priceBands"][number], BandAccumulator>,
  tolerancePct: number,
): PriceBandResult[] {
  return bands.map((band) => {
    const { volume, value, actualVolume, actualValue } = acc.get(band)!;
    const avg = volume > EPS_M2 ? value / volume : null;
    return {
      ...band,
      volumeSoldM2: volume,
      actualVolumeM2: actualVolume,
      actualAvgPrice: actualVolume > EPS_M2 ? actualValue / actualVolume : null,
      avgPrice: avg,
      deviationPct: avg === null ? null : (avg / band.minPricePerM2 - 1) * 100,
      status: bandStatus(avg, band.minPricePerM2, tolerancePct),
    };
  });
}

function summarizePhases(rows: MonthRow[]): PhaseSummary[] {
  let cumulative = 0;
  return ([1, 2, 3] as Phase[]).map((phase) => {
    const inPhase = rows.filter((r) => r.phase === phase);
    const income = sum(inPhase, (r) => r.receipts);
    const expenses = sum(inPhase, (r) => r.costs.total + r.interest + r.tax);
    cumulative += income - expenses;
    return {
      phase,
      from: inPhase[0]?.month ?? null,
      to: inPhase.at(-1)?.month ?? null,
      income,
      expenses,
      result: income - expenses,
      cumulativeResult: cumulative,
    };
  });
}

function computeMetrics(input: {
  a: Assumptions;
  rows: MonthRow[];
  asOf: number;
  rnv: number;
  disclosure: number;
  drawnTotal: number;
  ownTopUpForLimit: number;
  maturityOwn: number;
  escrowAtDisclosure: number;
  debtAtDisclosure: number;
  repaidIndex: number | null;
  sellOutIndex: number | null;
  frozenMoneyCost: number;
  subsidyTotal: number;
}): Metrics {
  const { a, rows, asOf, rnv, disclosure } = input;
  const forecast = rows.filter((r) => !r.isActual);
  const revenueTotal = sum(rows, (r) => r.salesValue);
  const soldTotal = sum(rows, (r) => r.soldM2);
  const forecastSold = sum(forecast, (r) => r.soldM2);
  const constructionTotal = sum(rows, (r) => r.costs.construction);
  const costsTotal = sum(rows, (r) => r.costs.total);
  const interestTotal = sum(rows, (r) => r.interest);
  const tax = sum(rows, (r) => r.tax);
  const profitBeforeTax = revenueTotal - costsTotal - interestTotal;
  const netProfit = profitBeforeTax - tax;
  const peakOwnFunds = Math.max(0, ...rows.map((r) => -r.cumulativeEquityFlow));
  const equityFlows = rows.map((r) => r.equityFlow);
  const futureFlows = [0, ...forecast.map((r) => r.equityFlow)];
  const debtMonths = rows.reduce((s, r, i) => s + (i > 0 ? rows[i - 1].debt : 0), 0);
  const current = rows.find((r) => monthToIndex(r.month) === asOf);
  const forecastPf = forecast.filter((r) => monthToIndex(r.month) < disclosure && r.coveragePct !== null);
  const soldBeforeRnv = sum(
    rows.filter((r) => monthToIndex(r.month) <= rnv),
    (r) => r.soldM2,
  );

  const planStart = Math.max(monthToIndex(a.covenants.bankPlanStartMonth), asOf + 1);
  const planRows = rows.filter((r) => monthToIndex(r.month) >= planStart && monthToIndex(r.month) <= rnv);
  const planTotal = a.covenants.bankPlanMonthlyReceipts * planRows.length;

  return {
    revenueTotal,
    avgPricePerM2: soldTotal > 0 ? revenueTotal / soldTotal : 0,
    forecastAvgPricePerM2: forecastSold > 0 ? sum(forecast, (r) => r.salesValue) / forecastSold : null,
    constructionTotal,
    costsTotal,
    interestTotal,
    interestForecast: sum(forecast, (r) => r.interest),
    weightedRatePct: debtMonths > 0 ? (interestTotal / debtMonths) * 12 * 100 : 0,
    profitBeforeTax,
    tax,
    netProfit,
    marginPct: revenueTotal > 0 ? (netProfit / revenueTotal) * 100 : 0,
    peakOwnFunds,
    roePct: peakOwnFunds > EPS_RUB ? (netProfit / peakOwnFunds) * 100 : null,
    irrPct: irrAnnualPct(equityFlows),
    npv: npvMonthly(futureFlows, a.valuation.discountRatePct),
    loanDrawnTotal: input.drawnTotal,
    peakDebt: Math.max(0, ...rows.map((r) => r.debt)),
    ownTopUpForLoanLimit: input.ownTopUpForLimit,
    maturityRepaymentFromOwnFunds: input.maturityOwn,
    escrowAtDisclosure: input.escrowAtDisclosure,
    debtAtDisclosure: input.debtAtDisclosure,
    coverageAtDisclosurePct:
      input.debtAtDisclosure > EPS_RUB ? (input.escrowAtDisclosure / input.debtAtDisclosure) * 100 : null,
    currentCoveragePct: current?.coveragePct ?? null,
    minForecastCoveragePct: forecastPf.length ? Math.min(...forecastPf.map((r) => r.coveragePct!)) : null,
    soldBeforeRnvPct: a.project.sellableAreaM2 > 0 ? (soldBeforeRnv / a.project.sellableAreaM2) * 100 : 0,
    rnvMonth: indexToMonth(rnv),
    disclosureMonth: indexToMonth(disclosure),
    debtRepaidMonth: input.repaidIndex === null ? null : indexToMonth(input.repaidIndex),
    sellOutMonth: input.sellOutIndex === null ? null : indexToMonth(input.sellOutIndex),
    frozenMoneyCost: input.frozenMoneyCost,
    subsidyTotal: input.subsidyTotal,
    bankPlanReceiptsPct: planTotal > 0 ? (sum(planRows, (r) => r.receipts) / planTotal) * 100 : null,
  };
}

function sum<T>(items: T[], pick: (item: T) => number): number {
  return items.reduce((s, item) => s + pick(item), 0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
