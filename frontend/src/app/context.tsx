import { createContext, useContext, type ReactNode, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setCSRF, type User, patch } from '../services/api';
type Context = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<unknown>;
  theme: string;
  setTheme: (theme: string) => void;
  toast: (message: string) => void;
};
const AppContext = createContext<Context | null>(null);
export function Provider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('/auth/me'), retry: false });
  const [theme, setThemeState] = useState(localStorage.getItem('nexus-theme') || 'system');
  const [message, setMessage] = useState('');
  useEffect(() => {
    let previous: HTMLElement | null = null;
    let current: HTMLElement | null = null;
    const observer = new window.MutationObserver(() => {
      const modal = document.querySelector<HTMLElement>('.modal-backdrop .modal');
      if (modal === current) return;
      if (modal) {
        previous = document.activeElement as HTMLElement;
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute(
          'aria-label',
          modal.getAttribute('aria-label') || modal.querySelector('h2')?.textContent || 'Diálogo',
        );
        setTimeout(() => modal.querySelector<HTMLElement>('input,select,button')?.focus(), 0);
      } else previous?.focus();
      current = modal;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const trap = (e: KeyboardEvent) => {
      if (!current) return;
      if (e.key === 'Escape') {
        const cancel = Array.from(current.querySelectorAll('button')).find(
          (b) => b.textContent === 'Cancelar',
        );
        cancel?.click();
      }
      if (e.key === 'Tab') {
        const focusable = Array.from(
          current.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]',
          ),
        );
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', trap);
    };
  }, []);
  useEffect(() => {
    if (me.data) setCSRF(me.data.csrf);
  }, [me.data]);
  useEffect(() => {
    if (me.data?.preferences.theme) setThemeState(me.data.preferences.theme);
  }, [me.data]);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
    };
    apply();
    media.addEventListener('change', apply);
    localStorage.setItem('nexus-theme', theme);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(t);
  }, [message]);
  const value: Context = {
    user: me.data || null,
    loading: me.isLoading,
    refresh: () => client.invalidateQueries({ queryKey: ['me'] }),
    theme,
    setTheme: (t) => {
      setThemeState(t);
      if (me.data)
        void patch('/profile', { preferences: { theme: t } }).catch((e) => setMessage(e.message));
    },
    toast: setMessage,
  };
  return (
    <AppContext.Provider value={value}>
      {children}
      {message && (
        <div role="status" className="toast">
          <span>{message}</span>
          <button aria-label="Cerrar aviso" onClick={() => setMessage('')}>
            ×
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}
export function useApp() {
  const c = useContext(AppContext);
  if (!c) throw new Error('Falta el contexto de Nexus');
  return c;
}
