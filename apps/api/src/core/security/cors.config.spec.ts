import { buildCorsOptions, parseCorsOrigins } from './cors.config';

describe('cors.config', () => {
  it('parses comma-separated origins, trims whitespace, and deduplicates', () => {
    expect(
      parseCorsOrigins(
        ' http://localhost:5173 , https://app.example.com, http://localhost:5173\r ',
        'development',
      ),
    ).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });

  it('rejects empty or invalid CORS_ORIGIN values', () => {
    expect(() => parseCorsOrigins(' , ', 'development')).toThrow();
    expect(() =>
      parseCorsOrigins('https://app.example.com/trailing', 'development'),
    ).toThrow();
    expect(() =>
      parseCorsOrigins('ftp://files.example.com', 'development'),
    ).toThrow();
  });

  it('rejects wildcard * in production', () => {
    expect(() => parseCorsOrigins('*', 'production')).toThrow();
    expect(() => parseCorsOrigins('*', 'development')).not.toThrow();
  });

  it('allows requests without Origin, allows configured origins, and denies unknown origins', () => {
    const options = buildCorsOptions(['http://localhost:5173']);
    const originFn = options.origin as (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => void;

    const results: Array<{ err: Error | null; allow?: boolean }> = [];
    originFn(undefined, (err, allow) => results.push({ err, allow }));
    originFn('http://localhost:5173', (err, allow) =>
      results.push({ err, allow }),
    );
    originFn('https://evil.example', (err, allow) =>
      results.push({ err, allow }),
    );

    expect(results).toEqual([
      { err: null, allow: true },
      { err: null, allow: true },
      { err: null, allow: false },
    ]);
  });
});
