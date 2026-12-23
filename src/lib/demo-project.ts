import type { ActualMonth, Assumptions } from "../engine/types";

/**
 * Вымышленный демонстрационный проект. Реальные данные не коммитятся: положите их
 * в data/project.local.json (см. README) — при первом запуске загрузится он.
 */

const SALES: [string, number, number][] = [
  ["2025-10", 340, 61.9],
  ["2025-11", 380, 69.4],
  ["2025-12", 600, 110.4],
  ["2026-01", 270, 49.7],
  ["2026-02", 230, 42.6],
  ["2026-03", 200, 37.0],
  ["2026-04", 390, 72.5],
  ["2026-05", 380, 70.7],
  ["2026-06", 540, 101.0],
  ["2026-07", 470, 87.9],
  ["2026-08", 500, 94.0],
  ["2026-09", 460, 86.5],
  ["2026-10", 500, 94.5],
  ["2026-11", 470, 89.3],
  ["2026-12", 470, 89.8],
];

const SPEND_MLN: [string, number[]][] = [
  ["2023", [8, 2, 12]],
  ["2024", [0, 3, 3, 3, 6, 8, 10, 12, 14, 16, 18, 20]],
  ["2025", [20, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40]],
  ["2026", [55, 58, 60, 65, 68, 70, 72, 75, 78, 80, 82, 82]],
];

function demoActuals(): ActualMonth[] {
  const sales = new Map(SALES.map(([month, soldM2, mln]) => [month, { soldM2, revenue: mln * 1e6 }]));
  return SPEND_MLN.flatMap(([year, values]) => {
    const firstMonth = 13 - values.length;
    return values.map((spend, i) => {
      const month = `${year}-${String(firstMonth + i).padStart(2, "0")}`;
      return { month, soldM2: 0, revenue: 0, ...sales.get(month), spend: spend * 1e6 };
    });
  });
}

export const DEMO_PROJECT: Assumptions = {
  project: {
    name: "Демо-проект, дом 3",
    sellableAreaM2: 20000,
    unitsCount: 380,
  },
  timeline: {
    projectStart: "2022-10",
    pfStart: "2023-10",
    actualsThrough: "2026-12",
    rnvMonth: "2029-03",
    disclosureLagMonths: 1,
    loanMaturityMonth: "2029-09",
  },
  preProject: {
    land: 230e6,
    design: 70e6,
    other: 30e6,
  },
  actuals: demoActuals(),
  sales: {
    currentPricePerM2: 188000,
    priceGrowthMonthlyPct: 0,
    followBankPriceLadder: true,
    postRnvPriceChangePct: 0,
    paceBeforeRnvM2: 400,
    paceAfterRnvM2: 300,
    installmentSharePct: 0,
    installmentDownPaymentPct: 30,
    salesCostPct: 4,
    subsidyDealSharePct: 8,
    subsidyPerDeal: 600e3,
    subsidyLimit: 40e6,
    subsidyUsed: 12e6,
  },
  construction: {
    remainingBudget: 1350e6,
    profile: "even",
    delayCostEscalationPctPerMonth: 0.5,
    overheadBeforeRnvMonthly: 4e6,
    overheadAfterRnvMonthly: 1.5e6,
    finishingCost: 40e6,
    finishingMonths: 6,
    holdingCostPerM2Month: 150,
  },
  finance: {
    loanLimit: 3000e6,
    baseRatePct: 19,
    escrowRatePct: 4.5,
    minRatePct: 3,
    coverageForMinRatePct: 150,
    covenantPenaltyPp: 0,
    originationFeePct: 0,
    unusedLimitFeePct: 0,
  },
  tax: {
    profitTaxPct: 25,
  },
  valuation: {
    discountRatePct: 20,
  },
  covenants: {
    priceBands: [
      { fromM2: 0, toM2: 10000, minPricePerM2: 172000 },
      { fromM2: 10000, toM2: 14000, minPricePerM2: 205000 },
      { fromM2: 14000, toM2: 15000, minPricePerM2: 218000 },
      { fromM2: 15000, toM2: 20000, minPricePerM2: 220000 },
    ],
    priceTolerancePct: 3,
    bankPlanMonthlyReceipts: 95e6,
    bankPlanStartMonth: "2027-01",
    bankPlanTolerancePct: 5,
    unsoldAtRnvWarningPct: 15,
  },
};
