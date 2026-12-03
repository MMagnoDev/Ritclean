'use client';
import { useState, type FormEvent } from 'react';
import { LockKeyhole, LogIn, UserPlus } from 'lucide-react';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = mode === 'login' ? { email, password } : { name, email, password };
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(data.error || 'Não foi possível autenticar.');
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: 'var(--bg)',
      }}
    >
      <section className="panel" style={{ width: '100%', maxWidth: 440, padding: 32 }}>
        <div style={{ marginBottom: 24 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 800,
              fontSize: 24,
              letterSpacing: -0.8,
              marginBottom: 8,
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            RitClean<span className="brand-dot">.</span>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            {mode === 'login'
              ? 'Entre com sua conta para acessar o painel.'
              : 'Crie sua conta. O primeiro cadastro assume como CEO; os demais entram como Colaborador até o CEO liberar edição.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <button
            type="button"
            className={'btn ' + (mode === 'login' ? 'primary' : '')}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            <LogIn size={16} />
            Entrar
          </button>
          <button
            type="button"
            className={'btn ' + (mode === 'register' ? 'primary' : '')}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            <UserPlus size={16} />
            Cadastrar
          </button>
        </div>

        <form className="modal-form" style={{ padding: 0 }} onSubmit={onSubmit}>
          {mode === 'register' && (
            <label>
              Nome completo
              <input
                type="text"
                name="name"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Rafael Fajardo"
                disabled={busy}
                autoComplete="name"
              />
            </label>
          )}
          <label>
            E-mail
            <input
              type="email"
              name="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
              disabled={busy}
              autoComplete="email"
            />
          </label>
          <label>
            Senha
            <input
              type="password"
              name="password"
              required
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo de 8 caracteres' : 'Sua senha'}
              disabled={busy}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>

          {error && (
            <p className="form-error" role="alert" style={{ marginBottom: 12 }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn primary full" disabled={busy}>
            <LockKeyhole size={16} />
            {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar no RitClean' : 'Criar conta'}
          </button>
        </form>
      </section>
    </main>
  );
}
