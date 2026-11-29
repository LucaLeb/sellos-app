import { Link, Route, Routes } from 'react-router';
import { ConsumerCardsPage } from '../features/consumer/ConsumerCardsPage';
import { ConsumerExplorePage } from '../features/consumer/ConsumerExplorePage';
import { ConsumerHomePage } from '../features/consumer/ConsumerHomePage';
import { ConsumerLoginPage } from '../features/consumer/ConsumerLoginPage';
import { ConsumerMerchantDetailPage } from '../features/consumer/ConsumerMerchantDetailPage';
import { ConsumerProfilePage } from '../features/consumer/ConsumerProfilePage';
import { ConsumerQrPage } from '../features/consumer/ConsumerQrPage';
import { MerchantDashboardPage } from '../features/merchant/MerchantDashboardPage';
import { SuperadminDashboardPage } from '../features/superadmin/SuperadminDashboardPage';

function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">404</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Página no encontrada</h1>
      <p className="mt-2 text-sm text-slate-600">
        La ruta solicitada no existe dentro de Sellos Kravix.
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
      >
        Volver al inicio
      </Link>
    </main>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ConsumerHomePage />} />
      <Route path="/explorar" element={<ConsumerExplorePage />} />
      <Route path="/comercios/:slug" element={<ConsumerMerchantDetailPage />} />
      <Route path="/tarjetas" element={<ConsumerCardsPage />} />
      <Route path="/mi-qr" element={<ConsumerQrPage />} />
      <Route path="/perfil" element={<ConsumerProfilePage />} />
      <Route path="/ingresar" element={<ConsumerLoginPage />} />
      <Route path="/comercio" element={<MerchantDashboardPage />} />
      <Route path="/superadmin" element={<SuperadminDashboardPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
