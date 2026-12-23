import { z } from "zod";
import type { Assumptions, Levers } from "../engine/types";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "месяц в формате ГГГГ-ММ");
const money = z.number().finite().min(0, "не может быть отрицательным");
const positive = z.number().finite().positive("должно быть больше нуля");
const pct = z.number().finite().min(0).max(100);
const signedPct = z.number().finite().min(-100).max(1000);

export const assumptionsSchema = z
  .object({
    project: z.object({
      name: z.string().trim().min(1, "укажите название").max(120),
      sellableAreaM2: positive,
      unitsCount: z.number().int().positive(),
    }),
    timeline: z.object({
      projectStart: month,
      pfStart: month,
      actualsThrough: month,
      rnvMonth: month,
      disclosureLagMonths: z.number().int().min(0).max(24),
      loanMaturityMonth: month,
    }),
    preProject: z.object({ land: money, design: money, other: money }),
    actuals: z.array(z.object({ month, soldM2: money, revenue: money, spend: money })).max(600),
    sales: z.object({
      currentPricePerM2: positive,
      priceGrowthMonthlyPct: z.number().finite().min(-10).max(10),
      followBankPriceLadder: z.boolean(),
      postRnvPriceChangePct: signedPct,
      paceBeforeRnvM2: money,
      paceAfterRnvM2: money,
      installmentSharePct: pct,
      installmentDownPaymentPct: pct,
      salesCostPct: pct,
      subsidyDealSharePct: pct,
      subsidyPerDeal: money,
      subsidyLimit: money,
      subsidyUsed: money,
    }),
    construction: z.object({
      remainingBudget: money,
      profile: z.enum(["even", "s-curve"]),
      delayCostEscalationPctPerMonth: z.number().finite().min(0).max(10),
      overheadBeforeRnvMonthly: money,
      overheadAfterRnvMonthly: money,
      finishingCost: money,
      finishingMonths: z.number().int().min(1).max(60),
      holdingCostPerM2Month: money,
    }),
    finance: z.object({
      loanLimit: money,
      baseRatePct: pct,
      escrowRatePct: pct,
      minRatePct: pct,
      coverageForMinRatePct: z.number().finite().min(100).max(1000),
      covenantPenaltyPp: z.number().finite().min(0).max(30),
      originationFeePct: pct,
      unusedLimitFeePct: pct,
    }),
    tax: z.object({ profitTaxPct: pct }),
    valuation: z.object({ discountRatePct: pct }),
    covenants: z.object({
      priceBands: z
        .array(z.object({ fromM2: money, toM2: positive, minPricePerM2: money }))
        .max(20),
      priceTolerancePct: pct,
      bankPlanMonthlyReceipts: money,
      bankPlanStartMonth: month,
      bankPlanTolerancePct: pct,
      unsoldAtRnvWarningPct: pct,
    }),
  })
  .superRefine((a, ctx) => {
    const issue = (path: string[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const t = a.timeline;
    if (t.pfStart < t.projectStart) issue(["timeline", "pfStart"], "не раньше начала проекта");
    if (t.rnvMonth <= t.pfStart) issue(["timeline", "rnvMonth"], "позже старта ПФ");
    if (t.actualsThrough < t.projectStart) issue(["timeline", "actualsThrough"], "не раньше начала проекта");
    if (t.projectStart < "2000-01" || t.rnvMonth > "2060-12" || t.actualsThrough > "2060-12") {
      issue(["timeline"], "даты должны быть между 2000 и 2060 годом");
    }
    a.covenants.priceBands.forEach((band, i) => {
      if (band.toM2 <= band.fromM2) issue(["covenants", "priceBands", String(i), "toM2"], "больше начала диапазона");
    });
    if (new Set(a.actuals.map((m) => m.month)).size !== a.actuals.length) {
      issue(["actuals"], "месяцы факта не должны повторяться");
    }
  }) satisfies z.ZodType<Assumptions>;

export const leversSchema = z.object({
  priceChangePct: z.number().finite().min(-90).max(200),
  paceChangePct: z.number().finite().min(-100).max(1000),
  discountPct: z.number().finite().min(0).max(90),
  promoMonths: z.number().int().min(1).max(360).nullable(),
  useElasticity: z.boolean(),
  elasticity: z.number().finite().min(0).max(100),
  promoPaceBoostPct: z.number().finite().min(-100).max(1000),
  constructionCostChangePct: z.number().finite().min(-90).max(500),
  delayMonths: z.number().int().min(0).max(60),
  baseRateChangePp: z.number().finite().min(-50).max(50),
  priceGrowthMonthlyPct: z.number().finite().min(-10).max(10).nullable(),
  installmentSharePct: z.number().finite().min(0).max(100).nullable(),
}) satisfies z.ZodType<Levers>;

export const scenarioInputSchema = z.object({
  name: z.string().trim().min(1, "укажите название").max(80),
  levers: leversSchema,
});

export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".")}: ${i.message}`)
    .join("; ");
}
