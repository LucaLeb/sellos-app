import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { ScanQrResult, TenantBranch } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { MerchantLoyaltyActions } from './MerchantLoyaltyActions';
import { MerchantPromotionActions } from './MerchantPromotionActions';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

export interface MerchantQrScanPanelProps {
  tenantId: string;
}

export function MerchantQrScanPanel({ tenantId }: MerchantQrScanPanelProps) {
  const { merchantApi } = useAuth();
  const [branches, setBranches] = useState<TenantBranch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [token, setToken] = useState('');
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ScanQrResult | null>(null);

  const activeBranches = useMemo(
    () => branches.filter((branch) => branch.status === 'ACTIVE'),
    [branches],
  );

  useEffect(() => {
    let active = true;
    setLoadingBranches(true);
    merchantApi
      .listBranches(tenantId)
      .then((list) => {
        if (!active) return;
        setBranches(list);
        const primary =
          list.find((branch) => branch.isPrimary && branch.status === 'ACTIVE') ??
          list.find((branch) => branch.status === 'ACTIVE');
        if (primary) setBranchId(primary.id);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar las sucursales.',
        );
      })
      .finally(() => {
        if (active) setLoadingBranches(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setResult(null);

    if (token.trim().length === 0) {
      setErrorMessage('Escaneá o pegá el contenido del QR del consumidor.');
      return;
    }

    setScanning(true);
    try {
      const scanned = await merchantApi.scanQr(tenantId, {
        token: token.trim(),
        ...(branchId ? { branchId } : {}),
      });
      setResult(scanned);
      setToken('');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'No pudimos validar el QR del consumidor.',
      );
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Escanear QR del consumidor</h2>
          <p className="mt-1 text-xs text-slate-600">
            Usá un lector de códigos o pegá el contenido del QR. El servidor valida la
            firma, el vencimiento y que el código no haya sido usado antes.
          </p>
        </div>

        <div>
          <label htmlFor="qr-branch" className="block text-xs font-semibold text-slate-800">
            Sucursal
          </label>
          <select
            id="qr-branch"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            disabled={loadingBranches || activeBranches.length === 0}
            className={inputClass}
          >
            {activeBranches.length === 0 ? (
              <option value="">Sin sucursales activas</option>
            ) : (
              activeBranches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.isPrimary ? ' (principal)' : ''}
                </option>
              ))
            )}
          </select>
          {!loadingBranches && activeBranches.length === 0 && (
            <p className="mt-1.5 text-xs text-amber-700">
              Creá o activá una sucursal antes de escanear.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="qr-token" className="block text-xs font-semibold text-slate-800">
            Contenido del QR
          </label>
          <textarea
            id="qr-token"
            rows={3}
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Pegá aquí el contenido del QR o usá el lector"
            className={inputClass}
          />
        </div>

        {errorMessage && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {errorMessage}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={scanning || activeBranches.length === 0}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
          >
            {scanning ? 'Validando...' : 'Validar QR'}
          </button>
          <button
            type="button"
            onClick={() => {
              setToken('');
              setErrorMessage(null);
            }}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Limpiar
          </button>
        </div>
      </form>

      {result && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-emerald-900">Cliente identificado</h2>
            <StatusBadge label="QR válido" tone="success" />
          </div>
          <p className="mt-2 text-sm text-emerald-900">
            <strong>{result.customer.displayName}</strong>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-emerald-800">
            <StatusBadge
              label={result.customer.phoneVerified ? 'Teléfono verificado' : 'Teléfono sin verificar'}
              tone={result.customer.phoneVerified ? 'success' : 'warning'}
            />
            {result.branch && <span>Sucursal: {result.branch.name}</span>}
          </div>
          <p className="mt-3 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs text-emerald-900">
            Este escaneo ya quedó auditado y no puede reutilizarse. Acreditá sellos/puntos
            o canjeá una recompensa en la sección de fidelización.
          </p>
        </section>
      )}

      {result && (
        <>
          <MerchantLoyaltyActions
            tenantId={tenantId}
            customerId={result.customer.id}
            customerName={result.customer.displayName}
            branchId={result.branch?.id ?? branchId}
          />
          <MerchantPromotionActions
            tenantId={tenantId}
            customerId={result.customer.id}
            branchId={result.branch?.id ?? branchId}
          />
        </>
      )}
    </div>
  );
}
