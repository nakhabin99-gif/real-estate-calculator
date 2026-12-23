/** Описание всех редактируемых допущений для страницы «Допущения». */
export interface Field {
  path: string;
  label: string;
  type?: "number" | "month" | "text" | "boolean" | "profile";
  unit?: string;
  /** Во сколько раз значение в модели больше значения в поле (1e6 для «млн ₽») */
  scale?: number;
  hint?: string;
}

export interface FieldGroup {
  title: string;
  description?: string;
  fields: Field[];
}

const MLN = 1e6;
const THOUSAND = 1e3;

export const FIELD_GROUPS: FieldGroup[] = [
  {
    title: "Проект",
    fields: [
      { path: "project.name", label: "Название", type: "text" },
      { path: "project.sellableAreaM2", label: "Продаваемая площадь", unit: "м²" },
      { path: "project.unitsCount", label: "Количество лотов", unit: "шт." },
    ],
  },
  {
    title: "Сроки и фазы",
    description: "Фаза 1 — до старта ПФ, фаза 2 — до раскрытия эскроу и погашения долга, фаза 3 — продажа остатков.",
    fields: [
      { path: "timeline.projectStart", label: "Начало проекта (фаза 1)", type: "month" },
      { path: "timeline.pfStart", label: "Старт ПФ (фаза 2)", type: "month" },
      { path: "timeline.actualsThrough", label: "Факт внесён по месяц", type: "month", hint: "Прогноз начинается со следующего месяца" },
      { path: "timeline.rnvMonth", label: "Получение РНВ", type: "month" },
      { path: "timeline.disclosureLagMonths", label: "Раскрытие эскроу после РНВ", unit: "мес." },
      { path: "timeline.loanMaturityMonth", label: "Срок погашения кредита", type: "month" },
    ],
  },
  {
    title: "Фаза 1: собственные средства",
    description: "Распределяются равными долями по месяцам до старта ПФ.",
    fields: [
      { path: "preProject.land", label: "Земельный участок", unit: "млн ₽", scale: MLN },
      { path: "preProject.design", label: "Проектирование и изыскания", unit: "млн ₽", scale: MLN },
      { path: "preProject.other", label: "ФОТ и прочее", unit: "млн ₽", scale: MLN },
    ],
  },
  {
    title: "Продажи и цена",
    fields: [
      { path: "sales.currentPricePerM2", label: "Текущая цена для новых сделок", unit: "₽/м²" },
      { path: "sales.priceGrowthMonthlyPct", label: "Индексация цены до РНВ", unit: "% в мес." },
      {
        path: "sales.followBankPriceLadder",
        label: "Цена не ниже плана банка по диапазонам объёма",
        type: "boolean",
        hint: "Прогнозная цена = максимум из индексированной цены и минимума диапазона",
      },
      { path: "sales.postRnvPriceChangePct", label: "Изменение цены после РНВ", unit: "%" },
      { path: "sales.paceBeforeRnvM2", label: "Темп продаж до РНВ", unit: "м²/мес." },
      { path: "sales.paceAfterRnvM2", label: "Темп продаж после РНВ", unit: "м²/мес." },
      { path: "sales.installmentSharePct", label: "Доля продаж в рассрочку", unit: "%" },
      { path: "sales.installmentDownPaymentPct", label: "Первый взнос при рассрочке", unit: "%", hint: "Остаток — равными частями до РНВ" },
    ],
  },
  {
    title: "Затраты на сделки",
    fields: [
      { path: "sales.salesCostPct", label: "Комиссии и маркетинг", unit: "% выручки" },
      { path: "sales.subsidyDealSharePct", label: "Доля сделок с ипотечной субсидией", unit: "%" },
      { path: "sales.subsidyPerDeal", label: "Субсидия на сделку", unit: "тыс ₽", scale: THOUSAND },
      { path: "sales.subsidyLimit", label: "Лимит субсидий", unit: "млн ₽", scale: MLN },
      { path: "sales.subsidyUsed", label: "Использовано на дату факта", unit: "млн ₽", scale: MLN },
    ],
  },
  {
    title: "Строительство и расходы",
    fields: [
      { path: "construction.remainingBudget", label: "Остаток бюджета СМР после даты факта", unit: "млн ₽", scale: MLN },
      { path: "construction.profile", label: "Распределение СМР до РНВ", type: "profile" },
      { path: "construction.delayCostEscalationPctPerMonth", label: "Удорожание остатка СМР за месяц задержки", unit: "%" },
      { path: "construction.overheadBeforeRnvMonthly", label: "Накладные расходы до РНВ", unit: "млн ₽/мес.", scale: MLN },
      { path: "construction.overheadAfterRnvMonthly", label: "Накладные расходы после РНВ", unit: "млн ₽/мес.", scale: MLN },
      { path: "construction.finishingCost", label: "Доделки после РНВ", unit: "млн ₽", scale: MLN },
      { path: "construction.finishingMonths", label: "Срок доделок", unit: "мес." },
      { path: "construction.holdingCostPerM2Month", label: "Содержание непроданных площадей", unit: "₽/м²/мес." },
    ],
  },
  {
    title: "Проектное финансирование",
    fields: [
      { path: "finance.loanLimit", label: "Лимит кредита (тело)", unit: "млн ₽", scale: MLN },
      { path: "finance.baseRatePct", label: "Базовая ставка (непокрытая часть долга)", unit: "% год." },
      { path: "finance.escrowRatePct", label: "Ставка при покрытии эскроу 100%", unit: "% год." },
      { path: "finance.minRatePct", label: "Минимальная ставка", unit: "% год." },
      { path: "finance.coverageForMinRatePct", label: "Покрытие для минимальной ставки", unit: "%" },
      { path: "finance.covenantPenaltyPp", label: "Надбавка при нарушении ковенанта по цене", unit: "п.п." },
      { path: "finance.originationFeePct", label: "Комиссия за выдачу", unit: "% лимита" },
      { path: "finance.unusedLimitFeePct", label: "Плата за неиспользованный лимит", unit: "% год." },
    ],
  },
  {
    title: "Налог, оценка и контроль банка",
    fields: [
      { path: "tax.profitTaxPct", label: "Налог на прибыль", unit: "%" },
      { path: "valuation.discountRatePct", label: "Стоимость денег собственника (для NPV)", unit: "% год." },
      { path: "covenants.priceTolerancePct", label: "Отклонение цены, при котором «внимание», а не «нарушение»", unit: "%" },
      { path: "covenants.bankPlanMonthlyReceipts", label: "Поступления по банковской модели", unit: "млн ₽/мес.", scale: MLN },
      { path: "covenants.bankPlanStartMonth", label: "Банковская модель: с месяца", type: "month" },
      { path: "covenants.bankPlanTolerancePct", label: "Допустимое отставание от банковской модели", unit: "%" },
      { path: "covenants.unsoldAtRnvWarningPct", label: "Сигнал, если на РНВ не продано больше", unit: "%" },
    ],
  },
];
