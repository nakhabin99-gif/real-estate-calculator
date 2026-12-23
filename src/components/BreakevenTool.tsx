"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { boostCurve, findBreakeven, MAX_BOOST_PCT, withPromo, type BreakevenCriterion } from "../engine/breakeven";
import { simulate } from "../engine/simulate";
import { BASE_LEVERS, type Assumptions, type Levers } from "../engine/types";
import { money, month, num, signed } from "../lib/format";
import type { SavedScenario } from "../server/scenarios";
import { Chart } from "./charts";
import { NumberInput, Slider } from "./Controls";
import { Card, Kpi, PageHeader } from "./ui";

const TABLE_DISCOUNTS = [2, 3, 5, 7, 10];
const CRITERIA: Record<BreakevenCriterion, string> = {
  netProfit: "чистая прибыль проекта",
  npv: "NPV будущих потоков собственника",
};

export function BreakevenTool({ assumptions, scenarios }: { assumptions: Assumptions; scenarios: SavedScenario[] }) {
  const [discountPct, setDiscount] = useState(5);
  const [testBoost, setTestBoost] = useState(30);
  const [elasticity, setElasticity] = useState(0);
  const [promoMonths, setPromoMonths] = useState<number | null>(null);
  const [criterion, setCriterion] = useState<BreakevenCriterion>("netProfit");
  const [baseId, setBaseId] = useState<number | "base">("base");

  const baseLevers: Levers = useMemo(() => {
    const scenario = scenarios.find((s) => s.id === baseId);
    return { ...(scenario?.levers ?? BASE_LEVERS), discountPct: 0, promoPaceBoostPct: 0, useElasticity: false, promoMonths };
  }, [scenarios, baseId, promoMonths]);

  const input = useDeferredValue(useMemo(() => ({ discountPct, criterion, baseLevers }), [discountPct, criterion, baseLevers]));
  const { result, table, curve, reference } = useMemo(() => {
    const result = findBreakeven(assumptions, input.baseLevers, input.discountPct, input.criterion);
    const maxBoost =
      result.requiredBoostPct === null
        ? MAX_BOOST_PCT
        : Math.min(MAX_BOOST_PCT, Math.max(100, Math.ceil((result.requiredBoostPct * 1.3) / 20) * 20));
    return {
      result,
      reference: simulate(assumptions, withPromo(input.baseLevers, 0, 0)).metrics,
      curve: boostCurve(assumptions, input.baseLevers, input.discountPct, input.criterion, maxBoost).map((p) => ({
        boost: p.boostPct,
        value: p.value,
        target: result.target,
      })),
      table: TABLE_DISCOUNTS.map((d) => ({
        discount: d,
        profit: findBreakeven(assumptions, input.baseLevers, d, "netProfit"),
        npv: findBreakeven(assumptions, input.baseLevers, d, "npv"),
      })),
    };
  }, [assumptions, input]);

  const tested = useMemo(
    () => simulate(assumptions, withPromo(baseLevers, discountPct, testBoost)).metrics,
    [assumptions, baseLevers, discountPct, testBoost],
  );
  const profitDiff = tested.netProfit - reference.netProfit;
  const npvDiff = tested.npv - reference.npv;
  const elasticBoost = elasticity * discountPct;

  return (
    <>
      <PageHeader
        title="Окупаемость скидки"
        subtitle="Обратная задача: на сколько должен вырасти темп продаж, чтобы скидка окупилась"
      />
      <div className="lab">
        <div className="levers card">
          <h2>Условия</h2>
          <Slider label="Скидка" unit="%" value={discountPct} min={0.5} max={20} step={0.5} onChange={setDiscount} />
          <Slider label="Проверить прирост темпа" unit="%" value={testBoost} min={0} max={200} onChange={setTestBoost} />
          <Slider label="Эластичность спроса (ваша оценка)" unit="" value={elasticity} min={0} max={20} step={0.1} onChange={setElasticity} hint="% прироста темпа на 1% скидки. 0 — не задана." />
          <label className="inline">
            Критерий
            <select value={criterion} onChange={(e) => setCriterion(e.target.value as BreakevenCriterion)}>
              <option value="netProfit">Чистая прибыль</option>
              <option value="npv">NPV (с учётом стоимости денег)</option>
            </select>
          </label>
          <label className="inline">
            База сравнения
            <select value={baseId} onChange={(e) => setBaseId(e.target.value === "base" ? "base" : Number(e.target.value))}>
              <option value="base">Базовый сценарий</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="inline">
            Срок действия скидки
            <select value={promoMonths === null ? "all" : "n"} onChange={(e) => setPromoMonths(e.target.value === "all" ? null : 12)}>
              <option value="all">до конца продаж</option>
              <option value="n">ограничен</option>
            </select>
            {promoMonths !== null && (
              <>
                <NumberInput value={promoMonths} min={1} max={120} onChange={(v) => setPromoMonths(Math.round(v))} ariaLabel="Срок скидки, мес." />
                мес.
              </>
            )}
          </label>
        </div>

        <div className="results">
          <Card className="verdict">
            <p className="muted">
              Скидка {num(input.discountPct, 1)}% · критерий: {CRITERIA[input.criterion]}
            </p>
            {result.requiredBoostPct !== null ? (
              <p className="verdict-main" data-testid="required-boost">
                Окупается при росте темпа продаж <b>не менее чем на {num(result.requiredBoostPct, 1)}%</b>
              </p>
            ) : (
              <p className="verdict-main bad" data-testid="required-boost">
                <b>Не окупается</b> даже при росте темпа на {MAX_BOOST_PCT}%: результат всё ещё ниже на{" "}
                {money(result.target - result.bestValue)}
              </p>
            )}
            {result.requiredElasticity !== null && (
              <p>
                Для этого нужна эластичность спроса не ниже <b>{num(result.requiredElasticity, 1)}</b>.
                {elasticity > 0 &&
                  (elasticBoost >= result.requiredBoostPct!
                    ? ` При вашей оценке ${num(elasticity, 1)} темп вырастет на ${num(elasticBoost, 1)}% — скидка окупается.`
                    : ` При вашей оценке ${num(elasticity, 1)} темп вырастет только на ${num(elasticBoost, 1)}% — скидка не окупается.`)}
              </p>
            )}
          </Card>

          <Card title={`Проверка: скидка ${num(discountPct, 1)}% и темп +${num(testBoost)}%`}>
            <div className="kpi-grid four">
              <Kpi label="Чистая прибыль" value={money(tested.netProfit)} delta={signed(profitDiff, money)} tone={profitDiff >= 0 ? "good" : "bad"} note={`без скидки ${money(reference.netProfit)}`} />
              <Kpi label="NPV будущих потоков" value={money(tested.npv)} delta={signed(npvDiff, money)} tone={npvDiff >= 0 ? "good" : "bad"} note={`без скидки ${money(reference.npv)}`} />
              <Kpi label="Выручка" value={money(tested.revenueTotal)} delta={signed(tested.revenueTotal - reference.revenueTotal, money)} tone={tested.revenueTotal >= reference.revenueTotal ? "good" : "bad"} />
              <Kpi label="Проценты по ПФ" value={money(tested.interestTotal)} delta={signed(tested.interestTotal - reference.interestTotal, money)} tone={tested.interestTotal <= reference.interestTotal ? "good" : "bad"} note={`всё продано ${month(tested.sellOutMonth)} (без скидки ${month(reference.sellOutMonth)})`} />
            </div>
            <p className={`signal ${profitDiff >= 0 ? "info" : "warning"}`} data-testid="check-verdict">
              {profitDiff >= 0 ? "По прибыли скидка окупается" : `По прибыли не окупается: ${money(-profitDiff)} потерь`}
              {"; "}
              {npvDiff >= 0 ? "по NPV окупается." : `по NPV не окупается: ${money(-npvDiff)}.`}
            </p>
          </Card>

          <Card title={`Как меняется ${input.criterion === "npv" ? "NPV" : "прибыль"} в зависимости от прироста темпа`} note={`Скидка ${num(input.discountPct, 1)}%. Горизонтальная линия — уровень без скидки.`}>
            <Chart
              data={curve}
              xKey="boost"
              xUnit="boost"
              series={[
                { key: "value", label: "Со скидкой", color: "#4f6bed" },
                { key: "target", label: "Без скидки", color: "#e8a33d", dashed: true },
              ]}
            />
          </Card>

          <Card title="Минимальный прирост темпа для разных скидок">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Скидка</th>
                    <th>По прибыли</th>
                    <th>По NPV</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((row) => (
                    <tr key={row.discount}>
                      <td>{row.discount}%</td>
                      {[row.profit, row.npv].map((r) => (
                        <td key={r.criterion}>{r.requiredBoostPct === null ? `не окупается (до +${MAX_BOOST_PCT}%)` : `+${num(r.requiredBoostPct, 1)}%`}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">
              Выгода от ускорения — меньше процентов по ПФ (эскроу наполняется быстрее) и меньше остатков после РНВ. Деньги на эскроу
              недоступны до раскрытия, поэтому ускорение продаж до РНВ само по себе не приносит их раньше.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
