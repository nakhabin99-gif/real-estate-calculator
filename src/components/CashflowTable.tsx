"use client";

import { useMemo, useState } from "react";
import { simulate } from "../engine/simulate";
import { BASE_LEVERS, type Assumptions, type MonthRow } from "../engine/types";
import { month, num } from "../lib/format";
import type { SavedScenario } from "../server/scenarios";
import { PageHeader } from "./ui";

const millions = (v: number) => (Math.abs(v) < 5e4 ? "" : num(v / 1e6, 1));

const COLUMNS: { title: string; value: (r: MonthRow) => number | null; format: (v: number) => string; total?: boolean }[] = [
  { title: "Продажи, м²", value: (r) => r.soldM2, format: (v) => (v ? num(v) : ""), total: true },
  { title: "Цена, ₽/м²", value: (r) => r.pricePerM2, format: (v) => num(v) },
  { title: "Поступления", value: (r) => r.receipts, format: millions, total: true },
  { title: "Расходы", value: (r) => r.costs.total, format: millions, total: true },
  { title: "Выборка ПФ", value: (r) => r.loanDraw, format: millions, total: true },
  { title: "Погашение", value: (r) => r.repayment, format: millions, total: true },
  { title: "Долг", value: (r) => r.debt, format: millions },
  { title: "Эскроу", value: (r) => r.escrow, format: millions },
  { title: "Покрытие", value: (r) => r.coveragePct, format: (v) => `${num(v)}%` },
  { title: "Ставка", value: (r) => (r.ratePct > 0 ? r.ratePct : null), format: (v) => `${num(v, 1)}%` },
  { title: "Проценты", value: (r) => r.interest, format: millions, total: true },
  { title: "Налог", value: (r) => r.tax, format: millions, total: true },
  { title: "Поток собственника", value: (r) => r.equityFlow, format: millions, total: true },
];

export function CashflowTable({ assumptions, scenarios }: { assumptions: Assumptions; scenarios: SavedScenario[] }) {
  const [id, setId] = useState<number | "base">("base");
  const rows = useMemo(
    () => simulate(assumptions, scenarios.find((s) => s.id === id)?.levers ?? BASE_LEVERS).rows,
    [assumptions, scenarios, id],
  );

  function exportCsv() {
    const cell = (v: number | null) => (v === null ? "" : String(Math.round(v * 100) / 100).replace(".", ","));
    const header = ["Период", "Фаза", "Тип", ...COLUMNS.map((c) => c.title)];
    const lines = rows.map((r) => [month(r.month), r.phase, r.isActual ? "факт" : "прогноз", ...COLUMNS.map((c) => cell(c.value(r)))]);
    const csv = "\uFEFF" + [header, ...lines].map((l) => l.join(";")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "cashflow.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <>
      <PageHeader title="Денежный поток" subtitle="Помесячно, суммы в млн ₽">
        <div className="toolbar">
          <select aria-label="Сценарий" value={id} onChange={(e) => setId(e.target.value === "base" ? "base" : Number(e.target.value))}>
            <option value="base">Базовый сценарий</option>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button className="button" onClick={exportCsv}>
            Скачать CSV
          </button>
        </div>
      </PageHeader>
      <div className="card table-wrap tall">
        <table className="cashflow">
          <thead>
            <tr>
              <th>Период</th>
              <th>Фаза</th>
              {COLUMNS.map((c) => (
                <th key={c.title}>{c.title}</th>
              ))}
            </tr>
            <tr className="totals">
              <th>Итого</th>
              <th />
              {COLUMNS.map((c) => (
                <th key={c.title}>{c.total ? c.format(rows.reduce((s, r) => s + (c.value(r) ?? 0), 0)) : ""}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className={r.isActual ? "actual" : ""}>
                <td>
                  {month(r.month)}
                  <span className="muted small">{r.isActual ? " факт" : ""}</span>
                </td>
                <td>{r.phase}</td>
                {COLUMNS.map((c) => {
                  const v = c.value(r);
                  return <td key={c.title}>{v === null ? "" : c.format(v)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
