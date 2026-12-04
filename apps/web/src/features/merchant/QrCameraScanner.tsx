import { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';

export interface QrCameraScannerProps {
  onResult: (token: string) => void;
  onCancel: () => void;
}

export function QrCameraScanner({ onResult, onCancel }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const completedRef = useRef(false);
  const callbackRef = useRef(onResult);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  callbackRef.current = onResult;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    completedRef.current = false;
    const reader = new BrowserQRCodeReader();

    reader
      .decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        video,
        (result, _error, controls) => {
          if (!result || completedRef.current) return;
          completedRef.current = true;
          controls.stop();
          callbackRef.current(result.getText());
        },
      )
      .then((controls) => {
        controlsRef.current = controls;
        if (completedRef.current) controls.stop();
      })
      .catch((error: unknown) => {
        const message =
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Habilitalo o usá el código manual.'
            : 'No pudimos abrir la cámara. Usá el código manual o un lector.';
        setErrorMessage(message);
      });

    return () => {
      completedRef.current = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-3 rounded-xl border border-brand-500/30 bg-surface p-3">
      <div className="overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="mx-auto h-64 w-full max-w-sm object-cover"
        />
      </div>

      {errorMessage ? (
        <p role="alert" className="text-xs text-rose-300">
          {errorMessage}
        </p>
      ) : (
        <p className="text-center text-xs text-ink-muted">
          Apuntá la cámara al QR del consumidor. La validación se hace automáticamente.
        </p>
      )}

      <button
        type="button"
        onClick={onCancel}
        className="inline-flex min-h-9 w-full items-center justify-center rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-ink-muted transition hover:bg-surface-hover"
      >
        Cancelar cámara
      </button>
    </div>
  );
}
