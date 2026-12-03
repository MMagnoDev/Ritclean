'use client';
import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  Clock3,
  Download,
  HelpCircle,
  RotateCcw,
  Users,
} from 'lucide-react';
import { executionAverages, executionTotals } from '../lib/performance';
import { dateKey, firstPass, hours, metricActivities, STAGES, type Activity, type Workspace } from '../lib/model';
import { Avatar, Empty } from './dashboard-shared';
import { JourneyPeriods } from './journey-periods';
import { MonthlyMetricsArchive } from './monthly-history';
import { PerformancePanel } from './performance';
import { MovementMetrics } from './workflow';

export function ApprovalPanel({ activities, month, go }: { activities: Activity[]; month: string; go: () => void }) {
  const fp = firstPass(activities, month);
  return (
    <section className="panel approval-panel">
      <div className="panel-heading">
        <div>
          <h2>Menos voltas. Mais entregas.</h2>
          <p>Aprovação na primeira avaliação do mês</p>
        </div>
        <button type="button" className="icon-btn" onClick={go} title="Ver métricas" aria-label="Ver métricas">
          <ArrowUpRight size={19} />
        </button>
      </div>
      <div className="approval-body">
        <div
          className="donut"
          style={{
            background: fp.total ? `conic-gradient(#9275c6 0 ${fp.rate ?? 0}%, #f0d8c5 ${fp.rate ?? 0}% 100%)` : '#efedf3',
          }}
        >
          <div>
            <strong>{fp.rate === null ? '—' : fp.rate + '%'}</strong>
            <span>de primeira</span>
          </div>
        </div>
        <div className="approval-legend">
          <div>
            <i style={{ background: '#9275c6' }} />
            <span>Aprovadas de primeira</span>
            <b>{fp.approved}</b>
          </div>
          <div>
            <i style={{ background: '#f0d8c5' }} />
            <span>Precisaram de alteração</span>
            <b>{fp.total - fp.approved}</b>
          </div>
          <button type="button" onClick={go}>
            Explorar métricas <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </section>
  );
}

export function Metrics({
  activities,
  w,
  month,
  setMonth,
  person,
  stage,
  setStage,
  notify,
  open,
  openReport,
}: {
  openReport: (id: string, day: string) => void;
  open: (id: string, tab?: string) => void;
  activities: Activity[];
  w: Workspace;
  month: string;
  setMonth: (s: string) => void;
  person: string;
  stage: string;
  setStage: (s: string) => void;
  notify: (s: string) => void;
}) {
  const [selectedDay, setDay] = useState(dateKey());
  const day = selectedDay.startsWith(month) ? selectedDay : month === dateKey().slice(0, 7) ? dateKey() : month + '-01';
  const selectDay = (v: string) => {
    if (!v) return;
    setDay(v);
    if (!v.startsWith(month)) setMonth(v.slice(0, 7));
  };
  const fp = firstPass(activities, month);
  const logs = activities
    .filter((a) => !a.correction)
    .flatMap((a) => a.logs.filter((l) => dateKey(new Date(l.at)).startsWith(month)));
  const total = logs.reduce((s, l) => s + l.minutes, 0);
  const rework = logs.filter((l) => l.kind === 'revision').reduce((s, l) => s + l.minutes, 0);
  const rounds = activities.reduce(
    (s, a) => s + a.decisions.filter((d) => d.type === 'changes' && dateKey(new Date(d.at)).startsWith(month)).length,
    0,
  );
  const completed = activities.filter((a) => a.approvedAt && dateKey(new Date(a.approvedAt)).startsWith(month));
  const byStage = STAGES.map((name, i) => {
    const list = activities.filter((a) => !a.correction && a.stage === i);
    const f = firstPass(list, month);
    const l = list.flatMap((a) => a.logs.filter((l) => dateKey(new Date(l.at)).startsWith(month)));
    return {
      name,
      first: f,
      total: l.reduce((s, l) => s + l.minutes, 0),
      revision: l.filter((l) => l.kind === 'revision').reduce((s, l) => s + l.minutes, 0),
      average: executionTotals(executionAverages(w, month, person, String(i))).average,
      rounds: list.reduce(
        (s, a) => s + a.decisions.filter((d) => d.type === 'changes' && dateKey(new Date(d.at)).startsWith(month)).length,
        0,
      ),
    };
  });
  const maxStageTotal = Math.max(...byStage.map((s) => s.total), 1);

  function exportCsv() {
    const rows = [
      ['Atividade', 'Tempo no mês (min)', 'Tempo em alterações (min)', 'Avaliações', 'Aprovações de primeira', 'Taxa (%)', 'Rodadas de alteração'],
      ...byStage.map((s) => [
        s.name,
        Math.round(s.total),
        Math.round(s.revision),
        s.first.total,
        s.first.approved,
        s.first.rate ?? '',
        s.rounds,
      ]),
    ];
    const csvCell = (v: unknown) => {
      const s = String(v);
      const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const content = '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ritclean-metricas-' + month + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Relatório exportado.');
  }

  return (
    <>
      <JourneyPeriods openReport={openReport} w={w} person={person} stage={stage} day={day} onDay={selectDay} />
      <MonthlyMetricsArchive month={month} setMonth={setMonth} person={person}>
        <>
          <div className="section-toolbar">
            <div className="metric-filters">
              <label className="month-label">
                <CalendarDays size={16} />
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value || dateKey().slice(0, 7))}
                  aria-label="Mês das métricas"
                />
              </label>
              <select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Atividade das métricas">
                <option value="all">Todas as atividades</option>
                {STAGES.map((s, i) => (
                  <option value={i} key={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="btn" onClick={exportCsv}>
              <Download size={16} />
              Exportar relatório
            </button>
          </div>
          <PerformancePanel openReport={openReport} w={w} day={day} setDay={selectDay} month={month} person={person} stage={stage} open={open} />
          <div className="production-section-title">
            <div>
              <span className="eyebrow">QUALIDADE & TEMPO REGISTRADO</span>
              <h2>Aprovações e execução</h2>
            </div>
          </div>
          <div className="stats-grid metrics-summary">
            <div className="stat-card">
              <div className="stat-label">
                Aprovação na primeira entrega
                <CheckCheck size={18} />
              </div>
              <div className="stat-value">{fp.rate === null ? '—' : fp.rate + '%'}</div>
              <div className="stat-foot">
                {fp.approved} de {fp.total} primeiras avaliações
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">
                Tempo de execução
                <Clock3 size={18} />
              </div>
              <div className="stat-value time-value">{hours(total)}</div>
              <div className="stat-foot">Horas registradas no mês selecionado</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">
                Tempo em alterações
                <RotateCcw size={18} />
              </div>
              <div className="stat-value time-value">{hours(rework)}</div>
              <div className="stat-foot">
                {rounds} rodadas · {total ? Math.round((rework / total) * 100) : 0}% do tempo total
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">
                Etapas aprovadas
                <CheckCircle2 size={18} />
              </div>
              <div className="stat-value">{completed.length}</div>
              <div className="stat-foot">Etapas com aprovação no mês selecionado</div>
            </div>
          </div>
          <div className="metrics-charts">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Onde o tempo acontece</h2>
                  <p>Horas registradas por atividade no mês</p>
                </div>
                <Clock3 size={19} />
              </div>
              <div className="chart-legend">
                <span>
                  <i style={{ background: '#a58ccf' }} />
                  Criação
                </span>
                <span>
                  <i style={{ background: '#e6ad87' }} />
                  Alterações
                </span>
              </div>
              <div className="horizontal-bars">
                {byStage
                  .filter((s) => s.total > 0)
                  .map((s) => (
                    <div className="horizontal-bar-row" key={s.name}>
                      <span>{s.name}</span>
                      <div className="horizontal-bar-track">
                        <span style={{ width: ((s.total - s.revision) / maxStageTotal) * 100 + '%' }} />
                        <span style={{ width: (s.revision / maxStageTotal) * 100 + '%', background: '#e6ad87' }} />
                      </div>
                      <b>{hours(s.total)}</b>
                    </div>
                  ))}
                {!total && (
                  <Empty text="Ainda sem horas neste mês." sub="Registre tempo nas atividades para acompanhar a distribuição." />
                )}
              </div>
            </section>
            <ApprovalPanel
              activities={activities}
              month={month}
              go={() => document.getElementById('activity-metrics')?.scrollIntoView({ behavior: 'smooth' })}
            />
          </div>
          <section className="panel metrics-table-panel" id="activity-metrics">
            <div className="panel-heading">
              <div>
                <h2>Qualidade por atividade</h2>
                <p>Uma visão de cada etapa do seu processo.</p>
              </div>
              <span className="subtle-pill">{person === 'all' ? 'Todo o time' : w.people.find((p) => p.id === person)?.name}</span>
            </div>
            <div className="table-wrap borderless">
              <table>
                <thead>
                  <tr>
                    <th>Atividade</th>
                    <th>1ª aprovação</th>
                    <th>Com alteração na 1ª entrega</th>
                    <th>Rodadas</th>
                    <th>Tempo total no mês</th>
                    <th>Média por execução concluída</th>
                  </tr>
                </thead>
                <tbody>
                  {byStage
                    .filter((_, i) => stage === 'all' || i === Number(stage))
                    .map((s) => (
                      <tr key={s.name}>
                        <td>
                          <strong>{s.name}</strong>
                        </td>
                        <td>
                          <span className={'rate-pill' + (s.first.rate !== null && s.first.rate < 70 ? ' low' : '')}>
                            {s.first.rate === null ? '—' : s.first.rate + '%'}
                          </span>
                          <span className="table-sub">
                            {s.first.approved} de {s.first.total}
                          </span>
                        </td>
                        <td>
                          {s.first.total ? s.first.total - s.first.approved : '—'}{' '}
                          <span className="muted">{s.first.rate !== null ? `(${100 - s.first.rate}%)` : ''}</span>
                        </td>
                        <td>{s.rounds}</td>
                        <td>{hours(s.total)}</td>
                        <td>{s.average !== null ? hours(s.average) : '—'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
          {person === 'all' && (
            <section className="panel metrics-table-panel">
              <div className="panel-heading">
                <div>
                  <h2>Cada pessoa, seu ritmo</h2>
                  <p>Indicadores do time no mês selecionado.</p>
                </div>
                <Users size={19} />
              </div>
              <div className="table-wrap borderless">
                <table>
                  <thead>
                    <tr>
                      <th>Colaborador</th>
                      <th>Aprovação de primeira</th>
                      <th>Primeiras avaliações</th>
                      <th>Rodadas de alteração</th>
                      <th>Tempo registrado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {w.people.map((p) => {
                      const list = metricActivities(activities, p.id);
                      const f = firstPass(list, month);
                      return (
                        <tr key={p.id}>
                          <td>
                            <span className="inline-person">
                              <Avatar person={p} small />
                              <strong>{p.name}</strong>
                            </span>
                          </td>
                          <td>
                            <span className="rate-pill">{f.rate === null ? '—' : f.rate + '%'}</span>
                          </td>
                          <td>{f.total}</td>
                          <td>
                            {list.reduce(
                              (s, a) =>
                                s + a.decisions.filter((d) => d.type === 'changes' && dateKey(new Date(d.at)).startsWith(month)).length,
                              0,
                            )}
                          </td>
                          <td>
                            {hours(
                              list
                                .flatMap((a) => a.logs.filter((l) => dateKey(new Date(l.at)).startsWith(month)))
                                .reduce((s, l) => s + l.minutes, 0),
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <MovementMetrics activities={activities} month={month} w={w} person={person} />
          <div className="metrics-explainer">
            <HelpCircle size={18} />
            <p>
              <strong>Como calculamos:</strong> a aprovação de primeira considera apenas atividades com primeira decisão no mês. Rodadas contam cada
              pedido de alteração. O tempo soma os registros do mês; a média usa o tempo de cada execução concluída no período. O total do time usa
              todas as avaliações, sem fazer média das porcentagens individuais.
            </p>
          </div>
        </>
      </MonthlyMetricsArchive>
    </>
  );
}
