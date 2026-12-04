import { useEffect, useRef, useState } from 'react';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        ux_mode?: 'popup' | 'redirect';
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: Record<string, string | number | boolean>,
      ) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

export interface GoogleSignInButtonProps {
  clientId?: string;
  onCredential: (credential: string) => void;
  disabled?: boolean;
}

export function GoogleSignInButton({
  clientId,
  onCredential,
  disabled = false,
}: GoogleSignInButtonProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  const [failed, setFailed] = useState(false);
  const [buttonWidth, setButtonWidth] = useState(320);

  callbackRef.current = onCredential;

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const updateWidth = () => {
      const width = wrapper.clientWidth;
      if (width > 0) {
        setButtonWidth(Math.min(400, Math.max(200, Math.floor(width))));
      }
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(updateWidth);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!clientId) return;

    let cancelled = false;

    const initialize = () => {
      if (
        cancelled ||
        !window.google ||
        !containerRef.current ||
        !clientId
      ) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        callback: (response) => {
          if (response.credential) {
            callbackRef.current(response.credential);
          }
        },
      });

      containerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(containerRef.current, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'left',
        width: buttonWidth,
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-google-gsi]',
    );
    if (window.google) {
      initialize();
      return;
    }
    if (existing) {
      existing.addEventListener('load', initialize);
      return () => {
        cancelled = true;
        existing.removeEventListener('load', initialize);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = 'true';
    script.addEventListener('load', initialize);
    script.addEventListener('error', () => {
      if (!cancelled) setFailed(true);
    });
    document.head.appendChild(script);

    return () => {
      cancelled = true;
      script.removeEventListener('load', initialize);
    };
  }, [buttonWidth, clientId]);

  if (!clientId) return null;
  if (failed) {
    return (
      <p className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-center text-xs text-ink-muted">
        No pudimos cargar Google. Podés ingresar con email y contraseña.
      </p>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`flex w-full justify-center ${
        disabled ? 'pointer-events-none opacity-60' : ''
      }`}
      aria-disabled={disabled}
    >
      <div ref={containerRef} />
    </div>
  );
}
