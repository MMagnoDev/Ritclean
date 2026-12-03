'use client';
import { useState } from 'react';
import { CustomProcessFields, ProductionEstimate } from './production-estimate';
import {
  CUSTOM_PROCESS_STAGE,
  manualEstimateStage,
  awaitingPlan,
  inProduction,
  type Activity,
  type Workspace,
  type Command,
} from '../lib/model';

export function ReassignControl({
  a,
  w,
  mutate,
  busy,
}: {
  a: Activity;
  w: Workspace;
  busy: boolean;
  mutate: (c: Command, message?: string) => Promise<boolean>;
}) {
  const [show, setShow] = useState(false);
  const manual = manualEstimateStage(a.stage) && !a.correction && (inProduction(a) || awaitingPlan(a));
  return (
    <section className="reassign-control">
      <div>
        <span>
          Responsável atual: <strong>{w.people.find((p) => p.id === a.ownerId)?.name}</strong>
        </span>
        <button type="button" className="btn" disabled={busy} onClick={() => setShow(!show)}>
          {show ? 'Cancelar' : 'Trocar responsável'}
        </button>
      </div>
      {show && (
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await mutate(
                {
                  type: 'reassign',
                  id: a.id,
                  ownerId: f.get('ownerId'),
                  ...(f.has('taskName') ? { taskName: f.get('taskName'), taskDescription: f.get('taskDescription') } : {}),
                  ...(manual ? { estimate: Number(f.get('estimate')) } : {}),
                },
                'Responsável alterado. Histórico e arquivos preservados.',
              )
            ) {
              setShow(false);
            }
          }}
        >
          <label>
            Novo responsável
            <select name="ownerId" required defaultValue="">
              <option value="" disabled>
                Selecione
              </option>
              {w.people
                .filter((p) => p.id !== a.ownerId && (!p.kind || p.agency === w.projects.find((p) => p.id === a.projectId)?.agency))
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          {manual && a.stage === CUSTOM_PROCESS_STAGE && <CustomProcessFields task={a.customProcess} disabled={busy} />}
          {manual && <ProductionEstimate minutes={a.estimate} disabled={busy} />}
          <p className="field-help">
            Mantém a etapa e o prazo. Se houver cronômetro ativo, ele será encerrado para o responsável atual.
          </p>
          <button type="submit" className="btn primary" disabled={busy}>
            Confirmar troca de responsável
          </button>
        </form>
      )}
    </section>
  );
}
