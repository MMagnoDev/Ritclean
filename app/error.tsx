'use client';

import { useEffect } from 'react';

function isChunkError(error?: Error): boolean {
  const msg = error?.message ?? '';
  return (
    error?.name === 'ChunkLoadError' ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg)
  );
}

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const chunk = isChunkError(error);

  useEffect(() => {
    if (!chunk) return;
    const key = 'ritclean_chunk_reload';
    const last = Number(sessionStorage.getItem(key) || '0');
    if (Date.now() - last > 10000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  }, [chunk]);

  return (
    <div style={{ padding: '2rem', maxWidth: 560, margin: '3rem auto', fontFamily: 'system-ui, sans-serif' }}>
      <h2>{chunk ? 'Nova versão disponível' : 'Algo deu errado na interface'}</h2>
      <p style={{ color: '#666', margin: '0.75rem 0 1.25rem' }}>
        {chunk
          ? 'O sistema foi atualizado. Recarregue a página para carregar a versão mais recente.'
          : error?.message || 'Ocorreu um erro inesperado ao renderizar esta tela.'}
      </p>
      <button
        type="button"
        className="btn primary"
        onClick={() => (chunk ? window.location.reload() : reset())}
      >
        {chunk ? 'Recarregar página' : 'Tentar novamente'}
      </button>
    </div>
  );
}
