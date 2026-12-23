"use client";

import { useState } from "react";

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  ariaLabel,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      aria-label={ariaLabel}
      value={draft ?? String(value)}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        setDraft(e.target.value);
        const parsed = e.target.valueAsNumber;
        if (Number.isFinite(parsed) && (min === undefined || parsed >= min) && (max === undefined || parsed <= max)) {
          onChange(parsed);
        }
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

export function Slider({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step = 1,
  hint,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  hint?: string;
}) {
  return (
    <div className="slider">
      <div className="slider-head">
        <span>{label}</span>
        <span className="slider-value">
          <NumberInput value={value} onChange={onChange} min={min} max={max} step={step} ariaLabel={label} />
          <em>{unit}</em>
        </span>
      </div>
      <input
        type="range"
        aria-label={`${label}: ползунок`}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <p className="muted small">{hint}</p>}
    </div>
  );
}
