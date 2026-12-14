import { useState } from 'react';
import { post } from '../services/api';
import { useApp } from '../app/context';
import { ErrorBox } from './ui';
export function CreateWorkspaceDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useApp();
  const [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false);
  return (
    <div className="modal-backdrop">
      <form
        className="modal"
        aria-label="Crear espacio independiente"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          try {
            await post('/workspaces', {
              name: f.get('name'),
              email: f.get('email'),
              password: f.get('password'),
            });
            toast('Espacio creado. Accede con su cuenta de administración para gestionarlo.');
            onClose();
          } catch (e) {
            setError(e);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Crear un espacio independiente</h2>
        <p>
          El nuevo espacio tendrá sus propios usuarios, archivos, flujos y datos. Utiliza otra
          cuenta de administración para acceder.
        </p>
        <label>
          Nombre del espacio
          <input autoFocus name="name" required maxLength={100} />
        </label>
        <label>
          Correo de administración
          <input name="email" type="email" required autoComplete="off" />
        </label>
        <label>
          Contraseña de administración
          <input
            name="password"
            type="password"
            minLength={14}
            maxLength={100}
            required
            autoComplete="new-password"
          />
          <small>Mínimo 14 caracteres. No se guarda en el archivo de la cuenta inicial.</small>
        </label>
        <ErrorBox error={error} />
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Creando…' : 'Crear espacio'}
          </button>
        </div>
      </form>
    </div>
  );
}
