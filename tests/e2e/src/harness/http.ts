export interface HttpResponse<T = unknown> {
  status: number;
  headers: Headers;
  text: string;
  json: T | null;
}

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  rawBody?: string;
  timeoutMs?: number;
}

export async function httpRequest<T = unknown>(
  url: string,
  options: HttpRequestOptions = {},
): Promise<HttpResponse<T>> {
  const { method = 'GET', headers = {}, body, rawBody, timeoutMs = 15000 } =
    options;

  const reqHeaders: Record<string, string> = { ...headers };
  let payload: string | undefined;

  if (rawBody !== undefined) {
    payload = rawBody;
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-type')) {
      reqHeaders['content-type'] = 'application/json';
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: payload,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: T | null = null;
    if (text.trim().length > 0) {
      try {
        json = JSON.parse(text) as T;
      } catch {
        json = null;
      }
    }
    return {
      status: res.status,
      headers: res.headers,
      text,
      json,
    };
  } finally {
    clearTimeout(timer);
  }
}
