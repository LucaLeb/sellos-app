import { parseDurationToMs, parseDurationToSeconds } from './ttl.util';

describe('ttl.util', () => {
  it('parses valid s, m, h, and d durations into milliseconds and seconds', () => {
    expect(parseDurationToMs('30s')).toBe(30_000);
    expect(parseDurationToSeconds('30s')).toBe(30);

    expect(parseDurationToMs('15m')).toBe(900_000);
    expect(parseDurationToSeconds('15m')).toBe(900);

    expect(parseDurationToMs('2h')).toBe(7_200_000);
    expect(parseDurationToSeconds('2h')).toBe(7_200);

    expect(parseDurationToMs('30d')).toBe(2_592_000_000);
    expect(parseDurationToSeconds('30d')).toBe(2_592_000);
  });

  it('rejects malformed or non-positive duration strings', () => {
    expect(() => parseDurationToMs('')).toThrow(/Invalid duration/);
    expect(() => parseDurationToMs('15')).toThrow(/Invalid duration/);
    expect(() => parseDurationToMs('10w')).toThrow(/Invalid duration/);
    expect(() => parseDurationToMs('-5m')).toThrow(/Invalid duration/);
    expect(() => parseDurationToMs('0s')).toThrow(/positive integer/);
  });
});
