import { useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  LoyaltyProgram,
  MerchantCustomerAccount,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

export function MerchantCustomersPanel({ tenantId }: { tenantId: string }) {
  const { merchantApi } = useAuth();
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([]);
  const [customers, setCustomers] = useState<MerchantCustomerAccount[]>([]);
  const [programId, setProgramId] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    merchantApi
      .listLoyaltyPrograms(tenantId)
      .then((list) => {
        if (active) setPrograms(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMessage(null);
    merchantApi
      .listLoyaltyCustomers(tenantId, programId || undefined)
      .then((list) => {
        if (active) setCustomers(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar los clientes.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, programId, tenantId]);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Clientes vinculados</h2>
            <p className="mt-1 text-xs text-slate-600">
              Solo se muestran consumidores que ya tienen cuenta en algún programa de este
              comercio.
            </p>
          </div>
          <div>
            <label htmlFor="customers-program" className="block text-xs font-semibold text-slate-800">
              Programa
            </label>
            <select
              id="customers-program"
              value={programId}
              onChange={(event) => setProgramId(event.target.value)}
              className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Todos</option>
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Cargando clientes...
        </p>
      ) : errorMessage ? (
        <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {errorMessage}
        </p>
      ) : customers.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Todavía no hay clientes vinculados.
        </p>
      ) : (
        <section className="space-y-2">
          {customers.map(({ account, program, user }) => (
            <article
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">
                  {user.displayName || user.fullName || user.email || user.phone || 'Consumidor'}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {user.email ?? user.phone ?? account.userId} · {program.name}
                </p>
              </div>
              <StatusBadge
                label={
                  program.type === 'STAMPS'
                    ? `${account.stampsBalance} sellos`
                    : `${account.pointsBalance} puntos`
                }
                tone="brand"
              />
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
