/** Месяцы задаются строкой "ГГГГ-ММ"; внутри движка — целыми индексами. */

export function monthToIndex(month: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new Error(`Неверный формат месяца: "${month}" (ожидается ГГГГ-ММ)`);
  const year = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) throw new Error(`Неверный номер месяца: "${month}"`);
  return year * 12 + (m - 1);
}

export function indexToMonth(index: number): string {
  const year = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${year}-${String(m).padStart(2, "0")}`;
}

export function addMonths(month: string, delta: number): string {
  return indexToMonth(monthToIndex(month) + delta);
}
