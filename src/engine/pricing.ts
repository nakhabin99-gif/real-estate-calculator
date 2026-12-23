import type { PriceBand } from "./types";

export interface VolumeSlice {
  volumeM2: number;
  band: PriceBand | null;
}

/**
 * Делит объём продаж [from, from + volume] по диапазонам из кредитного договора.
 * Объём ниже первого диапазона относится к первому, выше последнего — к последнему.
 */
export function sliceByBands(from: number, volume: number, bands: PriceBand[]): VolumeSlice[] {
  if (volume <= 0) return [];
  if (bands.length === 0) return [{ volumeM2: volume, band: null }];
  const sorted = [...bands].sort((a, b) => a.fromM2 - b.fromM2);
  const slices: VolumeSlice[] = [];
  let cursor = from;
  const end = from + volume;
  for (let i = 0; i < sorted.length && cursor < end; i++) {
    const upper = i === sorted.length - 1 ? Infinity : sorted[i].toM2;
    if (cursor >= upper) continue;
    const part = Math.min(end, upper) - cursor;
    slices.push({ volumeM2: part, band: sorted[i] });
    cursor += part;
  }
  return slices;
}
