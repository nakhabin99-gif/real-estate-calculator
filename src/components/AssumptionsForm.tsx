"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import type { ActualMonth, Assumptions, PriceBand } from "../engine/types";
import { addMonths } from "../engine/months";
import { FIELD_GROUPS, type Field } from "../lib/fields";
import { assumptionsSchema, describeIssues } from "../lib/schema";
import { NumberInput } from "./Controls";
import { Card, PageHeader } from "./ui";

type Section = Record<string, unknown>;

const get = (a: Assumptions, path: string) => {
  const [section, key] = path.split(".");
  return (a[section as keyof Assumptions] as unknown as Section)[key];
};

const set = (a: Assumptions, path: string, value: unknown): Assumptions => {
  const [section, key] = path.split(".");
  return { ...a, [section]: { ...(a[section as keyof Assumptions] as object), [key]: value } };
};

const round = (v: number) => Math.round(v * 1e6) / 1e6;

export function AssumptionsForm({ assumptions }: { assumptions: Assumptions }) {
  const router = useRouter();
  const [draft, setDraft] = useState(assumptions);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(assumptions);

  async function send(url: string, method: string, body: unknown, success: string) {
    setBusy(true);
    const response = await fetch(url, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      const error = (await response?.json().catch(() => null))?.error ?? "Сервер недоступен";
      setStatus({ text: `Не сохранено: ${error}`, error: true });
      return false;
    }
    setStatus({ text: success });
    router.refresh();
    return true;
  }

  async function save(next: Assumptions, success: string) {
    const parsed = assumptionsSchema.safeParse(next);
    if (!parsed.success) {
      setStatus({ text: `Не сохранено: ${describeIssues(parsed.error)}`, error: true });
      return;
    }
    if (await send("/api/project", "PUT", parsed.data, success)) replaceDraft(parsed.data);
  }

  function replaceDraft(next: Assumptions) {
    setDraft(next);
    setVersion((v) => v + 1);
  }

  async function reset() {
    if (!window.confirm("Вернуть исходные данные? Все правки допущений и факта будут потеряны.")) return;
    if (await send("/api/project/reset", "POST", null, "Исходные данные восстановлены")) {
      const response = await fetch("/api/project");
      if (response.ok) replaceDraft(await response.json());
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      await save(JSON.parse((await file.text()).replace(/^\uFEFF/, "")), `Загружено из файла ${file.name}`);
    } catch {
      setStatus({ text: "Не сохранено: файл не является JSON", error: true });
    }
  }

  function exportFile() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    link.download = "project.local.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const bands = draft.covenants.priceBands;
  const setBands = (priceBands: PriceBand[]) => setDraft((d) => set(d, "covenants.priceBands", priceBands));
  const setActuals = (actuals: ActualMonth[]) => setDraft((d) => ({ ...d, actuals }));
  const updateRow = <T,>(rows: T[], index: number, patch: Partial<T>) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row));

  return (
    <>
      <PageHeader title="Допущения" subtitle="Все исходные данные расчёта. Это типовые допущения — исправьте по своей финмодели и договору ПФ.">
        <div className="toolbar">
          <label className="button">
            Загрузить из файла
            <input type="file" accept=".json,application/json" onChange={importFile} hidden />
          </label>
          <button className="button" onClick={exportFile}>
            Выгрузить в файл
          </button>
          <button className="button" onClick={reset} disabled={busy}>
            Исходные данные
          </button>
        </div>
      </PageHeader>

      <div className="savebar">
        <span className={status?.error ? "error" : "muted"} role="status">
          {status?.text ?? (dirty ? "Есть несохранённые изменения" : "Изменений нет")}
        </span>
        <button className="button primary" disabled={!dirty || busy} onClick={() => save(draft, "Сохранено")}>
          Сохранить допущения
        </button>
      </div>

      <div key={version}>
        <div className="fields-grid">
          {FIELD_GROUPS.map((group) => (
            <Card key={group.title} title={group.title} note={group.description}>
              {group.fields.map((field) => (
                <FieldRow key={field.path} field={field} value={get(draft, field.path)} onChange={(v) => setDraft((d) => set(d, field.path, v))} />
              ))}
            </Card>
          ))}
        </div>

        <Card title="Ковенанты: минимальная цена м² по диапазонам объёма продаж">
          <table className="editable">
            <thead>
              <tr>
                <th>От, м²</th>
                <th>До, м²</th>
                <th>Минимальная цена, ₽/м²</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {bands.map((band, i) => (
                <tr key={i}>
                  {(["fromM2", "toM2", "minPricePerM2"] as const).map((key) => (
                    <td key={key}>
                      <NumberInput value={band[key]} min={0} step={0.1} ariaLabel={`Диапазон ${i + 1}: ${key}`} onChange={(v) => setBands(updateRow(bands, i, { [key]: v }))} />
                    </td>
                  ))}
                  <td>
                    <button className="link danger" onClick={() => { setBands(bands.filter((_, j) => j !== i)); setVersion((v) => v + 1); }}>
                      удалить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            className="button"
            onClick={() => {
              const from = bands.at(-1)?.toM2 ?? 0;
              setBands([...bands, { fromM2: from, toM2: from + 1000, minPricePerM2: bands.at(-1)?.minPricePerM2 ?? 0 }]);
            }}
          >
            Добавить диапазон
          </button>
        </Card>

        <Card title="Факт по месяцам" note="Продажи, поступления и расходы по месяцам до даты факта. Расходы после старта ПФ считаются выборкой кредита.">
          <div className="table-wrap tall">
            <table className="editable">
              <thead>
                <tr>
                  <th>Месяц</th>
                  <th>Продано, м²</th>
                  <th>Поступления, млн ₽</th>
                  <th>Расходы, млн ₽</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {draft.actuals.map((row, i) => (
                  <tr key={i}>
                    <td>
                      <input type="month" aria-label="Месяц факта" value={row.month} onChange={(e) => setActuals(updateRow(draft.actuals, i, { month: e.target.value }))} />
                    </td>
                    <td>
                      <NumberInput value={row.soldM2} min={0} step={0.1} ariaLabel={`Продано ${row.month}`} onChange={(v) => setActuals(updateRow(draft.actuals, i, { soldM2: v }))} />
                    </td>
                    {(["revenue", "spend"] as const).map((key) => (
                      <td key={key}>
                        <NumberInput value={round(row[key] / 1e6)} min={0} step={0.001} ariaLabel={`${key} ${row.month}`} onChange={(v) => setActuals(updateRow(draft.actuals, i, { [key]: round(v * 1e6) }))} />
                      </td>
                    ))}
                    <td>
                      <button className="link danger" onClick={() => { setActuals(draft.actuals.filter((_, j) => j !== i)); setVersion((v) => v + 1); }}>
                        удалить
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="button"
            onClick={() => {
              const last = draft.actuals.at(-1)?.month;
              const month = last ? addMonths(last, 1) : draft.timeline.pfStart;
              setActuals([...draft.actuals, { month, soldM2: 0, revenue: 0, spend: 0 }]);
            }}
          >
            Добавить месяц
          </button>
        </Card>

        <Card title="Как считается модель">
          <ul className="formulas">
            <li>Расчёт помесячный. До даты факта берутся введённые продажи и расходы, после — прогноз.</li>
            <li>Деньги покупателей с момента старта ПФ до раскрытия идут на эскроу и недоступны застройщику.</li>
            <li>Расходы после старта ПФ финансируются кредитом в пределах лимита, сверх лимита — своими средствами.</li>
            <li>Ставка месяца зависит от покрытия долга эскроу на начало месяца: до 100% — смесь базовой и специальной ставок по долям, выше 100% — линейное снижение до минимальной.</li>
            <li>Проценты капитализируются в долг. В месяц раскрытия эскроу гасит долг и проценты, остаток получает застройщик; непогашенный долг гасится из продаж и в срок кредита — своими средствами.</li>
            <li>Налог на прибыль начисляется с месяца раскрытия нарастающим итогом (выручка − расходы − проценты).</li>
            <li>NPV — только будущие потоки собственника, приведённые к дате факта.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}

function FieldRow({ field, value, onChange }: { field: Field; value: unknown; onChange: (value: unknown) => void }) {
  const type = field.type ?? "number";
  const scale = field.scale ?? 1;
  return (
    <label className={`field ${type === "boolean" ? "boolean" : ""}`}>
      <span>
        {field.label}
        {field.hint && <em>{field.hint}</em>}
      </span>
      <span className="field-input">
        {type === "number" && <NumberInput value={round((value as number) / scale)} step={0.01} ariaLabel={field.label} onChange={(v) => onChange(round(v * scale))} />}
        {type === "month" && <input type="month" value={value as string} onChange={(e) => onChange(e.target.value)} />}
        {type === "text" && <input type="text" value={value as string} onChange={(e) => onChange(e.target.value)} />}
        {type === "boolean" && <input type="checkbox" checked={value as boolean} onChange={(e) => onChange(e.target.checked)} />}
        {type === "profile" && (
          <select value={value as string} onChange={(e) => onChange(e.target.value)}>
            <option value="even">равномерно</option>
            <option value="s-curve">S-кривая</option>
          </select>
        )}
        {field.unit && <small>{field.unit}</small>}
      </span>
    </label>
  );
}
