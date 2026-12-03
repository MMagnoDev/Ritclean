'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import type { AuthUser, PermissionFlag, UserRole } from '../lib/auth';

const ROLE_LABELS: Record<UserRole, string> = {
  ceo: 'CEO',
  supervisor: 'Supervisor',
  collaborator: 'Colaborador',
};

const PERMISSION_LABELS: Array<{ key: PermissionFlag; label: string }> = [
  { key: 'can_edit', label: 'Editar projetos/equipe' },
  { key: 'can_move', label: 'Mover etapas' },
  { key: 'can_delete', label: 'Excluir cards/anexos' },
  { key: 'can_manage_clients', label: 'Clientes e Comercial' },
  { key: 'can_view_financial', label: 'Financeiro' },
];

export function UserPermissionsPanel({ currentUser }: { currentUser?: AuthUser | null }) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isCeo = currentUser?.role === 'ceo';

  const load = useCallback(async () => {
    if (!isCeo) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    try {
      const r = await fetch('/api/users', { cache: 'no-store', signal: ac.signal });
      const d = (await r.json()) as { users?: AuthUser[]; error?: string };
      if (!r.ok) throw new Error(d.error || 'Erro ao carregar usuários.');
      setUsers(d.users ?? []);
      setError('');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Falha ao carregar usuários.');
    } finally {
      setLoading(false);
    }
  }, [isCeo]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => {
      clearTimeout(t);
      abortRef.current?.abort();
    };
  }, [load]);

  async function updateUser(id: string, patch: Record<string, unknown>) {
    setBusyId(id);
    setError('');
    try {
      const r = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const d = (await r.json()) as { user?: AuthUser; error?: string };
      if (!r.ok || !d.user) throw new Error(d.error || 'Não foi possível atualizar.');
      setUsers((prev) => prev.map((u) => (u.id === id ? d.user! : u)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar permissão.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="panel employee-pins">
      <div className="security-heading">
        <span className="security-icon">
          <Users size={25} />
        </span>
        <div>
          <h2>Hierarquia e Permissões de Edição</h2>
          <p>Somente o CEO pode promover Supervisores e liberar poderes de edição para a equipe.</p>
        </div>
      </div>

      {!isCeo ? (
        <div className="security-state configured">
          <ShieldCheck size={18} />
          <div>
            <strong>
              Seu nível: {currentUser ? ROLE_LABELS[currentUser.role] : 'Visitante'}
            </strong>
            <p>
              {currentUser
                ? 'Apenas o CEO pode alterar cargos ou conceder permissões de edição.'
                : 'Entre com sua conta para ver suas permissões.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          {error && (
            <p className="form-error" role="alert">
              {error}{' '}
              <button type="button" className="text-btn" onClick={load}>
                Recarregar
              </button>
            </p>
          )}
          {loading && !users.length ? (
            <p>Carregando contas cadastradas…</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Usuário</th>
                    <th>Cargo</th>
                    {PERMISSION_LABELS.map((p) => (
                      <th key={p.key}>{p.label}</th>
                    ))}
                    <th>Conta ativa</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const isSelfCeo = u.role === 'ceo';
                    const disabled = isSelfCeo || busyId === u.id;
                    return (
                      <tr key={u.id}>
                        <td>
                          <strong>{u.name}</strong>
                          <span className="table-sub">{u.email}</span>
                        </td>
                        <td>
                          {isSelfCeo ? (
                            <span className="subtle-pill">CEO (Total)</span>
                          ) : (
                            <select
                              aria-label={'Cargo de ' + u.name}
                              value={u.role}
                              disabled={disabled}
                              onChange={(e) => updateUser(u.id, { role: e.target.value })}
                            >
                              <option value="collaborator">Colaborador</option>
                              <option value="supervisor">Supervisor</option>
                            </select>
                          )}
                        </td>
                        {PERMISSION_LABELS.map((p) => (
                          <td key={p.key}>
                            <input
                              type="checkbox"
                              aria-label={`${p.label} para ${u.name}`}
                              checked={isSelfCeo ? true : u[p.key]}
                              disabled={disabled}
                              onChange={(e) => updateUser(u.id, { [p.key]: e.target.checked })}
                            />
                          </td>
                        ))}
                        <td>
                          <input
                            type="checkbox"
                            aria-label={'Conta ativa para ' + u.name}
                            checked={u.active}
                            disabled={disabled}
                            onChange={(e) => updateUser(u.id, { active: e.target.checked })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
