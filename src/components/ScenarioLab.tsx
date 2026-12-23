"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { promoPaceBoostPct, simulate } from "../engine/simulate";
import { BASE_LEVERS, type Assumptions, type Levers, type SimulationResult } from "../engine/types";
import { money, month, num } from "../lib/format";
import { formatMetric, metricDelta, SCENARIO_METRICS } from "../lib/scenario-metrics";
import type { SavedScenario } from "../server/scenarios";
import { Chart } from "./charts";
import { NumberInput, Slider } from "./Controls";
import { Card, Kpi, PageHeader, PriceBands, Signals } from "./ui";

const HEADLINE = 4;

export function ScenarioLab({ assumptions, scenarios }: { assumptions: Assumptions; scenarios: SavedScenario[] }) {
  const router = useRouter();
  const [levers, setLevers] = useState<Levers>(BASE_LEVERS);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const deferred = useDeferredValue(levers);
  const set = <K extends keyof Levers>(key: K, value: Levers[K]) => setLevers((l) => ({ ...l, [key]: value }));

  const base = useMemo(() => simulate(assumptions), [assumptions]);
  const current = useMemo(() => simulate(assumptions, deferred), [assumptions, deferred]);
  const saved = useMemo(
    () => scenarios.map((s) => ({ ...s, result: simulate(assumptions, s.levers) })),
    [assumptions, scenarios],
  );
  const chartData = useMemo(() => mergeRows(base, current), [base, current]);
  const boost = promoPaceBoostPct(levers);

  async function save() {
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/scenarios", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, levers }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      setStatus(`Сценарий «${name.trim()}» сохранён`);
      setName("");
      router.refresh();
    } else {
      setStatus((await response?.json().catch(() => null))?.error ?? "Не удалось сохранить");
    }
  }

  async function remove(scenario: SavedScenario) {
    if (!window.confirm(`Удалить сценарий «${scenario.name}»?`)) return;
    const response = await fetch(`/api/scenarios/${scenario.id}`, { method: "DELETE" }).catch(() => null);
    setStatus(response?.ok ? `Сценарий «${scenario.name}» удалён` : "Не удалось удалить");
    router.refresh();
  }

  return (
    <>
      <PageHeader
        title="Сценарии"
        subtitle={`${assumptions.project.name} · факт по ${month(assumptions.timeline.actualsThrough)}, далее прогноз`}
      />
      <div className="lab">
        <div className="levers card">
          <div className="levers-head">
            <h2>Параметры сценария</h2>
            <button className="link" onClick={() => setLevers(BASE_LEVERS)}>
              Сбросить к базовому
            </button>
          </div>

          <h3>Цена и спрос</h3>
          <Slider label="Изменение цены" unit="%" value={levers.priceChangePct} min={-30} max={30} step={0.5} onChange={(v) => set("priceChangePct", v)} />
          <Slider label="Изменение темпа продаж" unit="%" value={levers.paceChangePct} min={-80} max={150} onChange={(v) => set("paceChangePct", v)} hint={`База: ${num(assumptions.sales.paceBeforeRnvM2)} м²/мес. до РНВ, ${num(assumptions.sales.paceAfterRnvM2)} после`} />

          <h3>Скидка</h3>
          <Slider label="Скидка" unit="%" value={levers.discountPct} min={0} max={20} step={0.5} onChange={(v) => set("discountPct", v)} />
          <label className="check">
            <input type="checkbox" checked={levers.useElasticity} onChange={(e) => set("useElasticity", e.target.checked)} />
            Считать прирост темпа по эластичности спроса
          </label>
          {levers.useElasticity ? (
            <Slider label="Эластичность" unit="" value={levers.elasticity} min={0} max={20} step={0.1} onChange={(v) => set("elasticity", v)} hint={`Прирост темпа: ${num(boost, 1)}% (эластичность × скидка)`} />
          ) : (
            <Slider label="Прирост темпа от скидки" unit="%" value={levers.promoPaceBoostPct} min={0} max={150} onChange={(v) => set("promoPaceBoostPct", v)} />
          )}
          <label className="inline">
            Срок действия скидки
            <select value={levers.promoMonths === null ? "all" : "n"} onChange={(e) => set("promoMonths", e.target.value === "all" ? null : 12)}>
              <option value="all">до конца продаж</option>
              <option value="n">ограничен</option>
            </select>
            {levers.promoMonths !== null && (
              <>
                <NumberInput value={levers.promoMonths} min={1} max={120} onChange={(v) => set("promoMonths", Math.round(v))} ariaLabel="Срок скидки, мес." />
                мес.
              </>
            )}
          </label>

          <h3>Стройка и финансирование</h3>
          <Slider label="Стоимость СМР (остаток)" unit="%" value={levers.constructionCostChangePct} min={-20} max={50} onChange={(v) => set("constructionCostChangePct", v)} />
          <Slider label="Задержка РНВ" unit="мес." value={levers.delayMonths} min={0} max={24} onChange={(v) => set("delayMonths", Math.round(v))} />
          <Slider label="Базовая ставка ПФ" unit="п.п." value={levers.baseRateChangePp} min={-10} max={10} step={0.25} onChange={(v) => set("baseRateChangePp", v)} hint={`База: ${num(assumptions.finance.baseRatePct, 2)}% годовых`} />

          <details>
            <summary>Ещё параметры</summary>
            <Slider label="Индексация цены до РНВ" unit="% в мес." value={levers.priceGrowthMonthlyPct ?? assumptions.sales.priceGrowthMonthlyPct} min={-2} max={3} step={0.1} onChange={(v) => set("priceGrowthMonthlyPct", v)} />
            <Slider label="Доля продаж в рассрочку" unit="%" value={levers.installmentSharePct ?? assumptions.sales.installmentSharePct} min={0} max={100} onChange={(v) => set("installmentSharePct", v)} />
          </details>

          <div className="save">
            <input placeholder="Название сценария" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            <button className="button primary" onClick={save} disabled={busy || !name.trim()}>
              Сохранить
            </button>
          </div>
          {status && <p className="muted small" role="status">{status}</p>}
        </div>

        <div className="results">
          <div className="kpi-grid four">
            {SCENARIO_METRICS.slice(0, HEADLINE).map((def) => {
              const delta = metricDelta(def, current.metrics, base.metrics);
              return <Kpi key={def.label} label={def.label} value={formatMetric(def, current.metrics)} delta={delta ? `${delta.text} к базе` : "как в базе"} tone={delta?.tone} />;
            })}
          </div>
          <div className="kpi-grid six compact">
            {SCENARIO_METRICS.slice(HEADLINE).map((def) => {
              const delta = metricDelta(def, current.metrics, base.metrics);
              return <Kpi key={def.label} label={def.label} value={formatMetric(def, current.metrics)} delta={delta?.text} tone={delta?.tone} />;
            })}
          </div>

          <Card title="Антикризисные сигналы">
            <Signals signals={current.signals} />
          </Card>

          <Card title="Долг по ПФ и остаток на эскроу" note="Пунктир — базовый сценарий">
            <Chart
              data={chartData}
              series={[
                { key: "debt", label: "Долг", color: "#e8645a" },
                { key: "escrow", label: "Эскроу", color: "#2fae74", type: "area" },
                { key: "baseDebt", label: "Долг (база)", color: "#e8645a", dashed: true },
                { key: "baseEscrow", label: "Эскроу (база)", color: "#2fae74", dashed: true },
              ]}
            />
          </Card>
          <div className="two">
            <Card title="Ставка ПФ" note="Зависит от покрытия долга эскроу">
              <Chart
                unit="percent"
                height={220}
                data={chartData}
                series={[
                  { key: "rate", label: "Сценарий", color: "#4f6bed" },
                  { key: "baseRate", label: "База", color: "#9aa3b5", dashed: true },
                ]}
              />
            </Card>
            <Card title="Деньги собственника накопительно">
              <Chart
                height={220}
                data={chartData}
                series={[
                  { key: "equity", label: "Сценарий", color: "#4f6bed" },
                  { key: "baseEquity", label: "База", color: "#9aa3b5", dashed: true },
                ]}
              />
            </Card>
          </div>

          <Card title="Ковенанты банка: цена м² по диапазонам">
            <PriceBands bands={current.priceBands} actualsThrough={assumptions.timeline.actualsThrough} />
          </Card>

          <Card title="Сравнение сценариев">
            <div className="table-wrap">
              <table className="compare">
                <thead>
                  <tr>
                    <th>Метрика</th>
                    <th>Базовый</th>
                    <th>Текущие параметры</th>
                    {saved.map((s) => (
                      <th key={s.id}>
                        <button className="link" title="Загрузить параметры" onClick={() => setLevers(s.levers)}>
                          {s.name}
                        </button>
                        <span className="muted small">{s.author}</span>
                        <button className="link danger" aria-label={`Удалить сценарий ${s.name}`} onClick={() => remove(s)}>
                          удалить
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SCENARIO_METRICS.map((def) => (
                    <tr key={def.label}>
                      <td>{def.label}</td>
                      <td>{formatMetric(def, base.metrics)}</td>
                      {[current, ...saved.map((s) => s.result)].map((result, i) => {
                        const delta = metricDelta(def, result.metrics, base.metrics);
                        return (
                          <td key={i}>
                            {formatMetric(def, result.metrics)}
                            {delta && <span className={`delta ${delta.tone}`}>{delta.text}</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {saved.length === 0 && <p className="muted small">Сохраните сценарий, чтобы сравнивать несколько вариантов.</p>}
          </Card>
          <p className="muted small">
            Расчёт помесячный, суммы с НДС не разделяются. Проценты по ПФ за весь проект: {money(current.metrics.interestTotal)}, из них
            в прогнозе {money(current.metrics.interestForecast)}. Формулы — на странице «Допущения».
          </p>
        </div>
      </div>
    </>
  );
}

function mergeRows(base: SimulationResult, current: SimulationResult) {
  const months = new Map<string, Record<string, number | string>>();
  const put = (result: SimulationResult, prefix: "" | "base") => {
    for (const r of result.rows) {
      const entry = months.get(r.month) ?? { month: r.month };
      const key = (name: string) => (prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name);
      entry[key("debt")] = r.debt;
      entry[key("escrow")] = r.escrow;
      if (r.debt > 0 && r.ratePct > 0) entry[key("rate")] = r.ratePct;
      entry[key("equity")] = r.cumulativeEquityFlow;
      months.set(r.month, entry);
    }
  };
  put(base, "base");
  put(current, "");
  return [...months.values()].sort((a, b) => String(a.month).localeCompare(String(b.month)));
}
