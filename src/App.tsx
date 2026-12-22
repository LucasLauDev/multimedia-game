import { AdminSimulator } from './pages/AdminSimulator';
import { KidsObesityGame } from './pages/KidsObesityGame';

function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === '/admin' || normalized.endsWith('/admin');
}

export default function App() {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';

  if (isAdminPath(path)) {
    return <AdminSimulator />;
  }

  return <KidsObesityGame />;
}
