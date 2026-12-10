'use client';
import {useState} from 'react';
import {useLeadership} from './leadership';
import {isLeader,type Command,type Workspace} from '../lib/model';
import {needsNoteAcknowledgement} from '../lib/important-notes';
export function OperationConfirm({
  command,
  w,
  currentUserName,
  done,
}: {
  command: Command;
  w: Workspace;
  currentUserName?: string;
  done: (c: Command | null) => void;
}) {
  const a = w.activities.find((a) => a.id === command.id);
  const p = w.people.find((p) => p.id === (command.ownerId ?? a?.ownerId));
  const activityStart = command.type === 'startActivity' || (command.type === 'timer' && !a?.timer);
  const start = command.type === 'startDay' || activityStart;
  const project = w.projects.find((p) => p.id === a?.projectId);
  const notesRequired = activityStart && !!p && needsNoteAcknowledgement(project, p.id);
  const returning = command.type === 'endBreak';
  const leaderStart = activityStart && isLeader(p);
  const matchedUser =
    !!currentUserName &&
    !!p &&
    (p.name.trim().toLowerCase() === currentUserName.trim().toLowerCase() ||
      currentUserName.trim().toLowerCase().startsWith(p.name.trim().toLowerCase() + ' '));
  const { leader } = useLeadership();
  const [name, setName] = useState(leaderStart || matchedUser || leader ? (p?.name ?? '') : '');
  const leaderNames = ['Rafael', 'Alice', 'Raquel'];
  const selectableNames = Array.from(
    new Set([p?.name, ...leaderNames].filter((n): n is string => !!n)),
  );
  const validName = !!name && (name === p?.name || (leader && leaderNames.includes(name)));
  const [readKey, setReadKey] = useState('');
  const noteKey = JSON.stringify([project?.id, project?.importantNotesUpdatedAt, project?.importantNotes, p?.id, name]);
  const read = readKey === noteKey;
  return (
    <div className="overlay leadership-overlay">
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="operation-title">
        <div className="modal-head">
          <h2 id="operation-title">
            {notesRequired
              ? 'Leia antes de iniciar'
              : start
                ? 'Confirme quem vai iniciar'
                : returning
                  ? 'Você voltou da pausa?'
                  : command.type === 'ready'
                    ? 'Confirmar conclusão'
                    : command.type === 'endDay'
                      ? 'Encerrar jornada'
                      : 'Registrar motivo da pausa'}
          </h2>
        </div>
        <form
          className="modal-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (notesRequired && !read) return;
            const f = new FormData(e.currentTarget);
            done({
              ...command,
              confirmedName: name,
              ...(returning
                ? { returnConfirmed: true }
                : !start && command.type !== 'ready' && command.type !== 'endDay'
                  ? { reason: f.get('reason') ?? command.reason }
                  : {}),
              ...(notesRequired
                ? {
                    notesRead: true,
                    notesReadText: project!.importantNotes,
                    notesReadUpdatedAt: project!.importantNotesUpdatedAt ?? '',
                  }
                : {}),
            });
          }}
        >
          {start ? (
            <>
              <p>
                {command.type === 'startDay' ? 'Você vai iniciar a jornada de' : 'Esta atividade está atribuída a'}{' '}
                <strong>{p?.name}</strong>. Confirme seu nome para continuar.
              </p>
              {notesRequired && (
                <section className="note-reading" aria-label="Anotações importantes para leitura">
                  <h3>Anotações importantes · {project?.name}</h3>
                  <p>Leia todo o conteúdo. Sua ciência ficará registrada com nome, data e a versão desta anotação.</p>
                  <div className="note-reading-text" tabIndex={0}>
                    {project?.importantNotes}
                  </div>
                </section>
              )}
              {!leaderStart && (
                <label>
                  Meu nome
                  <select
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setReadKey('');
                    }}
                    required
                    autoFocus
                  >
                    <option value="">Selecione seu nome</option>
                    {selectableNames.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )}
              {name && !validName && (
                <p role="alert">Escolha a sua própria aba. Esta atividade pertence a {p?.name}.</p>
              )}
              {notesRequired && (
                <label className="note-reading-check">
                  <input
                    type="checkbox"
                    checked={read}
                    onChange={(e) => setReadKey(e.target.checked ? noteKey : '')}
                    required
                    disabled={!validName}
                  />
                  Li todas as anotações importantes e estou ciente.
                </label>
              )}
            </>
          ) : (
            <>
              {returning ? (
                <p>Confirme seu retorno. Depois, dê start na próxima atividade.</p>
              ) : (
                !['ready', 'endDay'].includes(command.type) && (
                  <label>
                    Motivo da pausa
                    <input name="reason" defaultValue={String(command.reason ?? '')} required maxLength={300} autoFocus />
                  </label>
                )
              )}
              <p>Confirmação de {p?.name}, responsável por este registro.</p>
              <label>
                Meu nome
                <select value={name} onChange={(e) => setName(e.target.value)} required>
                  <option value="">Selecione</option>
                  {selectableNames.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="form-footer">
            <button type="button" className="btn" onClick={() => done(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn primary" disabled={!validName || (notesRequired && !read)}>
              {notesRequired
                ? 'Confirmar ciência e iniciar'
                : start
                  ? 'Confirmar e iniciar'
                  : returning
                    ? 'Voltei · encerrar pausa'
                    : command.type === 'ready'
                      ? 'Confirmar conclusão'
                      : command.type === 'endDay'
                        ? 'Confirmar encerramento'
                        : 'Confirmar pausa'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
export function dailyMotivation(name:string,day:string){const phrases=['Você é capaz de chegar ao Diamond. Comece com foco, preserve a qualidade e avance uma entrega de cada vez.','Seu próximo avanço começa nesta atividade. Confie no seu repertório e transforme foco em uma boa entrega.','Hoje é uma nova oportunidade de superar sua marca. Organização, capricho e ritmo levam você mais longe.','Você tem espaço para crescer. Faça cada minuto contar, com atenção ao que realmente melhora o projeto.','O nível Diamond é um caminho possível. Concentre-se no próximo passo e reconheça cada conquista.','Seu talento ganha força com constância. Trabalhe com intenção e descubra um ritmo cada vez melhor.','Uma entrega bem resolvida abre espaço para a próxima. Você consegue avançar com agilidade e qualidade.','Confie no que você sabe e mantenha a curiosidade. Hoje você pode encontrar uma solução ainda melhor.','A meta inspira; seu cuidado dá valor à entrega. Siga com foco e construa seu melhor resultado.','Pequenos avanços também contam. Organize a atividade, comece e deixe seu trabalho mostrar sua evolução.','Você merece reconhecer o próprio progresso. Busque o Diamond com consistência e boas decisões.','Há potencial em cada novo dia. Use sua criatividade para simplificar, resolver e entregar bem.','Seu melhor ritmo combina clareza e atenção. Você é capaz de fazer mais sem abrir mão do capricho.','Mais uma chance de evoluir como designer. Transforme a primeira atividade em um bom começo.'];const index=Math.floor(Date.parse(day+'T12:00:00Z')/86400000)+[...name].reduce((n,c)=>n+c.charCodeAt(0),0);return name+', '+phrases[index%phrases.length].replace(/^./,x=>x.toLowerCase());}
