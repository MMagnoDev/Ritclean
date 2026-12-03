'use client';
import { useState } from 'react';
import { Zap } from 'lucide-react';
import type { Activity, Command } from '../lib/model';

type Mutate = (c: Command, message?: string) => Promise<boolean>;

export function UrgentBadge({ a }: { a: Activity }) {
  return a.urgent ? (
    <span className="urgent-badge" title={'Marcado como urgente por ' + a.urgent.by}>
      <Zap size={12} fill="currentColor" aria-hidden="true" />
      Urgente
    </span>
  ) : null;
}

export function UrgencyControl({
  a,
  mutate,
  busy,
}: {
  a: Activity;
  mutate: Mutate;
  busy: boolean;
  configure?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="urgency-control">
      <button
        type="button"
        className="urgency-trigger"
        disabled={busy}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <Zap size={15} />
        {expanded ? 'Cancelar alteração de urgência' : a.urgent ? 'Remover etiqueta Urgente' : 'Marcar como urgente'}
      </button>
      {expanded && (
        <form
          className="urgency-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await mutate(
              { type: 'setUrgency', id: a.id, urgent: !a.urgent },
              a.urgent
                ? 'Etiqueta Urgente removida. Alteração registrada no histórico.'
                : 'Etiqueta Urgente aplicada. Alteração registrada no histórico.',
            );
            if (ok) setExpanded(false);
          }}
        >
          <h3>{a.urgent ? 'Remover urgência deste card' : 'Destacar este card como urgente'}</h3>
          <p>A etiqueta vale para esta etapa e mantém as datas, o status e as métricas do trabalho.</p>
          <button type="submit" className="btn urgent-action" disabled={busy}>
            {busy ? 'Salvando…' : a.urgent ? 'Confirmar remoção' : 'Confirmar urgência'}
          </button>
        </form>
      )}
    </section>
  );
}
