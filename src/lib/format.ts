const NBSP = "\u00a0";

export function num(value: number, digits = 0): string {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return rounded.toLocaleString("ru-RU", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function money(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${num(value / 1e9, 2)}${NBSP}млрд${NBSP}₽`;
  if (abs >= 1e6) return `${num(value / 1e6, abs >= 1e8 ? 0 : 1)}${NBSP}млн${NBSP}₽`;
  if (abs >= 1e3) return `${num(value / 1e3)}${NBSP}тыс${NBSP}₽`;
  return `${num(value)}${NBSP}₽`;
}

export function percent(value: number | null, digits = 1): string {
  return value === null ? "—" : `${num(value, digits)}%`;
}

export function month(value: string | null): string {
  return value ? `${value.slice(5)}.${value.slice(0, 4)}` : "—";
}

export function signed(value: number, format: (v: number) => string): string {
  const text = format(value);
  return value > 0 && text !== format(0) ? `+${text}` : text;
}
