export type CostProfile = "even" | "s-curve";

export interface ActualMonth {
  month: string;
  soldM2: number;
  /** Поступления от продаж за месяц, ₽ */
  revenue: number;
  /** Фактические расходы за месяц (выборка ПФ или собственные средства), ₽ */
  spend: number;
}

export interface PriceBand {
  fromM2: number;
  toM2: number;
  minPricePerM2: number;
}

export interface Assumptions {
  project: {
    name: string;
    sellableAreaM2: number;
    unitsCount: number;
  };
  timeline: {
    projectStart: string;
    pfStart: string;
    actualsThrough: string;
    rnvMonth: string;
    disclosureLagMonths: number;
    loanMaturityMonth: string;
  };
  preProject: {
    land: number;
    design: number;
    other: number;
  };
  actuals: ActualMonth[];
  sales: {
    currentPricePerM2: number;
    priceGrowthMonthlyPct: number;
    followBankPriceLadder: boolean;
    postRnvPriceChangePct: number;
    paceBeforeRnvM2: number;
    paceAfterRnvM2: number;
    installmentSharePct: number;
    installmentDownPaymentPct: number;
    salesCostPct: number;
    subsidyDealSharePct: number;
    subsidyPerDeal: number;
    subsidyLimit: number;
    subsidyUsed: number;
  };
  construction: {
    remainingBudget: number;
    profile: CostProfile;
    delayCostEscalationPctPerMonth: number;
    overheadBeforeRnvMonthly: number;
    overheadAfterRnvMonthly: number;
    finishingCost: number;
    finishingMonths: number;
    holdingCostPerM2Month: number;
  };
  finance: {
    loanLimit: number;
    baseRatePct: number;
    escrowRatePct: number;
    minRatePct: number;
    coverageForMinRatePct: number;
    covenantPenaltyPp: number;
    originationFeePct: number;
    unusedLimitFeePct: number;
  };
  tax: {
    profitTaxPct: number;
  };
  valuation: {
    discountRatePct: number;
  };
  covenants: {
    priceBands: PriceBand[];
    priceTolerancePct: number;
    bankPlanMonthlyReceipts: number;
    bankPlanStartMonth: string;
    bankPlanTolerancePct: number;
    unsoldAtRnvWarningPct: number;
  };
}

/** Рычаги сценария. Все нули/null — базовый сценарий. */
export interface Levers {
  priceChangePct: number;
  paceChangePct: number;
  discountPct: number;
  /** Срок действия скидки (и ускорения от неё) в прогнозных месяцах; null — до конца продаж */
  promoMonths: number | null;
  useElasticity: boolean;
  /** Прирост темпа, % на 1% скидки (вводится вручную) */
  elasticity: number;
  /** Прирост темпа от скидки, заданный напрямую (если эластичность не используется) */
  promoPaceBoostPct: number;
  constructionCostChangePct: number;
  delayMonths: number;
  baseRateChangePp: number;
  priceGrowthMonthlyPct: number | null;
  installmentSharePct: number | null;
}

export const BASE_LEVERS: Levers = {
  priceChangePct: 0,
  paceChangePct: 0,
  discountPct: 0,
  promoMonths: null,
  useElasticity: false,
  elasticity: 0,
  promoPaceBoostPct: 0,
  constructionCostChangePct: 0,
  delayMonths: 0,
  baseRateChangePp: 0,
  priceGrowthMonthlyPct: null,
  installmentSharePct: null,
};

export type Phase = 1 | 2 | 3;

export interface MonthRow {
  month: string;
  isActual: boolean;
  phase: Phase;
  soldM2: number;
  unsoldM2: number;
  pricePerM2: number | null;
  /** Стоимость заключённых договоров */
  salesValue: number;
  /** Деньги покупателей, поступившие в месяце (на эскроу или на расчётный счёт) */
  receipts: number;
  costs: {
    preProject: number;
    construction: number;
    overhead: number;
    salesCosts: number;
    subsidies: number;
    finishing: number;
    holding: number;
    fees: number;
    total: number;
  };
  loanDraw: number;
  interest: number;
  ratePct: number;
  repayment: number;
  debt: number;
  escrow: number;
  /** Эскроу / долг на конец месяца, % */
  coveragePct: number | null;
  escrowRelease: number;
  tax: number;
  ownContribution: number;
  distribution: number;
  equityFlow: number;
  cumulativeEquityFlow: number;
}

export type CovenantStatus = "ok" | "warning" | "violation" | "nodata";

export interface PriceBandResult extends PriceBand {
  volumeSoldM2: number;
  actualVolumeM2: number;
  actualAvgPrice: number | null;
  avgPrice: number | null;
  deviationPct: number | null;
  status: CovenantStatus;
}

export interface Signal {
  severity: "critical" | "warning" | "info";
  code: string;
  title: string;
  detail: string;
}

export interface PhaseSummary {
  phase: Phase;
  from: string | null;
  to: string | null;
  income: number;
  expenses: number;
  result: number;
  cumulativeResult: number;
}

export interface Metrics {
  revenueTotal: number;
  avgPricePerM2: number;
  forecastAvgPricePerM2: number | null;
  constructionTotal: number;
  costsTotal: number;
  interestTotal: number;
  interestForecast: number;
  weightedRatePct: number;
  profitBeforeTax: number;
  tax: number;
  netProfit: number;
  marginPct: number;
  peakOwnFunds: number;
  roePct: number | null;
  irrPct: number | null;
  npv: number;
  loanDrawnTotal: number;
  peakDebt: number;
  ownTopUpForLoanLimit: number;
  maturityRepaymentFromOwnFunds: number;
  escrowAtDisclosure: number;
  debtAtDisclosure: number;
  coverageAtDisclosurePct: number | null;
  currentCoveragePct: number | null;
  minForecastCoveragePct: number | null;
  soldBeforeRnvPct: number;
  rnvMonth: string;
  disclosureMonth: string;
  debtRepaidMonth: string | null;
  sellOutMonth: string | null;
  frozenMoneyCost: number;
  subsidyTotal: number;
  bankPlanReceiptsPct: number | null;
}

export interface SimulationResult {
  rows: MonthRow[];
  metrics: Metrics;
  priceBands: PriceBandResult[];
  phases: PhaseSummary[];
  signals: Signal[];
}
