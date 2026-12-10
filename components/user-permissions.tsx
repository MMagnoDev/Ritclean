'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Crown, KeyRound, Plus, Search, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type { AuthUser, PermissionFlag, UserRole } from '../lib/auth';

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
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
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

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.active) return false;
      if (statusFilter === 'inactive' && u.active) return false;
      if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  if (!isCeo) return null;

  async function updateUser(id: string, patch: Record<string, unknown>, okText?: string) {
    setBusyId(id);
    setError('');
    setMessage('');
    try {
      const r = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const d = (await r.json()) as { user?: AuthUser; error?: string };
      if (!r.ok || !d.user) throw new Error(d.error || 'Não foi possível atualizar.');
      setUsers((prev) => prev.map((u) => (u.id === id ? d.user! : u)));
      if (okText) setMessage(okText);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar permissão.');
    } finally {
      setBusyId(null);
    }
  }

  async function createUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setCreating(true);
    setError('');
    setMessage('');
    try {
      const r = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: f.get('name'),
          email: f.get('email'),
          password: f.get('password'),
          role: f.get('role') as UserRole,
        }),
      });
      const d = (await r.json()) as { user?: AuthUser; error?: string };
      if (!r.ok || !d.user) throw new Error(d.error || 'Não foi possível criar o usuário.');
      setUsers((prev) => [...prev, d.user!]);
      form.reset();
      setShowCreate(false);
      setMessage(`Usuário ${d.user.name} criado com sucesso.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao criar usuário.');
    } finally {
      setCreating(false);
    }
  }

  async function removeUser(u: AuthUser) {
    if (!window.confirm(`Remover permanentemente a conta de ${u.name} (${u.email})?`)) return;
    setBusyId(u.id);
    setError('');
    setMessage('');
    try {
      const r = await fetch(`/api/users?id=${encodeURIComponent(u.id)}`, { method: 'DELETE' });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (!r.ok) throw new Error(d.error || 'Não foi possível remover o usuário.');
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      setMessage(`Conta de ${u.name} removida.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao remover usuário.');
    } finally {
      setBusyId(null);
    }
  }

  async function resetUserPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const password = String(f.get('newPassword') ?? '');
    setResetBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: resetTarget.id, password }),
      });
      const d = (await r.json()) as { user?: AuthUser; error?: string };
      if (!r.ok || !d.user) throw new Error(d.error || 'Não foi possível redefinir a senha.');
      setMessage(`Senha de ${resetTarget.name} redefinida com sucesso.`);
      setResetTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao redefinir a senha.');
    } finally {
      setResetBusy(false);
    }
  }

  const supervisorCount = users.filter((u) => u.role === 'supervisor').length;
  const collaboratorCount = users.filter((u) => u.role === 'collaborator').length;

  return (
    <section className="panel employee-pins">
      <div className="security-heading" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="security-icon">
            <Crown size={25} />
          </span>
          <div>
            <h2>Painel Admin — Controle Total do CEO</h2>
            <p>
              Visível apenas para o CEO. Eleve colaboradores a Supervisores (edição e remoção completas, sem acesso à elevação de privilégios) ou ajuste permissões individuais.
            </p>
          </div>
        </div>
        <button type="button" className="btn primary" onClick={() => setShowCreate((v) => !v)}>
          <UserPlus size={16} />
          {showCreate ? 'Fechar cadastro' : 'Novo usuário'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="subtle-pill">Total de contas: {users.length}</span>
          <span className="subtle-pill">Supervisores: {supervisorCount}</span>
          <span className="subtle-pill">Colaboradores: {collaboratorCount}</span>
        </div>
        <div className="board-controls" style={{ flexWrap: 'wrap' }}>
          <div className="search-input">
            <Search size={16} />
            <input
              aria-label="Buscar usuário por nome ou e-mail"
              placeholder="Buscar nome ou e-mail…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select aria-label="Filtrar por cargo" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}>
            <option value="all">Todos os cargos</option>
            <option value="ceo">CEO</option>
            <option value="supervisor">Supervisor</option>
            <option value="collaborator">Colaborador</option>
          </select>
          <select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          >
            <option value="all">Todos os status</option>
            <option value="active">Contas ativas</option>
            <option value="inactive">Contas desativadas</option>
          </select>
        </div>
      </div>

      {showCreate && (
        <form className="security-form" onSubmit={createUser} style={{ marginBottom: 18, paddingBottom: 16, borderBottom: '1px solid var(--line, #e5e7eb)' }}>
          <div className="form-grid">
            <label>
              Nome completo
              <input name="name" type="text" required minLength={2} maxLength={80} placeholder="Ex.: Maria Silva" disabled={creating} />
            </label>
            <label>
              E-mail
              <input name="email" type="email" required placeholder="colaborador@empresa.com" disabled={creating} />
            </label>
            <label>
              Senha inicial
              <input name="password" type="password" required minLength={8} maxLength={128} placeholder="Mínimo 8 caracteres" disabled={creating} />
            </label>
            <label>
              Nível de acesso
              <select name="role" defaultValue="collaborator" disabled={creating}>
                <option value="collaborator">Colaborador</option>
                <option value="supervisor">Supervisor (Edição e remoção totais)</option>
              </select>
            </label>
          </div>
          <button type="submit" className="btn primary" disabled={creating}>
            <Plus size={16} />
            {creating ? 'Criando conta…' : 'Criar conta'}
          </button>
        </form>
      )}

      {resetTarget && (
        <form className="security-form" onSubmit={resetUserPassword} style={{ marginBottom: 18, paddingBottom: 16, borderBottom: '1px solid var(--line, #e5e7eb)' }}>
          <div className="form-grid">
            <label>
              Nova senha para {resetTarget.name} ({resetTarget.email})
              <input name="newPassword" type="password" required minLength={8} maxLength={128} placeholder="Mínimo 8 caracteres" disabled={resetBusy} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn primary" disabled={resetBusy}>
              <KeyRound size={15} />
              {resetBusy ? 'Salvando…' : 'Salvar nova senha'}
            </button>
            <button type="button" className="btn" onClick={() => setResetTarget(null)} disabled={resetBusy}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}{' '}
          <button type="button" className="text-btn" onClick={load}>
            Recarregar
          </button>
        </p>
      )}
      {message && (
        <p className="business-success" role="status">
          {message}
        </p>
      )}

      {users.some((u) => !u.active) && (
        <div
          className="security-alert"
          style={{ display: 'grid', gap: 10, marginBottom: 18 }}
          role="status"
        >
          <strong>
            Aguardando aprovação de acesso ({users.filter((u) => !u.active).length})
          </strong>
          <div style={{ display: 'grid', gap: 8 }}>
            {users
              .filter((u) => !u.active)
              .map((u) => (
                <div
                  key={u.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <span>
                    <strong>{u.name}</strong> · {u.email}
                  </span>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={busyId === u.id}
                    onClick={() => updateUser(u.id, { active: true }, `Acesso de ${u.name} aprovado!`)}
                  >
                    Aprovar acesso
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {loading && !users.length ? (
        <p>Carregando contas cadastradas…</p>
      ) : !filteredUsers.length ? (
        <div style={{ padding: '18px 0' }}>
          <p className="muted">
            Nenhum usuário encontrado com os filtros atuais.{' '}
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                setSearch('');
                setRoleFilter('all');
                setStatusFilter('all');
              }}
            >
              Limpar filtros
            </button>
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Usuário</th>
                <th>Cargo / Nível</th>
                {PERMISSION_LABELS.map((p) => (
                  <th key={p.key}>{p.label}</th>
                ))}
                <th>Conta ativa</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => {
                const isSelfCeo = u.role === 'ceo';
                const isSupervisor = u.role === 'supervisor';
                const disabled = isSelfCeo || busyId === u.id;
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                      <span className="table-sub">{u.email}</span>
                    </td>
                    <td>
                      {isSelfCeo ? (
                        <span className="subtle-pill">
                          {u.id === 'b3ec3030-edb6-4db6-b219-c8bab4e71b8f' ? 'Supervisora (Total)' : 'CEO (Total)'}
                        </span>
                      ) : (
                        <select
                          aria-label={'Cargo de ' + u.name}
                          value={u.role}
                          disabled={disabled}
                          onChange={(e) =>
                            updateUser(
                              u.id,
                              { role: e.target.value },
                              `${u.name} atualizado para ${e.target.value === 'supervisor' ? 'Supervisor' : 'Colaborador'}.`,
                            )
                          }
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
                          checked={isSelfCeo || isSupervisor ? true : u[p.key]}
                          disabled={disabled || isSupervisor}
                          title={isSupervisor ? 'Supervisores possuem todas as permissões operacionais automaticamente' : undefined}
                          onChange={(e) => updateUser(u.id, { [p.key]: e.target.checked })}
                        />
                      </td>
                    ))}
                    <td>
                      {!u.active ? (
                        <button
                          type="button"
                          className="btn primary"
                          style={{ padding: '6px 10px', fontSize: 12 }}
                          disabled={disabled}
                          onClick={() => updateUser(u.id, { active: true }, `Acesso de ${u.name} aprovado!`)}
                        >
                          Aprovar
                        </button>
                      ) : (
                        <input
                          type="checkbox"
                          aria-label={'Conta ativa para ' + u.name}
                          checked={u.active}
                          disabled={disabled}
                          onChange={(e) => updateUser(u.id, { active: e.target.checked })}
                        />
                      )}
                    </td>
                    <td>
                      {isSelfCeo ? (
                        <span className="subtle-pill">
                          <ShieldCheck size={13} /> Protegido
                        </span>
                      ) : (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            title={'Redefinir senha de ' + u.name}
                            disabled={disabled}
                            onClick={() => setResetTarget(u)}
                          >
                            <KeyRound size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title={'Remover conta de ' + u.name}
                            disabled={disabled}
                            onClick={() => removeUser(u)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ChangePasswordPanel({ currentUser }: { currentUser?: AuthUser | null }) {
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMessage, setPwMessage] = useState('');
  const [pwError, setPwError] = useState('');

  if (!currentUser) return null;

  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setPwBusy(true);
    setPwError('');
    setPwMessage('');
    try {
      const r = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: f.get('currentPassword'),
          newPassword: f.get('newPassword'),
          confirmation: f.get('confirmation'),
        }),
      });
      const d = (await r.json()) as { error?: string; message?: string };
      if (!r.ok) throw new Error(d.error || 'Não foi possível atualizar a senha.');
      form.reset();
      setPwMessage(d.message || 'Senha atualizada com sucesso.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Falha ao atualizar a senha.');
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <section className="panel security-panel">
      <div className="security-heading">
        <span className="security-icon">
          <KeyRound size={25} />
        </span>
        <div>
          <h2>Alterar minha senha</h2>
          <p>Atualize a senha de acesso da sua conta.</p>
        </div>
      </div>
      <form className="security-form" onSubmit={changePassword}>
        <label>
          Senha atual
          <input name="currentPassword" type="password" required autoComplete="current-password" disabled={pwBusy} />
        </label>
        <div className="form-grid">
          <label>
            Nova senha
            <input name="newPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" disabled={pwBusy} />
          </label>
          <label>
            Confirmar nova senha
            <input name="confirmation" type="password" required minLength={8} maxLength={128} autoComplete="new-password" disabled={pwBusy} />
          </label>
        </div>
        {pwError && (
          <p className="form-error" role="alert">
            {pwError}
          </p>
        )}
        {pwMessage && (
          <p className="business-success" role="status">
            {pwMessage}
          </p>
        )}
        <button type="submit" className="btn primary" disabled={pwBusy}>
          <KeyRound size={16} />
          {pwBusy ? 'Salvando…' : 'Redefinir minha senha'}
        </button>
      </form>
    </section>
  );
}
