import { describe, expect, it } from "vitest";
import {
  BASE_LEVERS,
  findBreakeven,
  irrAnnualPct,
  loanRatePct,
  npvMonthly,
  simulate,
  sliceByBands,
  withPromo,
  type Assumptions,
  type Levers,
  type SimulationResult,
} from "../src/engine";
import { DEMO_PROJECT } from "../src/lib/demo-project";

/** Маленький проект, который считается вручную: 3 месяца стройки и продаж, раскрытие на 4-й. */
function tiny(patch: (a: Assumptions) => void = () => {}): Assumptions {
  const a: Assumptions = structuredClone({
    ...DEMO_PROJECT,
    project: { name: "tiny", sellableAreaM2: 300, unitsCount: 6 },
    timeline: {
      projectStart: "2026-01",
      pfStart: "2026-02",
      actualsThrough: "2026-01",
      rnvMonth: "2026-04",
      disclosureLagMonths: 1,
      loanMaturityMonth: "2026-12",
    },
    preProject: { land: 10e6, design: 0, other: 0 },
    actuals: [],
    sales: {
      ...DEMO_PROJECT.sales,
      currentPricePerM2: 200_000,
      followBankPriceLadder: false,
      paceBeforeRnvM2: 100,
      paceAfterRnvM2: 100,
      salesCostPct: 0,
      subsidyDealSharePct: 0,
      subsidyUsed: 0,
    },
    construction: {
      ...DEMO_PROJECT.construction,
      remainingBudget: 30e6,
      overheadBeforeRnvMonthly: 0,
      overheadAfterRnvMonthly: 0,
      finishingCost: 0,
      finishingMonths: 1,
      holdingCostPerM2Month: 0,
    },
    finance: { ...DEMO_PROJECT.finance, loanLimit: 100e6, baseRatePct: 12, escrowRatePct: 6, minRatePct: 6 },
    tax: { profitTaxPct: 0 },
    covenants: { ...DEMO_PROJECT.covenants, priceBands: [], bankPlanMonthlyReceipts: 0 },
  });
  patch(a);
  return a;
}

const total = (r: SimulationResult, pick: (row: SimulationResult["rows"][number]) => number) =>
  r.rows.reduce((s, row) => s + pick(row), 0);

const levers = (patch: Partial<Levers>): Levers => ({ ...BASE_LEVERS, ...patch });

describe("ставка ПФ от покрытия эскроу", () => {
  const terms = { baseRatePct: 19, escrowRatePct: 5, minRatePct: 3, coverageForMinRatePct: 150 };
  it.each([
    [0, 19],
    [0.5, 12],
    [1, 5],
    [1.25, 4],
    [1.5, 3],
    [3, 3],
  ])("покрытие %s → %s%%", (coverage, rate) => {
    expect(loanRatePct(coverage, terms)).toBeCloseTo(rate, 10);
  });
});

describe("диапазоны цены", () => {
  const bands = [
    { fromM2: 0, toM2: 100, minPricePerM2: 1 },
    { fromM2: 100, toM2: 200, minPricePerM2: 2 },
  ];
  it("делит продажу на границе диапазонов и относит превышение к последнему", () => {
    expect(sliceByBands(50, 200, bands).map((s) => [s.volumeM2, s.band?.minPricePerM2])).toEqual([
      [50, 1],
      [150, 2],
    ]);
  });
});

describe("денежный поток на ручном примере", () => {
  const r = simulate(tiny());

  it("копит эскроу, берёт кредит, капитализирует проценты и гасит при раскрытии", () => {
    expect(r.rows.map((x) => x.month)).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"]);
    expect(r.rows.map((x) => Math.round(x.escrow))).toEqual([0, 20e6, 40e6, 60e6, 0]);
    expect(r.rows.map((x) => x.loanDraw)).toEqual([0, 10e6, 10e6, 10e6, 0]);
    expect(r.rows.map((x) => x.interest)).toEqual([0, 0, 50_000, 100_250, 150_751.25]);
    expect(r.rows[3].debt).toBeCloseTo(30_150_250, 2);
    expect(r.rows[4].escrowRelease).toBe(60e6);
    expect(r.rows[4].repayment).toBeCloseTo(30_301_001.25, 2);
    expect(r.rows[4].debt).toBe(0);
  });

  it("считает фазы и прибыль", () => {
    expect(r.rows.map((x) => x.phase)).toEqual([1, 2, 2, 2, 2]);
    expect(r.metrics.netProfit).toBeCloseTo(60e6 - 10e6 - 30e6 - 301_001.25, 2);
    expect(total(r, (x) => x.equityFlow)).toBeCloseTo(r.metrics.netProfit, 2);
    expect(r.metrics.coverageAtDisclosurePct).toBeCloseTo((60e6 / 30_301_001.25) * 100, 6);
  });

  it("берёт смешанную ставку при неполном покрытии", () => {
    const cheap = simulate(tiny((a) => (a.sales.currentPricePerM2 = 50_000)));
    expect(cheap.rows[2].ratePct).toBeCloseTo(9, 10);
  });

  it("переносит непокрытый долг на продажи после РНВ и гасит его своими средствами в срок", () => {
    const slow = simulate(
      tiny((a) => {
        a.sales.paceBeforeRnvM2 = 10;
        a.sales.paceAfterRnvM2 = 10;
        a.timeline.loanMaturityMonth = "2026-07";
      }),
    );
    expect(slow.metrics.coverageAtDisclosurePct!).toBeLessThan(100);
    expect(slow.metrics.maturityRepaymentFromOwnFunds).toBeGreaterThan(0);
    expect(slow.metrics.debtRepaidMonth).toBe("2026-07");
    expect(slow.signals.map((s) => s.code)).toContain("maturity");
    expect(slow.rows.at(-1)!.phase).toBe(3);
  });

  it("сообщает о превышении лимита кредита и финансирует разницу своими средствами", () => {
    const limited = simulate(tiny((a) => (a.finance.loanLimit = 25e6)));
    expect(limited.metrics.loanDrawnTotal).toBe(25e6);
    expect(limited.metrics.ownTopUpForLoanLimit).toBeCloseTo(5e6, 2);
    expect(limited.signals.map((s) => s.code)).toContain("loan-limit");
  });

  it("начисляет налог на прибыль с раскрытия", () => {
    const taxed = simulate(tiny((a) => (a.tax.profitTaxPct = 25)));
    expect(taxed.metrics.tax).toBeCloseTo(taxed.metrics.profitBeforeTax * 0.25, 2);
    expect(taxed.rows.slice(0, 4).every((x) => x.tax === 0)).toBe(true);
  });

  it("при рассрочке эскроу наполняется медленнее, а сумма поступлений та же", () => {
    const installments = simulate(tiny(), levers({ installmentSharePct: 50 }));
    expect(installments.rows[1].escrow).toBeCloseTo(20e6 * 0.65, 2);
    expect(total(installments, (x) => x.receipts)).toBeCloseTo(60e6, 2);
    expect(installments.metrics.interestTotal).toBeGreaterThanOrEqual(r.metrics.interestTotal);
  });
});

const LEVER_SETS: Partial<Levers>[] = [
  {},
  { discountPct: 5, promoPaceBoostPct: 30 },
  { paceChangePct: -40, delayMonths: 9, constructionCostChangePct: 20 },
  { priceChangePct: -15, baseRateChangePp: 5, installmentSharePct: 60 },
  { priceGrowthMonthlyPct: 1, discountPct: 10, promoMonths: 6, useElasticity: true, elasticity: 3 },
  { paceChangePct: 300 },
];

describe.each(LEVER_SETS)("баланс денег: %o", (patch) => {
  const r = simulate(DEMO_PROJECT, levers(patch));

  it("приход равен расходу", () => {
    const inflow = total(r, (x) => x.receipts + x.loanDraw + x.ownContribution);
    const outflow = total(r, (x) => x.costs.total + x.repayment + x.distribution + x.tax);
    expect(inflow - outflow - r.rows.at(-1)!.escrow).toBeCloseTo(0, 0);
  });

  it("долг погашен полностью, площади проданы, прибыль равна потоку собственника", () => {
    expect(r.rows.at(-1)!.debt).toBe(0);
    expect(total(r, (x) => x.soldM2)).toBeCloseTo(DEMO_PROJECT.project.sellableAreaM2, 4);
    expect(total(r, (x) => x.receipts)).toBeCloseTo(r.metrics.revenueTotal, 0);
    expect(total(r, (x) => x.repayment)).toBeCloseTo(total(r, (x) => x.loanDraw + x.interest), 0);
    expect(total(r, (x) => x.equityFlow)).toBeCloseTo(r.metrics.netProfit, 0);
    expect(r.rows.every((x) => x.debt >= 0 && x.escrow >= 0 && x.unsoldM2 > -1e-6)).toBe(true);
  });
});

describe("рычаги сценариев", () => {
  const base = simulate(DEMO_PROJECT).metrics;
  const run = (patch: Partial<Levers>) => simulate(DEMO_PROJECT, levers(patch)).metrics;

  it("факт не меняется сценарием", () => {
    const actual = (patch: Partial<Levers>) =>
      simulate(DEMO_PROJECT, levers(patch)).rows.filter((x) => x.isActual).map((x) => [x.receipts, x.debt, x.escrow]);
    expect(actual({ discountPct: 10, baseRateChangePp: 5, delayMonths: 6 })).toEqual(actual({}));
  });

  it("скидка снижает выручку, темп снижает проценты", () => {
    expect(run({ discountPct: 5 }).revenueTotal).toBeLessThan(base.revenueTotal);
    expect(run({ paceChangePct: 30 }).interestTotal).toBeLessThan(base.interestTotal);
  });

  it("ставка, стоимость стройки и задержка ухудшают прибыль", () => {
    expect(run({ baseRateChangePp: 3 }).interestTotal).toBeGreaterThan(base.interestTotal);
    expect(run({ constructionCostChangePct: 10 }).netProfit).toBeLessThan(base.netProfit);
    const delayed = run({ delayMonths: 6 });
    expect(delayed.netProfit).toBeLessThan(base.netProfit);
    expect(delayed.disclosureMonth).toBe("2029-10");
  });

  it("эластичность переводится в прирост темпа", () => {
    expect(run({ discountPct: 5, useElasticity: true, elasticity: 6 })).toEqual(
      run({ discountPct: 5, promoPaceBoostPct: 30 }),
    );
  });

  it("скидка нарушает ковенант по цене", () => {
    const bands = simulate(DEMO_PROJECT, levers({ discountPct: 7 })).priceBands;
    expect(bands.some((b) => b.status === "violation")).toBe(true);
    expect(simulate(DEMO_PROJECT).priceBands.every((b) => b.status === "ok")).toBe(true);
  });

  it("надбавка к ставке за нарушение ковенанта увеличивает проценты", () => {
    const penalised = { ...DEMO_PROJECT, finance: { ...DEMO_PROJECT.finance, covenantPenaltyPp: 2 } };
    const discounted = levers({ discountPct: 7 });
    expect(simulate(penalised, discounted).metrics.interestTotal).toBeGreaterThan(
      simulate(DEMO_PROJECT, discounted).metrics.interestTotal,
    );
  });

  it("нулевой темп не зацикливает расчёт", () => {
    const stuck = simulate(DEMO_PROJECT, levers({ paceChangePct: -100 }));
    expect(stuck.metrics.sellOutMonth).toBeNull();
    expect(stuck.signals.map((s) => s.code)).toContain("not-sold");
  });
});

describe("обратная задача: окупаемость скидки", () => {
  it.each(["netProfit", "npv"] as const)("находит минимальный прирост темпа (%s)", (criterion) => {
    const result = findBreakeven(DEMO_PROJECT, BASE_LEVERS, 3, criterion);
    const at = (boost: number) => simulate(DEMO_PROJECT, withPromo(BASE_LEVERS, 3, boost)).metrics[criterion];
    expect(result.requiredBoostPct).not.toBeNull();
    expect(at(result.requiredBoostPct!)).toBeGreaterThanOrEqual(result.target - 1);
    expect(at(result.requiredBoostPct! - 0.2)).toBeLessThan(result.target - 1);
    expect(result.requiredElasticity).toBeCloseTo(result.requiredBoostPct! / 3, 10);
  });

  it("без скидки ускорение не требуется", () => {
    expect(findBreakeven(DEMO_PROJECT, BASE_LEVERS, 0, "netProfit").requiredBoostPct).toBe(0);
  });

  it("честно сообщает, что большая скидка не окупается", () => {
    const result = findBreakeven(DEMO_PROJECT, BASE_LEVERS, 15, "netProfit");
    expect(result.requiredBoostPct).toBeNull();
    expect(result.bestValue).toBeLessThan(result.target);
  });
});

describe("NPV и IRR", () => {
  it("согласованы между собой", () => {
    const flows = [-100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 120];
    expect(irrAnnualPct(flows)).toBeCloseTo(20, 6);
    expect(npvMonthly(flows, 20)).toBeCloseTo(0, 6);
    expect(irrAnnualPct([10, 20])).toBeNull();
  });
});
