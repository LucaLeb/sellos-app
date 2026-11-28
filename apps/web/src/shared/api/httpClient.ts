export const DEFAULT_API_BASE_URL = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly details: unknown;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    details: unknown = null,
    isNetworkError = false,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

export function normalizeBaseUrl(rawBaseUrl?: string): string {
  const value = (rawBaseUrl ?? import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).trim();
  if (!value) {
    return DEFAULT_API_BASE_URL;
  }
  return value.replace(/\/+$/, '');
}

export function buildApiUrl(endpoint: string, baseUrlOverride?: string): string {
  const baseUrl = normalizeBaseUrl(baseUrlOverride);
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  if (normalizedPath.startsWith('/api/v1/') && baseUrl.endsWith('/api/v1')) {
    return `${baseUrl}${normalizedPath.slice('/api/v1'.length)}`;
  }

  return `${baseUrl}${normalizedPath}`;
}

export interface HttpClientConfig {
  baseUrl?: string;
  getAccessToken?: () => string | null;
  onRefreshToken?: () => Promise<string | null>;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  accessToken?: string | null;
  skipAuthRefresh?: boolean;
  acceptStatuses?: number[];
  signal?: AbortSignal;
}

export interface HttpResponse<T> {
  status: number;
  data: T;
}

function extractErrorMessage(payload: unknown, fallbackStatus: number): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const rawMessage = record['message'];
    if (typeof rawMessage === 'string' && rawMessage.trim().length > 0) {
      return rawMessage;
    }
    if (Array.isArray(rawMessage) && rawMessage.length > 0) {
      const messages = rawMessage.filter((item): item is string => typeof item === 'string');
      if (messages.length > 0) {
        return messages.join('. ');
      }
    }
    const rawError = record['error'];
    if (typeof rawError === 'string' && rawError.trim().length > 0) {
      return rawError;
    }
  }

  if (fallbackStatus === 400) return 'Los datos enviados no son válidos.';
  if (fallbackStatus === 401) return 'Credenciales inválidas o sesión expirada.';
  if (fallbackStatus === 403) return 'No tenés permisos para realizar esta acción.';
  if (fallbackStatus === 429) return 'Demasiados intentos. Esperá unos instantes antes de reintentar.';
  if (fallbackStatus === 503) return 'El servicio no se encuentra disponible temporalmente.';
  return `Error del servidor (HTTP ${fallbackStatus}).`;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: text };
  }
}

export function createHttpClient(config: HttpClientConfig = {}) {
  async function requestWithMeta<T>(
    endpoint: string,
    options: RequestOptions = {},
    hasRetried = false,
  ): Promise<HttpResponse<T>> {
    const url = buildApiUrl(endpoint, config.baseUrl);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...options.headers,
    };

    if (options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const token =
      options.accessToken !== undefined
        ? options.accessToken
        : config.getAccessToken?.() ?? null;

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      });
    } catch {
      throw new ApiError(
        'No pudimos conectarnos con la API. Verificá que el servidor esté activo.',
        0,
        null,
        true,
      );
    }

    const payload = await parseJsonSafe(response);
    const isAcceptedStatus =
      response.ok || (options.acceptStatuses?.includes(response.status) ?? false);

    if (
      response.status === 401 &&
      !hasRetried &&
      !options.skipAuthRefresh &&
      config.onRefreshToken
    ) {
      const nextToken = await config.onRefreshToken();
      if (nextToken) {
        return requestWithMeta<T>(
          endpoint,
          { ...options, accessToken: nextToken },
          true,
        );
      }
    }

    if (!isAcceptedStatus) {
      throw new ApiError(
        extractErrorMessage(payload, response.status),
        response.status,
        payload,
        false,
      );
    }

    return {
      status: response.status,
      data: payload as T,
    };
  }

  async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const result = await requestWithMeta<T>(endpoint, options);
    return result.data;
  }

  return {
    request,
    requestWithMeta,
  };
}

export const defaultHttpClient = createHttpClient();
export type HttpClient = ReturnType<typeof createHttpClient>;
