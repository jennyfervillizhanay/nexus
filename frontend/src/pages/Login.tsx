import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  ArrowRight,
  Database,
  FileSpreadsheet,
  Check,
  LockKeyhole,
} from 'lucide-react';
import { Brand, ErrorBox, Loading } from '../components/ui';
import { useApp } from '../app/context';
import { post, setCSRF, type User } from '../services/api';
export function Login() {
  const { user, loading, refresh } = useApp(),
    navigate = useNavigate();
  const [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  if (loading) return <Loading />;
  if (user) return <Navigate to="/" replace />;
  return (
    <div className="login-page">
      <div className="login-shell">
        <section className="login-visual">
          <Brand />
          <div className="login-message">
            <span className="eyebrow">WORKFLOW AUTOMATION & DATA SYNC</span>
            <h2>
              Todo conectado.
              <br />
              Todo en su sitio.
            </h2>
            <p>
              Un espacio para tus procesos,
              <br />
              tus datos y lo que viene después.
            </p>
          </div>
          <div className="login-diagram" aria-hidden="true">
            <div className="diagram-tile">
              <FileSpreadsheet />
              <span>Origen de datos</span>
            </div>
            <div className="diagram-line" />
            <div className="diagram-check">
              <Check />
            </div>
            <div className="diagram-line" />
            <div className="diagram-tile">
              <Database />
              <span>Destino sincronizado</span>
            </div>
          </div>
          <div className="login-foot">
            <span className="live-dot" /> Tu entorno de trabajo local
          </div>
        </section>
        <section className="login-form-zone">
          <div className="login-mini-brand">
            <Brand />
          </div>
          <div className="login-lock">
            <LockKeyhole size={23} />
          </div>
          <h1>Iniciar sesión</h1>
          <p className="muted">Accede a tu espacio de trabajo Nexus.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy(true);
              setError(null);
              try {
                const u = await post<User>('/auth/login', {
                  email: f.get('email'),
                  password: f.get('password'),
                });
                setCSRF(u.csrf);
                await refresh();
                navigate('/');
              } catch (e) {
                setError(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Correo electrónico
              <input
                name="email"
                type="email"
                required
                autoComplete="username"
                placeholder="tu@correo.com"
              />
            </label>
            <label>
              Contraseña
              <div className="password-field">
                <input
                  name="password"
                  type={visible ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Introduce tu contraseña"
                />
                <button
                  type="button"
                  aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <ErrorBox error={error} />
            <button className="primary login-submit" disabled={busy}>
              {busy ? 'Accediendo…' : 'Entrar en Nexus'}
              <ArrowRight size={18} />
            </button>
          </form>
          <p className="login-access">
            Acceso local administrado.
            <br />
            Las credenciales se guardan en el archivo privado de instalación.
          </p>
        </section>
      </div>
      <p className="login-copyright">Nexus · Automatización con claridad.</p>
    </div>
  );
}
