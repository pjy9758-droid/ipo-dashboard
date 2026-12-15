import { normalizeDate } from '../src/lib/dates';

/** `1,234.56:1` → 1234.56, `12,000원` → 12000, `-`·빈칸 → undefined */
export function parseNumber(raw: string | undefined): number | undefined {
  const s = (raw ?? '').replace(/\s/g, '').replace(/:1$|원|주|%/g, '').replace(/,/g, '');
  if (s === '' || s === '-') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export function parseDateOpt(raw: string | undefined): string | undefined {
  const s = (raw ?? '').trim();
  return s === '' || s === '-' ? undefined : normalizeDate(s);
}

/** 'A ~ B' 일정 → [A, B] */
export function parseRange(raw: string): [string | undefined, string | undefined] {
  const [a, b] = raw.split('~').map(x => x.trim());
  return [parseDateOpt(a), parseDateOpt(b)];
}
