'use client';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div style={{ padding: '2rem', maxWidth: 560, margin: '3rem auto', fontFamily: 'system-ui, sans-serif' }}>
      <h2>Algo deu errado na interface</h2>
      <p style={{ color: '#666', margin: '0.75rem 0 1.25rem' }}>
        {error?.message || 'Ocorreu um erro inesperado ao renderizar esta tela.'}
      </p>
      <button
        type="button"
        className="btn primary"
        onClick={() => reset()}
      >
        Tentar novamente
      </button>
    </div>
  );
}
