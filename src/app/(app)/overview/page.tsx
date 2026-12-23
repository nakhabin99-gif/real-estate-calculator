import { Chart } from "../../../components/charts";
import { Card, Kpi, PageHeader, PriceBands, Signals } from "../../../components/ui";
import { sliceByBands } from "../../../engine/pricing";
import { simulate } from "../../../engine/simulate";
import type { MonthRow, PriceBand } from "../../../engine/types";
import { money, month, num, percent } from "../../../lib/format";
import { loadPageData } from "../../../server/page-data";

const PHASES = {
  1: { title: "Предпроектные работы", note: "Собственные средства, до старта ПФ" },
  2: { title: "Проектное финансирование", note: "До раскрытия эскроу и погашения долга" },
  3: { title: "Достройка и продажа остатков", note: "После РНВ и исполнения обязательств" },
} as const;

export default async function OverviewPage() {
  const { assumptions: a } = await loadPageData();
  const { rows, metrics, priceBands, phases, signals } = simulate(a);
  const asOfRows = rows.filter((r) => r.isActual);
  const now = asOfRows.at(-1);
  const drawn = asOfRows.reduce((s, r) => s + r.loanDraw, 0);
  const interestToDate = asOfRows.reduce((s, r) => s + r.interest, 0);
  const soldToDate = asOfRows.reduce((s, r) => s + r.soldM2, 0);
  const receiptsToDate = asOfRows.reduce((s, r) => s + r.receipts, 0);
  const asOf = a.timeline.actualsThrough;
  const debtNow = now?.debt ?? 0;
  const perM2 = (v: number) => `${num(v / a.project.sellableAreaM2 / 1000, 1)} тыс ₽/м²`;

  return (
    <>
      <PageHeader title="Обзор проекта" subtitle={`${a.project.name} · базовый сценарий · факт по ${month(asOf)}`} />

      <div className="kpi-grid four">
        <Kpi label="Выборка кредита" value={money(drawn)} note={`${percent(a.finance.loanLimit ? (drawn / a.finance.loanLimit) * 100 : null, 0)} от лимита ${money(a.finance.loanLimit)}`} />
        <Kpi label="Долг по ПФ с процентами" value={money(debtNow)} note={perM2(debtNow)} />
        <Kpi label="Проценты накопительно" value={money(interestToDate)} note={`${perM2(interestToDate)} · расчётные`} />
        <Kpi label="Покрытие эскроу сейчас" value={percent(metrics.currentCoveragePct, 0)} note={`ставка ${percent(now?.ratePct ?? null)}`} />
        <Kpi label="Продано" value={`${num(soldToDate)} м²`} note={`${percent((soldToDate / a.project.sellableAreaM2) * 100, 0)} площади · ${money(receiptsToDate)}`} />
        <Kpi label="Прогноз чистой прибыли" value={money(metrics.netProfit)} note={`маржа ${percent(metrics.marginPct)} · ROE ${percent(metrics.roePct, 0)}`} />
        <Kpi label="РНВ / погашение долга" value={`${month(metrics.rnvMonth)} / ${month(metrics.debtRepaidMonth)}`} note={`срок кредита ${month(a.timeline.loanMaturityMonth)}`} />
        <Kpi label="Ипотечные субсидии" value={money(a.sales.subsidyUsed)} note={`из ${money(a.sales.subsidyLimit)} · прогноз всего ${money(metrics.subsidyTotal)}`} />
      </div>

      <Card title="Антикризисные сигналы">
        <Signals signals={signals} />
      </Card>

      <Card title="Три фазы проекта" note="Доходы — деньги покупателей за период; расходы — затраты, проценты и налог">
        <div className="phases">
          {phases.map((p) => (
            <div key={p.phase} className={`phase ${now?.phase === p.phase ? "current" : ""}`}>
              <div className="phase-head">
                <span>Фаза {p.phase}</span>
                {now?.phase === p.phase && <span className="badge ok">Сейчас</span>}
              </div>
              <h3>{PHASES[p.phase].title}</h3>
              <p className="muted small">
                {PHASES[p.phase].note}
                <br />
                {p.from ? `${month(p.from)} – ${month(p.to)}` : "не наступает"}
              </p>
              <dl>
                <div>
                  <dt>Доходы</dt>
                  <dd>{money(p.income)}</dd>
                </div>
                <div>
                  <dt>Расходы</dt>
                  <dd>{money(p.expenses)}</dd>
                </div>
                <div>
                  <dt>Результат фазы</dt>
                  <dd className={p.result < 0 ? "bad" : "good"}>{money(p.result)}</dd>
                </div>
                <div>
                  <dt>Нарастающим итогом</dt>
                  <dd>{money(p.cumulativeResult)}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
        <p className="muted small">Стоимость денег, замороженных в остатках после РНВ: {money(metrics.frozenMoneyCost)} (ставка {percent(a.valuation.discountRatePct, 0)}; в прибыль не вычитается).</p>
      </Card>

      <Card title="Ковенанты банка: цена реализации м² по диапазонам" note="Диапазоны объёма из кредитного договора (редактируются в «Допущениях»)">
        <PriceBands bands={priceBands} actualsThrough={asOf} />
      </Card>

      <Card title="Цена м² по накопленным продажам" note="Средневзвешенная цена всех сделок против средневзвешенной по минимумам банка на тот же объём">
        <Chart data={priceByVolume(rows, a.covenants.priceBands)} unit="price" xKey="volume" xUnit="m2" series={[
          { key: "bank", label: "План банка (средневзв.)", color: "#f0a33e", dashed: true },
          { key: "fact", label: "Факт (средневзв.)", color: "#4f6bed" },
          { key: "forecast", label: "Прогноз (средневзв.)", color: "#9fb0f5", dashed: true },
        ]} />
      </Card>

      <Card title="Поступления от продаж по месяцам">
        <Chart
          data={rows.filter((r) => r.receipts > 0).map((r) => ({ month: r.month, [r.isActual ? "fact" : "forecast"]: r.receipts }))}
          series={[
            { key: "fact", label: "Факт", color: "#4f6bed", type: "bar", stack: "r" },
            { key: "forecast", label: "Прогноз", color: "#aab2c2", type: "bar", stack: "r" },
          ]}
        />
      </Card>
    </>
  );
}

/** План банка на тот же объём — средневзвешенная из минимумов диапазонов, чтобы сравнивать средние со средними. */
function priceByVolume(rows: MonthRow[], bands: PriceBand[]) {
  let volume = 0;
  let value = 0;
  const points: Record<string, number>[] = [];
  for (const r of rows) {
    if (r.soldM2 <= 0) continue;
    volume += r.soldM2;
    value += r.salesValue;
    const plan = sliceByBands(0, volume, bands).reduce((s, x) => s + x.volumeM2 * (x.band?.minPricePerM2 ?? 0), 0);
    const average = value / volume;
    const point: Record<string, number> = { volume: Math.round(volume) };
    if (plan > 0) point.bank = plan / volume;
    if (r.isActual) point.fact = average;
    else point.forecast = average;
    points.push(point);
  }
  return points;
}
