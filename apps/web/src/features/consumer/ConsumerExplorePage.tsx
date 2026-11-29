import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import type {
  PublicCategory,
  PublicMerchantListItem,
  PublicPromotion,
} from '../../shared/api/types';
import { publicApi } from '../../shared/api/publicApi';
import { StatusBadge } from '../../shared/ui/StatusBadge';

export function ConsumerExplorePage() {
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [merchants, setMerchants] = useState<PublicMerchantListItem[]>([]);
  const [promotions, setPromotions] = useState<PublicPromotion[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMessage(null);
    Promise.all([
      publicApi.getCategories(),
      publicApi.listMerchants({
        ...(query.trim() ? { search: query.trim() } : {}),
        ...(category ? { category } : {}),
        pageSize: 24,
      }),
      publicApi.listPromotions({
        ...(query.trim() ? { search: query.trim() } : {}),
        ...(category ? { category } : {}),
        pageSize: 12,
      }),
    ])
      .then(([categoryList, merchantList, promotionList]) => {
        if (!active) return;
        setCategories(categoryList);
        setMerchants(merchantList.items);
        setPromotions(promotionList.items);
      })
      .catch(() => {
        if (!active) return;
        setErrorMessage('No pudimos cargar el directorio. Intentá nuevamente.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, query]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(searchInput);
  }

  function selectCategory(slug: string) {
    setCategory(category === slug ? '' : slug);
  }

  function handleSponsoredClick(merchant: PublicMerchantListItem) {
    if (merchant.sponsoredCampaignId) {
      void publicApi.trackAdClick(merchant.sponsoredCampaignId).catch(() => undefined);
    }
  }

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Explorar comercios</h1>
            <StatusBadge label="Acceso público sin registro" tone="success" />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Directorio local de Caleta Olivia. Podés explorar sin iniciar sesión; para
            acumular o canjear beneficios necesitás una cuenta.
          </p>

          <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap gap-2">
            <input
              type="search"
              aria-label="Buscar comercios"
              placeholder="Buscar por nombre, rubro o zona"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="min-h-10 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
            >
              Buscar
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectCategory('')}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                category === ''
                  ? 'border-brand-200 bg-brand-50 text-brand-700'
                  : 'border-slate-200 text-slate-700'
              }`}
            >
              Todos
            </button>
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectCategory(item.slug)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  category === item.slug
                    ? 'border-brand-200 bg-brand-50 text-brand-700'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                {item.name} ({item.merchantCount})
              </button>
            ))}
          </div>
        </header>

        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Cargando directorio...
          </p>
        ) : errorMessage ? (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
            {errorMessage}
          </p>
        ) : merchants.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              No encontramos comercios con ese criterio
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Probá con otra búsqueda o quitá los filtros.
            </p>
          </section>
        ) : (
          <section className="grid gap-3 sm:grid-cols-2">
            {merchants.map((merchant) => (
              <Link
                key={merchant.id}
                to={`/comercios/${merchant.slug}`}
                onClick={() => handleSponsoredClick(merchant)}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-brand-200"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-slate-900">
                      {merchant.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {merchant.category?.name ?? 'Sin categoría'}
                      {merchant.city ? ` · ${merchant.city}` : ''}
                    </p>
                  </div>
                  {merchant.sponsored && <StatusBadge label="Publicidad" tone="warning" />}
                </div>
                {merchant.description && (
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                    {merchant.description}
                  </p>
                )}
                {merchant.primaryBranch && (
                  <p className="mt-2 text-xs text-slate-500">
                    {merchant.primaryBranch.addressLine}
                    {merchant.branchCount > 1 ? ` · ${merchant.branchCount} sucursales` : ''}
                  </p>
                )}
              </Link>
            ))}
          </section>
        )}

        {!loading && promotions.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Promociones y cupones</h2>
            <p className="mt-1 text-xs text-slate-600">
              Beneficios publicados por comercios activos. Se aplican en mostrador.
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {promotions.map((promotion) => (
                <li key={promotion.id} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/comercios/${promotion.tenantSlug}`}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      {promotion.name} · {promotion.tenantName}
                    </Link>
                    {promotion.sponsored && <StatusBadge label="Publicidad" tone="warning" />}
                  </div>
                  <p className="mt-0.5 text-slate-600">
                    {promotion.type === 'PERCENTAGE'
                      ? `${promotion.value}% de descuento`
                      : promotion.type === 'FIXED_AMOUNT'
                        ? `$${promotion.value} de descuento`
                        : promotion.type === 'TWO_FOR_ONE'
                          ? '2x1'
                          : 'Producto o servicio'}
                    {promotion.code ? ` · código ${promotion.code}` : ''}
                  </p>
                  {promotion.conditions && (
                    <p className="mt-0.5 text-slate-500">{promotion.conditions}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </ConsumerLayout>
  );
}
