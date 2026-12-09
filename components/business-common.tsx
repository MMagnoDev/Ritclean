'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export const money = (c: number | null) =>
  c === null ? 'Pendente' : (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function useBusiness<T>(path: string) {
  const [record, setRecord] = useState<{ data: T; version: number } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const recordRef = useRef(record);
  useEffect(() => {
    recordRef.current = record;
  }, [record]);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const r = await fetch(path, { cache: 'no-store', signal: ac.signal });
      const v = (await r.json().catch(() => ({}))) as { data: T; version: number; error?: string };
      if (!r.ok) throw new Error(v.error || 'Não foi possível carregar.');
      setRecord((previous) => (previous && previous.version > v.version ? previous : v));
      setError('');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Não foi possível carregar.');
    }
  }, [path]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => {
      clearTimeout(t);
      abortRef.current?.abort();
    };
  }, [load]);

  async function save(command: Record<string, unknown>, message = 'Alteração salva.', files?: FormData) {
    const current = recordRef.current;
    if (!current || busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = JSON.stringify({ version: current.version, command });
      if (files) files.set('payload', payload);
      const r = await fetch(path, {
        method: 'POST',
        ...(files ? { body: files } : { headers: { 'Content-Type': 'application/json' }, body: payload }),
      });
      const v = (await r.json().catch(() => ({}))) as { data: T; version: number; error?: string };
      if (!r.ok) {
        if (r.status === 409) await load();
        throw new Error(v.error || 'Não foi possível salvar.');
      }
      setRecord((previous) => (previous && previous.version > v.version ? previous : v));
      setNotice(message);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { record, error, notice, busy, load, save };
}

export function BusinessMessage({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && (
        <p className="business-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="business-success" role="status">
          {notice}
        </p>
      )}
    </>
  );
}
