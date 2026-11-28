import { BrowserRouter } from 'react-router';
import { AuthProvider } from '../shared/auth/AuthContext';
import { AppRoutes } from './routes';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
