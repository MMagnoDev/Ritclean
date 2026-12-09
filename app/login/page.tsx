'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, LockKeyhole, LogIn, Mail, UserPlus } from 'lucide-react';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const hash = window.location.hash.startsWith('#') ? new URLSearchParams(window.location.hash.slice(1)) : null;
      const query = new URLSearchParams(window.location.search);
      const token = hash?.get('access_token') ?? '';
      const type = hash?.get('type') ?? '';
      const code = query.get('code') ?? '';
      if ((token && type === 'recovery') || (query.get('reset') === '1' && code)) {
        setRecoveryToken(token);
        setRecoveryCode(code);
        setMode('reset');
        if (window.location.hash) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const r = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = (await r.json()) as { error?: string; message?: string };
        if (!r.ok) throw new Error(data.error || 'Não foi possível enviar o e-mail.');
        setNotice(data.message || 'Verifique sua caixa de entrada.');
        setBusy(false);
        return;
      }

      if (mode === 'reset') {
        const r = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            newPassword: password,
            confirmation,
            recoveryToken,
            code: recoveryCode,
          }),
        });
        const data = (await r.json()) as { error?: string; message?: string };
        if (!r.ok) throw new Error(data.error || 'Não foi possível redefinir a senha.');
        setPassword('');
        setConfirmation('');
        setRecoveryToken('');
        setRecoveryCode('');
        setMode('login');
        setNotice(data.message || 'Senha redefinida! Entre com sua nova senha.');
        setBusy(false);
        return;
      }

      if (mode === 'register' && password !== confirmation) {
        throw new Error('As senhas não conferem.');
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = mode === 'login' ? { email, password } : { name, email, password, confirmation };
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await r.json()) as { error?: string; pendingApproval?: boolean; message?: string };
      if (!r.ok) throw new Error(data.error || 'Não foi possível autenticar.');
      if (data.pendingApproval) {
        setMode('login');
        setPassword('');
        setConfirmation('');
        setNotice(data.message || 'Cadastro realizado. Aguarde a ativação da sua conta pelo CEO.');
        setBusy(false);
        return;
      }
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
              : mode === 'register'
                ? 'Crie sua conta. O primeiro cadastro assume como CEO; os demais entram como Colaborador até o CEO liberar edição.'
                : mode === 'forgot'
                  ? 'Informe seu e-mail para receber o link de redefinição de senha.'
                  : 'Defina uma nova senha para sua conta.'}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            <button
              type="button"
              className={'btn ' + (mode === 'login' ? 'primary' : '')}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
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
                setNotice('');
              }}
            >
              <UserPlus size={16} />
              Cadastrar
            </button>
          </div>
        )}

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

          {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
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
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <label>
              {mode === 'reset' ? 'Nova senha' : 'Senha'}
              <input
                type="password"
                name="password"
                required
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Sua senha' : 'Mínimo de 8 caracteres'}
                disabled={busy}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
          )}

          {(mode === 'register' || mode === 'reset') && (
            <label>
              Confirmar senha
              <input
                type="password"
                name="confirmation"
                required
                minLength={8}
                maxLength={128}
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                placeholder="Repita a senha"
                disabled={busy}
                autoComplete="new-password"
              />
            </label>
          )}

          {error && (
            <p className="form-error" role="alert" style={{ marginBottom: 12 }}>
              {error}
            </p>
          )}
          {notice && (
            <p className="business-success" role="status" style={{ marginBottom: 12 }}>
              {notice}
            </p>
          )}

          <button type="submit" className="btn primary full" disabled={busy}>
            {mode === 'forgot' ? <Mail size={16} /> : mode === 'reset' ? <KeyRound size={16} /> : <LockKeyhole size={16} />}
            {busy
              ? 'Aguarde…'
              : mode === 'login'
                ? 'Entrar no RitClean'
                : mode === 'register'
                  ? 'Criar conta'
                  : mode === 'forgot'
                    ? 'Enviar link de redefinição'
                    : 'Salvar nova senha'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              className="text-btn"
              style={{ marginTop: 12 }}
              onClick={() => {
                setMode('forgot');
                setError('');
                setNotice('');
              }}
            >
              Esqueci minha senha
            </button>
          )}

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              className="text-btn"
              style={{ marginTop: 12 }}
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
            >
              Voltar para o login
            </button>
          )}
        </form>
      </section>
    </main>
  );
}
