import type { ReactNode } from "react";
import type { CovenantStatus, PriceBandResult, Signal } from "../engine/types";
import { month, num } from "../lib/format";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export function Card({ title, note, children, className = "" }: { title?: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title && <h2>{title}</h2>}
      {note && <p className="muted small">{note}</p>}
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  note,
  delta,
  tone = "neutral",
}: {
  label: string;
  value: string;
  note?: ReactNode;
  delta?: string;
  tone?: "good" | "bad" | "neutral";
}) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      {delta && <span className={`delta ${tone}`}>{delta}</span>}
      {note && <span className="kpi-note">{note}</span>}
    </div>
  );
}

export function Signals({ signals }: { signals: Signal[] }) {
  if (signals.length === 0) return <p className="signal info">Критических отклонений по заданным допущениям нет.</p>;
  return (
    <ul className="signals">
      {signals.map((s) => (
        <li key={s.code} className={`signal ${s.severity}`}>
          <b>{s.title}.</b> {s.detail}
        </li>
      ))}
    </ul>
  );
}

const STATUS_LABEL: Record<CovenantStatus, string> = {
  ok: "Норма",
  warning: "Внимание",
  violation: "Нарушение",
  nodata: "Нет продаж",
};

export function Badge({ status }: { status: CovenantStatus }) {
  return <span className={`badge ${status}`}>{STATUS_LABEL[status]}</span>;
}

export function PriceBands({ bands, actualsThrough }: { bands: PriceBandResult[]; actualsThrough: string }) {
  return (
    <div className="bands">
      {bands.map((band) => (
        <div key={band.fromM2} className={`band ${band.status}`}>
          <div className="band-head">
            <b>
              {num(band.fromM2)}–{num(band.toM2)} м²
            </b>
            <Badge status={band.status} />
          </div>
          <dl>
            <div>
              <dt>План банка, ₽/м²</dt>
              <dd>{num(band.minPricePerM2)}</dd>
            </div>
            <div>
              <dt>Факт на {month(actualsThrough)}</dt>
              <dd>{band.actualAvgPrice === null ? "—" : num(band.actualAvgPrice)}</dd>
            </div>
            <div>
              <dt>Факт + прогноз</dt>
              <dd>{band.avgPrice === null ? "—" : num(band.avgPrice)}</dd>
            </div>
            <div>
              <dt>Отклонение</dt>
              <dd>{band.deviationPct === null ? "—" : `${band.deviationPct > 0 ? "+" : ""}${num(band.deviationPct, 1)}%`}</dd>
            </div>
          </dl>
        </div>
      ))}
    </div>
  );
}
