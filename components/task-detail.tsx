'use client';
import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { activeDay } from '../lib/day-tracking';
import { productionStartBlock } from '../lib/production-day';
import { safeHref } from '../lib/utils';
import {
  awaitingPlan,
  dateKey,
  hours,
  inProduction,
  isClosed,
  isHolding,
  isLeader,
  isProjectFinalized,
  minutes,
  revisions,
  STAGES,
  STATUS,
  type Activity,
  type Workspace,
} from '../lib/model';
import { ActivityTimer } from './activity-timer';
import { BriefingPanel, StageFilesPanel } from './client-files';
import { DailyTime } from './daily-time-summary';
import { Avatar, Badge, displayDate, Modal, PageBadge, shortDate, type Mutate } from './dashboard-shared';
import { LeadershipGate, useLeadership } from './leadership';
import { MoveControl } from './move-card';
import { ContractEditor } from './project-contract';
import { PackageBadge, PackageSelector, ProjectTextPanel } from './project-details';
import { ProjectNameEditor } from './project-name';
import { ReassignControl } from './reassign';
import { ActivityPlanningForm, ServiceSummary } from './service-catalog';
import { CardCorrections } from './task-correction';
import { TimeAuditPanel } from './time-audit';
import { DeleteCard } from './trash';
import { UrgencyControl, UrgentBadge } from './urgency';
import { DeliveryActions, MaterialResult, ProjectJourney } from './workflow';

export function TaskDetail({
  a,
  w,
  mutate,
  busy,
  close,
  open,
  initialTab,
  configureSecurity,
  fileRequest,
}: {
  fileRequest: number;
  configureSecurity: () => void;
  a: Activity;
  w: Workspace;
  mutate: Mutate;
  busy: boolean;
  close: () => void;
  open: (id: string, tab?: string) => void;
  initialTab: string;
}) {
  const { leader, ceo, unlock } = useLeadership();
  const [tab, setTab] = useState(initialTab);
  const [edit, setEdit] = useState(false);
  const [prevKey, setPrevKey] = useState(`${a.id}|${initialTab}|${fileRequest}`);
  const nextKey = `${a.id}|${initialTab}|${fileRequest}`;
  if (nextKey !== prevKey) {
    setPrevKey(nextKey);
    setEdit(false);
    setTab(initialTab);
  }

  const p = w.projects.find((p) => p.id === a.projectId);
  const person = w.people.find((p) => p.id === a.ownerId);
  if (!p || !person) return null;

  const next = w.activities.find((x) => !x.correction && x.projectId === p.id && x.id !== a.id && !isClosed(x));
  const events = w.events.filter((e) => e.activityId === a.id).slice().reverse();

  return (
    <Modal title={p.name} subtitle={p.agency + ' · ' + STAGES[a.stage]} onClose={close} wide>
      <div className="detail-layout">
        <div className="detail-main">
          <div className="detail-status">
            <PageBadge page={p.agency} />
            <Badge status={a.status} />
            <UrgentBadge a={a} />
            {revisions(a) > 0 && (
              <span className="revision-tag">
                <RotateCcw size={12} />
                {revisions(a)} rodada{revisions(a) > 1 ? 's' : ''} de alteração
              </span>
            )}
          </div>
          <ProjectNameEditor key={p.id} project={p} mutate={mutate} busy={busy} />
          <ContractEditor project={p} mutate={mutate} busy={busy} />
          {leader ? (
            <PackageSelector project={p} mutate={mutate} busy={busy} />
          ) : (
            <PackageBadge name={p.packageName} hasDeposit={p.hasDeposit} />
          )}
          <ReassignControl key={a.id + '-' + a.ownerId} a={a} w={w} mutate={mutate} busy={busy} />
          <CardCorrections key={'correction-' + a.id} a={a} w={w} mutate={mutate} busy={busy} open={open} />
          {!a.correction && (
            <MoveControl
              key={'move-' + a.id + '-' + a.status}
              a={a}
              w={w}
              mutate={mutate}
              busy={busy}
              configure={configureSecurity}
              open={open}
            />
          )}
          <UrgencyControl key={'urgency-' + a.id} a={a} mutate={mutate} busy={busy} configure={configureSecurity} />
          {ceo && <DeleteCard a={a} w={w} mutate={mutate} busy={busy} close={close} configure={configureSecurity} />}
          <div className="detail-tabs">
            <button type="button" className={tab === 'activity' ? 'selected' : ''} onClick={() => setTab('activity')}>
              Atividade
            </button>
            <button type="button" className={tab === 'briefing' ? 'selected' : ''} onClick={() => setTab('briefing')}>
              <FileText size={13} />
              Briefing
            </button>
            <button type="button" className={tab === 'files' ? 'selected' : ''} onClick={() => setTab('files')}>
              <Paperclip size={13} />
              Arquivos
            </button>
            <button type="button" className={tab === 'notes' ? 'selected' : ''} onClick={() => setTab('notes')}>
              Anotações importantes{p.importantNotes?.trim() && <span>1</span>}
            </button>
            <button type="button" className={tab === 'promises' ? 'selected' : ''} onClick={() => setTab('promises')}>
              Promessas e condições{p.specialConditions?.trim() && <span>1</span>}
            </button>
            <button type="button" className={tab === 'journey' ? 'selected' : ''} onClick={() => setTab('journey')}>
              Percurso
            </button>
            <button type="button" className={tab === 'history' ? 'selected' : ''} onClick={() => setTab('history')}>
              Histórico <span>{events.length}</span>
            </button>
          </div>
          {tab === 'activity' ? (
            <>
              <div className="project-page-field">
                <label htmlFor="project-page">Página do cliente</label>
                <select
                  id="project-page"
                  value={p.agency}
                  disabled={busy || !leader}
                  onChange={(e) => mutate({ type: 'projectPage', id: p.id, agency: e.target.value }, 'Página do cliente atualizada.')}
                >
                  <option>Clean</option>
                  <option>Minimum</option>
                  <option>Interno</option>
                  <option>A definir</option>
                  {!['Clean', 'Minimum', 'Interno', 'A definir'].includes(p.agency) && <option>{p.agency}</option>}
                </select>
              </div>
              <div className="detail-person-row">
                <div className="inline-person">
                  <Avatar person={person} />
                  <div>
                    <small>RESPONSÁVEL</small>
                    <strong>{person.name}</strong>
                  </div>
                </div>
                <div className="detail-deadline">
                  <small>PRAZO DE ENTREGA</small>
                  <strong className={a.due < dateKey() && !isClosed(a) ? 'text-orange' : ''}>
                    {shortDate(a.due)}
                    <Calendar size={14} />
                  </strong>
                </div>
              </div>
              {p.driveFolderUrl && (
                <p style={{ marginBottom: 12 }}>
                  <a className="btn" href={safeHref(p.driveFolderUrl, '#')} target="_blank" rel="noopener noreferrer">
                    Abrir pasta do cliente no Google Drive
                  </a>
                </p>
              )}
              {!isHolding(person) && <ActivityTimer a={a} />}
              {a.dueAt && (
                <p className="field-help">
                  Entrega em 24 horas: {new Date(a.dueAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                </p>
              )}
              <p className="field-help">
                Contador exclusivo da execução atual. Ao concluir, o tempo fica no histórico e a próxima fase começa do zero.
              </p>
              {inProduction(a) && (() => {
                const ownerDay = !isLeader(person) ? activeDay(w, a.ownerId) : undefined;
                const onBreak = ownerDay?.segments.at(-1)?.kind === 'break' && !ownerDay.segments.at(-1)?.endedAt;
                const breakReason = onBreak ? ownerDay?.segments.at(-1)?.label : '';
                return (
                  <>
                    {!a.timer && onBreak && (
                      <p className="field-help">
                        Em pausa{breakReason ? ` (${breakReason})` : ''}. Você pode voltar da pausa direto por este card.
                      </p>
                    )}
                    {!a.timer && productionStartBlock(w, a.id) && <p className="field-help">{productionStartBlock(w, a.id)}</p>}
                    {!isLeader(person) && !a.timer && !ownerDay && (
                      <p className="field-help">Inicie as atividades do dia na sua aba antes de dar start neste trabalho.</p>
                    )}
                    <div className="timer-controls">
                      <button
                        type="button"
                        disabled={
                          busy ||
                          (!a.timer && !!productionStartBlock(w, a.id)) ||
                          (!a.timer && !isLeader(person) && !ownerDay)
                        }
                        className={'btn ' + (a.timer ? 'dark' : '')}
                        onClick={() =>
                          mutate(
                            { type: 'timer', id: a.id, ...(onBreak && !a.timer ? { returnConfirmed: true } : {}) },
                            a.timer
                              ? 'Cronômetro pausado.'
                              : onBreak
                                ? 'Pausa encerrada e atividade iniciada.'
                                : 'Cronômetro iniciado para ' + person.name.split(' ')[0] + '.',
                          )
                        }
                      >
                        {a.timer ? <Pause size={16} /> : <Play size={16} />}{' '}
                        {a.timer ? 'Pausar atividade' : onBreak ? 'Voltar da pausa e iniciar' : 'Start atividade'}
                      </button>
                      {!a.timer && onBreak && (
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => mutate({ type: 'endBreak', ownerId: a.ownerId, returnConfirmed: true }, 'Pausa encerrada.')}
                        >
                          Encerrar pausa
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
              <TimeAuditPanel a={a} />
              <DailyTime w={w} ownerId={a.ownerId} />
              <ServiceSummary a={a} />
              <MaterialResult a={a} w={w} />
              {p.description && (
                <div className="detail-description">
                  <h3>Sobre o trabalho</h3>
                  <p>{p.description}</p>
                </div>
              )}
              <DeliveryActions
                files={() => setTab('files')}
                key={a.id + '-' + a.status}
                a={a}
                w={w}
                mutate={mutate}
                busy={busy}
                plan={() => setEdit(true)}
                configure={configureSecurity}
                open={open}
              />
              {isClosed(a) && !a.correction && (
                <div className="approved-box">
                  <CheckCircle2 size={23} />
                  <div>
                    <strong>
                      {isProjectFinalized(w, p.id)
                        ? 'Projeto finalizado!'
                        : a.status === 'approved'
                          ? 'Material aprovado'
                          : 'Etapa preservada no histórico'}
                    </strong>
                    <p>
                      {next
                        ? 'A próxima atividade já está no planejamento.'
                        : isProjectFinalized(w, p.id)
                          ? 'As entregas deste cliente foram encerradas. O projeto está em Projeto finalizado.'
                          : 'Esta etapa está concluída e o histórico foi preservado.'}
                    </p>
                    {next && (
                      <button type="button" className="text-btn" onClick={() => open(next.id)}>
                        Abrir {STAGES[next.stage]} <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}
              {!a.correction && (inProduction(a) || awaitingPlan(a)) && (
                <>
                  <button
                    type="button"
                    className="edit-link"
                    onClick={async () => {
                      if (leader || (await unlock())) setEdit(!edit);
                    }}
                  >
                    <SlidersHorizontal size={14} />
                    {edit ? 'Fechar planejamento' : 'Editar responsável, prazo e estimativa'}
                    <ChevronRight size={14} />
                  </button>
                  {edit && <ActivityPlanningForm a={a} w={w} mutate={mutate} busy={busy} done={() => setEdit(false)} />}
                </>
              )}
            </>
          ) : tab === 'briefing' ? (
            <BriefingPanel key={p.id} project={p} mutate={mutate} busy={busy} />
          ) : tab === 'files' ? (
            <StageFilesPanel key={a.id} project={p} activity={a} w={w} />
          ) : tab === 'notes' || tab === 'promises' ? (
            <ProjectTextPanel
              key={p.id + '-' + tab}
              project={p}
              section={tab === 'notes' ? 'important' : 'promises'}
              mutate={mutate}
              busy={busy}
            />
          ) : tab === 'journey' ? (
            <ProjectJourney a={a} w={w} open={open} />
          ) : !leader ? (
            <LeadershipGate />
          ) : (
            <div className="history">
              <h3>Movimentações da etapa</h3>
              {events.map((e) => (
                <div className="history-item" key={e.id}>
                  <span className="history-dot" />
                  <div>
                    <p>{e.text}</p>
                    <time>
                      {new Date(e.at).toLocaleString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  </div>
                </div>
              ))}
              <h3 className="history-time-heading">Registros de tempo</h3>
              {a.logs.map((l) => (
                <div className="time-log" key={l.id}>
                  <Clock3 size={15} />
                  <div>
                    <strong>{l.note || 'Tempo de trabalho'}</strong>
                    <small>
                      {l.kind === 'revision' ? 'Alteração' : 'Criação'} · {displayDate(dateKey(new Date(l.at)))}
                    </small>
                  </div>
                  <b>{hours(l.minutes)}</b>
                </div>
              ))}
              {!a.logs.length && <p className="muted">Nenhum tempo registrado nesta etapa.</p>}
            </div>
          )}
        </div>
        <aside className="detail-roadmap">
          <span className="eyebrow">JORNADA DO PROJETO</span>
          <h3>Um passo de cada vez.</h3>
          <div className="roadmap">
            {p.stages.map((s, i) => {
              const t = w.activities.find((x) => !x.correction && x.projectId === p.id && x.stage === s);
              const removed = w.deletionHistory?.findLast((r) => r.projectId === p.id && r.stage === s && !r.restoredAt);
              const done = t?.status === 'approved';
              const current = t?.id === a.id;
              return (
                <button
                  type="button"
                  className={(done ? 'done ' : '') + (current ? 'current' : '')}
                  key={s}
                  disabled={!t}
                  onClick={() => t && open(t.id)}
                >
                  <span>{done ? <Check size={13} /> : i + 1}</span>
                  <div>
                    <strong>{STAGES[s]}</strong>
                    <small>{t ? STATUS[t.status] : removed ? 'Card excluído · ver Lixeira' : 'Etapa disponível · opcional'}</small>
                    {t && <small>Entrega: {displayDate(t.due)}</small>}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="roadmap-note">
            <Sparkles size={16} />
            <p>O suporte escolhe o destino em Mover, com PIN. Cada cliente percorre apenas as etapas necessárias.</p>
          </div>
        </aside>
      </div>
    </Modal>
  );
}
