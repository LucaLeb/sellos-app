import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './registerServiceWorker';

describe('registerServiceWorker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: undefined,
    });
  });

  it('omite el registro cuando no está en producción', async () => {
    const registerSpy = vi.fn();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerSpy },
    });

    const result = await registerServiceWorker({ isProd: false });

    expect(result).toBeNull();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it('omite el registro cuando navigator.serviceWorker no existe', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: undefined,
    });

    const result = await registerServiceWorker({ isProd: true });

    expect(result).toBeNull();
  });

  it('registra /sw.js en producción cuando el navegador lo soporta', async () => {
    const fakeRegistration = { scope: '/' } as ServiceWorkerRegistration;
    const registerSpy = vi.fn().mockResolvedValue(fakeRegistration);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerSpy },
    });

    const result = await registerServiceWorker({ isProd: true });

    expect(registerSpy).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(result).toBe(fakeRegistration);
  });

  it('captura errores de registro sin lanzar excepciones ni console.error', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const registerSpy = vi.fn().mockRejectedValue(new Error('SW rejected'));
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerSpy },
    });

    const result = await registerServiceWorker({ isProd: true });

    expect(result).toBeNull();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
