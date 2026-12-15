'use client';
import { createContext, useContext, useRef, useEffect } from 'react';
import { LockKeyhole, ShieldCheck, X } from 'lucide-react';
import type { AuthUser, UserRole } from '../lib/auth';

export type Access = {
  leader: boolean;
  name?: string | null;
  role?: UserRole;
  expiresAt?: number | null;
  user?: AuthUser;
};

export const LeadershipContext = createContext<{ leader: boolean; ceo: boolean; unlock: () => Promise<boolean> }>({
  leader: false,
  ceo: false,
  unlock: async () => false,
});

export function useLeadership() {
  return useContext(LeadershipContext);
}

export function LeadershipGate() {
  return (
    <section className="leader-gate">
      <span>
        <LockKeyhole size={30} />
      </span>
      <h2>Área restrita</h2>
      <p>
        Pagamentos, transição de clientes, métricas e edições exigem permissão liberada pelo CEO para a sua conta.
      </p>
      <small>Solicite ao CEO a liberação de acesso em Segurança e backup → Hierarquia e Permissões.</small>
    </section>
  );
}

export function LeadershipDialog({ done }: { done: (ok: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const doneRef = useRef(done);
  useEffect(() => {
    doneRef.current = done;
  }, [done]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        doneRef.current(false);
      }
    };
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  return (
    <div className="overlay leadership-overlay">
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Permissão necessária" className="modal">
        <div className="modal-head">
          <div>
            <h2>Permissão necessária</h2>
            <p>Apenas o CEO ou usuários autorizados por ele podem editar esta área.</p>
          </div>
          <button type="button" className="icon-btn" onClick={() => done(false)} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <div className="modal-form">
          <p className="field-help">
            Sua conta atual não possui permissão de edição para esta ação. Peça ao CEO para liberar seu acesso no painel
            de Hierarquia e Permissões.
          </p>
          <button type="button" className="btn primary full" onClick={() => done(false)}>
            <ShieldCheck size={16} />
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
