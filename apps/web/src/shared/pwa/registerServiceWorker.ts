export interface RegisterServiceWorkerOptions {
  isProd?: boolean;
  swUrl?: string;
}

export async function registerServiceWorker(
  options: RegisterServiceWorkerOptions = {},
): Promise<ServiceWorkerRegistration | null> {
  const isProd = options.isProd ?? import.meta.env.PROD;
  const swUrl = options.swUrl ?? '/sw.js';

  if (!isProd) {
    return null;
  }

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return null;
  }

  if (!('serviceWorker' in navigator)) {
    return null;
  }

  try {
    return await navigator.serviceWorker.register(swUrl, { scope: '/' });
  } catch {
    return null;
  }
}
