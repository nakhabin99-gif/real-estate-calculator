"use client";

import { useSyncExternalStore } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money, month, num } from "../lib/format";

export interface Series {
  key: string;
  label: string;
  color: string;
  type?: "line" | "bar" | "area";
  dashed?: boolean;
  stack?: string;
}

type Unit = "money" | "percent" | "price";
/** Формат оси X задаётся строкой, чтобы график можно было вызывать из серверных компонентов. */
type XUnit = "month" | "m2" | "boost";

const xFormatters: Record<XUnit, (v: string) => string> = {
  month,
  m2: (v) => `${num(Number(v))} м²`,
  boost: (v) => `+${num(Number(v))}%`,
};

const formatters: Record<Unit, (v: number) => string> = {
  money,
  percent: (v) => `${num(v, 1)}%`,
  price: (v) => `${num(v)} ₽/м²`,
};

const axisFormatters: Record<Unit, (v: number) => string> = {
  money: (v) => (Math.abs(v) >= 1e9 ? `${num(v / 1e9, 1)} млрд` : `${num(v / 1e6)} млн`),
  percent: (v) => `${num(v)}%`,
  price: (v) => `${num(v / 1000)} т.`,
};

const subscribe = () => () => {};

/** Recharts измеряет контейнер в браузере, поэтому на сервере график не рисуется. */
function useIsClient() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

export function Chart({
  data,
  series,
  unit = "money",
  xKey = "month",
  xUnit = "month",
  marker,
  markerLabel,
  height = 260,
}: {
  data: object[];
  series: Series[];
  unit?: Unit;
  xKey?: string;
  xUnit?: XUnit;
  marker?: string | number;
  markerLabel?: string;
  height?: number;
}) {
  const isClient = useIsClient();
  if (!isClient) return <div style={{ height }} />;
  const x = (value: unknown) => xFormatters[xUnit](String(value));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 12, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid stroke="#eceef3" vertical={false} />
        <XAxis dataKey={xKey} tickFormatter={x} tick={{ fontSize: 11, fill: "#8a91a0" }} minTickGap={28} />
        <YAxis
          tickFormatter={axisFormatters[unit]}
          tick={{ fontSize: 11, fill: "#8a91a0" }}
          width={70}
          domain={unit === "price" ? ["auto", "auto"] : undefined}
        />
        <Tooltip
          labelFormatter={x}
          formatter={(value) => formatters[unit](Number(value))}
          contentStyle={{ borderRadius: 10, border: "1px solid #e4e7ee", fontSize: 12 }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {marker !== undefined && (
          <ReferenceLine x={marker} stroke="#e8645a" strokeDasharray="4 4" label={{ value: markerLabel, fontSize: 11, position: "top" }} />
        )}
        {series.map((s) => {
          if (s.type === "bar") {
            return <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={s.stack} isAnimationActive={false} />;
          }
          const common = {
            dataKey: s.key,
            name: s.label,
            stroke: s.color,
            strokeWidth: 2,
            strokeDasharray: s.dashed ? "5 4" : undefined,
            dot: false,
            isAnimationActive: false,
            type: "monotone" as const,
          };
          return s.type === "area" ? (
            <Area key={s.key} {...common} fill={s.color} fillOpacity={0.12} />
          ) : (
            <Line key={s.key} {...common} />
          );
        })}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
