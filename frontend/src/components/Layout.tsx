import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Workflow,
  Link2,
  Database,
  Table2,
  History,
  Settings,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  UserRound,
  X,
  Menu,
} from 'lucide-react';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useApp } from '../app/context';
import { Brand } from './ui';
import { api, post, type Notice, date } from '../services/api';
const links = [
  ['/', 'Inicio', LayoutGrid],
  ['/automatizaciones', 'Automatizaciones', Workflow],
  ['/conexiones', 'Conexiones', Link2],
  ['/sincronizacion', 'Sincronización', Database],
  ['/datos', 'Datos', Table2],
  ['/historial', 'Historial', History],
  ['/configuracion', 'Configuración', Settings],
] as const;
export function Layout() {
  const { user, toast } = useApp();
  const navigate = useNavigate(),
    client = useQueryClient();
  const [menu, setMenu] = useState(false),
    [notices, setNotices] = useState(false),
    [profile, setProfile] = useState(false),
    [search, setSearch] = useState(false),
    [term, setTerm] = useState('');
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Notice[]>('/notifications'),
    refetchInterval: 5000,
  });
  return (
    <div className={'application ' + (user?.preferences.compact ? 'compact' : '')}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      <header className="topbar">
        <NavLink to="/" className="brand-link" aria-label="Nexus · Inicio">
          <Brand />
        </NavLink>
        <button
          className="icon-button mobile-menu"
          aria-label="Abrir navegación"
          onClick={() => setMenu(!menu)}
        >
          <Menu />
        </button>
        <nav className={menu ? 'open' : ''} aria-label="Navegación principal">
          {links.map(([url, label, Icon]) => (
            <NavLink key={url} to={url} end={url === '/'} onClick={() => setMenu(false)}>
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="header-tools">
          <button
            className="icon-button"
            aria-label="Buscar automatizaciones"
            onClick={() => setSearch(!search)}
          >
            <Search size={22} />
          </button>
          <button
            className="icon-button notification-button"
            aria-label="Notificaciones"
            onClick={() => {
              setNotices(!notices);
              if (!notices)
                void post('/notifications/read').then(() =>
                  client.invalidateQueries({ queryKey: ['notifications'] }),
                );
            }}
          >
            <Bell size={22} />
            {user?.preferences.notifications !== false &&
              notifications.data?.some((n) => !n.read) && <i />}
          </button>
          <button
            className="profile-button"
            aria-label="Menú de usuario"
            onClick={() => setProfile(!profile)}
          >
            <span className="avatar">NL</span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      {profile && (
        <div className="dropdown profile-menu">
          <strong>{user?.name}</strong>
          <small>{user?.role}</small>
          <button
            onClick={() => {
              navigate('/perfil');
              setProfile(false);
            }}
          >
            <UserRound size={17} />
            Mi perfil
          </button>
          <button
            onClick={() =>
              void post('/auth/logout')
                .then(async () => {
                  client.setQueryData(['me'], null);
                  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
                  navigate('/login');
                })
                .catch((e) => toast(e.message))
            }
          >
            <LogOut size={17} />
            Cerrar sesión
          </button>
        </div>
      )}
      {search && (
        <form
          className="global-search"
          onSubmit={(e) => {
            e.preventDefault();
            navigate('/automatizaciones?q=' + encodeURIComponent(term));
            setSearch(false);
          }}
        >
          <Search size={18} />
          <input
            autoFocus
            aria-label="Buscar por nombre"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Buscar una automatización…"
          />
          <button className="primary">Buscar</button>
          <button
            type="button"
            className="icon-button"
            aria-label="Cerrar búsqueda"
            onClick={() => setSearch(false)}
          >
            <X size={18} />
          </button>
        </form>
      )}
      {notices && (
        <aside className="notification-panel">
          <div className="section-heading">
            <h2>Notificaciones</h2>
            <button
              className="icon-button"
              aria-label="Cerrar notificaciones"
              onClick={() => setNotices(false)}
            >
              <X size={18} />
            </button>
          </div>
          {notifications.data?.length ? (
            notifications.data.map((n) => (
              <article key={n.id}>
                <Bell size={18} />
                <div>
                  <p>{n.message}</p>
                  <small>{date(n.createdAt)}</small>
                </div>
              </article>
            ))
          ) : (
            <p className="muted">
              Aún no hay notificaciones. Ejecuta un flujo para generar actividad.
            </p>
          )}
        </aside>
      )}
      <main id="main-content">
        <Outlet />
      </main>
      <footer className="app-footer">
        <span>
          <i />
          Entorno local
        </span>
        <span>Datos sintéticos · Europe/Madrid</span>
      </footer>
    </div>
  );
}
