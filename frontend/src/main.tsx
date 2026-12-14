import React from 'react';
import ReactDOM from 'react-dom/client';
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Outlet,
  Navigate,
  Route,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@xyflow/react/dist/style.css';
import './styles/app.css';
import { Provider, useApp } from './app/context';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { Login } from './pages/Login';
import { Home, Workflows, Versions } from './pages/Workflows';
import {
  Connections,
  Data,
  History,
  ExecutionDetail,
  Settings,
  Profile,
  Sync,
} from './pages/Operations';
const Editor = React.lazy(() =>
  import('./features/Editor').then((module) => ({ default: module.Editor })),
);
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 2000, refetchOnWindowFocus: false } },
});
function Protected() {
  const { user, loading } = useApp();
  return loading ? <Loading /> : user ? <Layout /> : <Navigate to="/login" replace />;
}
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      element={
        <Provider>
          <Outlet />
        </Provider>
      }
    >
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route index element={<Home />} />
        <Route path="automatizaciones" element={<Workflows />} />
        <Route path="automatizaciones/nueva" element={<Workflows create />} />
        <Route path="automatizaciones/:id" element={<Editor />} />
        <Route path="automatizaciones/:id/editor" element={<Editor />} />
        <Route path="automatizaciones/:id/versiones" element={<Versions />} />
        <Route path="conexiones" element={<Connections />} />
        <Route path="sincronizacion" element={<Sync />} />
        <Route path="sincronizacion/:id" element={<Editor />} />
        <Route path="datos" element={<Data />} />
        <Route path="historial" element={<History />} />
        <Route path="historial/:id" element={<ExecutionDetail />} />
        <Route path="configuracion" element={<Settings />} />
        <Route path="perfil" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Route>,
  ),
);
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <React.Suspense fallback={<Loading />}>
        <RouterProvider router={router} />
      </React.Suspense>
    </QueryClientProvider>
  </React.StrictMode>,
);
