export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function readNumber(value: string | null | undefined, min: number, max: number) {
  if (!value?.trim()) return undefined;
  const number = Number(value);
  return inRange(number, min, max) ? number : undefined;
}
