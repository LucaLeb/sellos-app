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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  callbackRef.current = onCredential;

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
        width: 320,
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
  }, [clientId]);

  if (!clientId) return null;
  if (failed) {
    return (
      <p className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
        No pudimos cargar Google. Podés ingresar con email y contraseña.
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      className={disabled ? 'pointer-events-none opacity-60' : undefined}
      aria-disabled={disabled}
    />
  );
}
