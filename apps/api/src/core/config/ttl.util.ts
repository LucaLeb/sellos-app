const DURATION_PATTERN = /^(\d+)([smhd])$/;

const UNIT_MULTIPLIER_MS: Record<'s' | 'm' | 'h' | 'd', number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

export function parseDurationToMs(duration: string): number {
  const match = DURATION_PATTERN.exec(duration.trim());
  if (!match) {
    throw new Error(`Invalid duration string: "${duration}"`);
  }

  const amountRaw = match[1];
  const unitRaw = match[2] as 's' | 'm' | 'h' | 'd' | undefined;
  if (!amountRaw || !unitRaw) {
    throw new Error(`Invalid duration string: "${duration}"`);
  }

  const amount = Number.parseInt(amountRaw, 10);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error(`Duration must be a positive integer: "${duration}"`);
  }

  return amount * UNIT_MULTIPLIER_MS[unitRaw];
}

export function parseDurationToSeconds(duration: string): number {
  return Math.floor(parseDurationToMs(duration) / 1_000);
}
