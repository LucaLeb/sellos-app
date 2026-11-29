import { useEffect, useState, type FormEvent } from 'react';
import type { TenantRole } from '@loyalty/shared-types';
import { ApiError } from '../../shared/api/httpClient';
import type {
  CreateTenantMemberInput,
  TenantMember,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { TENANT_ROLE_LABELS } from './merchantNav';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

function assignableRoles(actorRole: TenantRole): TenantRole[] {
  if (actorRole === 'OWNER') {
    return ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'];
  }
  return ['MANAGER', 'EMPLOYEE'];
}

function canManage(actorRole: TenantRole, targetRole: TenantRole): boolean {
  if (actorRole === 'OWNER') return true;
  return targetRole === 'MANAGER' || targetRole === 'EMPLOYEE';
}

interface MemberRowProps {
  tenantId: string;
  member: TenantMember;
  actorRole: TenantRole;
  currentUserId: string | null;
  onChanged: () => Promise<void>;
}

function MemberRow({
  tenantId,
  member,
  actorRole,
  currentUserId,
  onChanged,
}: MemberRowProps) {
  const { merchantApi } = useAuth();
  const [role, setRole] = useState<TenantRole>(member.role);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setRole(member.role);
  }, [member.role]);

  const isSelf = currentUserId === member.userId;
  const manageable = !isSelf && canManage(actorRole, member.role);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setErrorMessage(null);
    try {
      await action();
      await onChanged();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos actualizar el miembro.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-slate-900">
            {member.user.fullName || member.user.email || member.user.phone || 'Usuario'}
            {isSelf && <span className="ml-2 text-xs font-normal text-slate-500">(vos)</span>}
          </h3>
          <p className="mt-0.5 truncate text-xs text-slate-600">
            {member.user.email ?? member.user.phone ?? member.userId}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            label={TENANT_ROLE_LABELS[member.role] ?? member.role}
            tone="brand"
          />
          <StatusBadge
            label={member.status}
            tone={member.status === 'ACTIVE' ? 'success' : 'warning'}
          />
        </div>
      </div>

      {manageable && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
          <div>
            <label
              htmlFor={`member-role-${member.id}`}
              className="block text-xs font-semibold text-slate-700"
            >
              Rol
            </label>
            <select
              id={`member-role-${member.id}`}
              value={role}
              onChange={(event) => setRole(event.target.value as TenantRole)}
              className="mt-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            >
              {assignableRoles(actorRole).map((option) => (
                <option key={option} value={option}>
                  {TENANT_ROLE_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={busy || role === member.role}
            onClick={() => void run(() => merchantApi.updateMember(tenantId, member.id, { role }))}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Guardar rol
          </button>
          {member.status === 'ACTIVE' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => merchantApi.deactivateMember(tenantId, member.id))}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              Suspender
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  merchantApi.updateMember(tenantId, member.id, { status: 'ACTIVE' }),
                )
              }
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              Reactivar
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {errorMessage}
        </p>
      )}
    </article>
  );
}

export interface MerchantTeamPanelProps {
  tenantId: string;
  actorRole: TenantRole;
}

export function MerchantTeamPanel({ tenantId, actorRole }: MerchantTeamPanelProps) {
  const { merchantApi, user } = useAuth();
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [newRole, setNewRole] = useState<TenantRole>('EMPLOYEE');

  async function loadMembers() {
    const list = await merchantApi.listMembers(tenantId);
    setMembers(list);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    merchantApi
      .listMembers(tenantId)
      .then((list) => {
        if (active) setMembers(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar el equipo.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@')) {
      setErrorMessage('Ingresá un email válido para el miembro.');
      return;
    }
    if (password.length > 0 && password.length < 8) {
      setErrorMessage('La contraseña inicial debe tener al menos 8 caracteres.');
      return;
    }

    const payload: CreateTenantMemberInput = {
      email: trimmedEmail,
      role: newRole,
      ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
      ...(password ? { password } : {}),
    };

    setSubmitting(true);
    try {
      await merchantApi.createMember(tenantId, payload);
      setSuccessMessage('Miembro agregado al comercio.');
      setEmail('');
      setFullName('');
      setPassword('');
      setNewRole('EMPLOYEE');
      await loadMembers();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos agregar al miembro.',
      );
    } finally {
      setSubmitting(false);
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
          <h2 className="text-base font-bold text-slate-900">Agregar miembro</h2>
          <p className="mt-1 text-xs text-slate-600">
            Si el email no tiene cuenta, definí una contraseña inicial de al menos 8
            caracteres. Las contraseñas nunca se muestran ni se registran en auditoría.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="member-email" className="block text-xs font-semibold text-slate-800">
              Email
            </label>
            <input
              id="member-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="member-name" className="block text-xs font-semibold text-slate-800">
              Nombre completo
            </label>
            <input
              id="member-name"
              type="text"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="member-role" className="block text-xs font-semibold text-slate-800">
              Rol
            </label>
            <select
              id="member-role"
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as TenantRole)}
              className={inputClass}
            >
              {assignableRoles(actorRole).map((option) => (
                <option key={option} value={option}>
                  {TENANT_ROLE_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="member-password" className="block text-xs font-semibold text-slate-800">
              Contraseña inicial (opcional)
            </label>
            <input
              id="member-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {errorMessage && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {errorMessage}
          </div>
        )}
        {successMessage && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
            {successMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
        >
          {submitting ? 'Agregando...' : 'Agregar miembro'}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Equipo ({members.length})</h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando equipo...
          </p>
        ) : members.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Todavía no hay miembros cargados.
          </p>
        ) : (
          members.map((member) => (
            <MemberRow
              key={member.id}
              tenantId={tenantId}
              member={member}
              actorRole={actorRole}
              currentUserId={user?.id ?? null}
              onChanged={loadMembers}
            />
          ))
        )}
      </section>
    </div>
  );
}
