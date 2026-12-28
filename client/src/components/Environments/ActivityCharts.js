import React, { useState } from 'react';
import { ChartNoAxesCombined, GitCommitHorizontal } from 'lucide-react';
import { EmptyState, formatCount } from './DashboardPrimitives';

const dayMs = 86400000;
const dateLabel = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const metrics = { commits: 'Commits', pullRequests: 'PRs', issues: 'Issues' };
export function commitSeries(snapshots, days) {
  const collected = snapshots.filter(s => Array.isArray(s.commitsByDay) && Number.isFinite(Date.parse(s.to)));
  if (!collected.length) return [];
  const end = Math.floor(Math.max(...collected.map(s => Date.parse(s.to))) / dayMs);
  const start = end - days;
  const step = days === 7 ? 1 : days === 30 ? 5 : 7;
  const buckets = Array.from({ length: Math.ceil((days + 1) / step) }, (_, index) => {
    const first = start + index * step;
    const last = Math.min(end, first + step - 1);
    return { label: dateLabel.format(first * dayMs), detail: first === last ? dateLabel.format(first * dayMs) : `${dateLabel.format(first * dayMs)} a ${dateLabel.format(last * dayMs)}`, value: 0 };
  });
  for (const row of collected) for (const { day, count } of row.commitsByDay) {
    const index = Math.floor((Date.parse(day) / dayMs - start) / step);
    if (buckets[index] && Number.isFinite(count)) buckets[index].value += count;
  }
  return buckets;
}
export function CommitHistory({ snapshots, days, onCollect }) {
  const rows = commitSeries(snapshots, days);
  const maximum = Math.max(1, ...rows.map(row => row.value));
  return <section className="env-card env-chart-card">
    <h2><GitCommitHorizontal size={18}/> Evolução de commits</h2>
    <p className="env-muted">Commits registrados por {days === 7 ? 'dia' : 'intervalo'}, em UTC. Base: {snapshots.filter(s => Array.isArray(s.commitsByDay)).length} coleta(s) com histórico.</p>
    {!rows.length ? <EmptyState title="Histórico ainda indisponível" detail="Atualize os dados dos projetos para preencher o gráfico." action="Acompanhar participantes" onAction={onCollect} /> : <div className="env-chart-frame">
      <div className="env-chart-axis" aria-hidden="true"><span>{compact.format(maximum)}</span><span>0</span></div>
      <div className="env-chart-columns" aria-label="Commits ao longo do período">
        {rows.map(row => <div key={row.label} className="env-chart-column"><div className="env-chart-track"><button type="button" className="env-chart-bar" data-zero={row.value === 0 ? 'true' : undefined} style={{ '--bar-size': `${100 * row.value / maximum}%` }} aria-label={`${row.detail}: ${formatCount(row.value)} commits`}><span className="env-chart-tooltip" aria-hidden="true">{row.detail} · {formatCount(row.value)} commits</span></button></div><span className="env-chart-date">{row.label}</span></div>)}
      </div>
    </div>}
  </section>;
}
export function ParticipantComparison({ members, snapshots, onDetails }) {
  const [metric, setMetric] = useState('commits');
  const [page, setPage] = useState(1);
  const names = new Map(members.map(member => [member.githubId, member]));
  const rows = snapshots.filter(s => names.has(s.githubId)).sort((a, b) => b[metric] - a[metric]);
  const maximum = Math.max(1, ...rows.map(row => row[metric]));
  const pages = Math.max(1, Math.ceil(rows.length / 8));
  const current = Math.min(page, pages);
  return <section className="env-card env-chart-card">
    <div className="env-section-heading"><div><h2><ChartNoAxesCombined size={18}/> Atividade por participante</h2><p className="env-muted">Última coleta do período. Use os detalhes para comparar projetos, sem atribuir notas pela quantidade de atividade.</p></div><label>Indicador<select value={metric} onChange={e => {setMetric(e.target.value);setPage(1);}}>{Object.entries(metrics).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label></div>
    {!rows.length ? <EmptyState title="Nenhuma coleta no período" detail="Vincule projetos e use Atualizar na tabela de participantes." action="Ir à tabela" onAction={() => document.getElementById('env-participant-table')?.scrollIntoView()} /> : <>
      <div className="env-compare-list">{rows.slice((current - 1) * 8, current * 8).map(row => {
        const member = names.get(row.githubId);
        return <button className="env-compare-row" type="button" key={row.githubId} onClick={() => onDetails(member)} aria-label={`${member.name}: ${formatCount(row[metric])} ${metrics[metric]}${row.partial ? ', coleta parcial' : ''}. Ver dados`}>
          <span>{member.name}</span><span className="env-compare-track"><span style={{ width: `${100 * row[metric] / maximum}%` }}/></span><strong>{formatCount(row[metric])}</strong><span className="env-chart-tooltip" aria-hidden="true">{formatCount(row[metric])} {metrics[metric]}{row.partial ? ' · Parcial' : ''}</span>
        </button>;
      })}</div>
      <Pagination page={current} pages={pages} onPage={setPage} label="Páginas do gráfico" />
    </>}
  </section>;
}
export function Pagination({ page, pages, onPage, label }) {
  return <nav className="env-pagination" aria-label={label}><span aria-live="polite">Página {page} de {pages}</span><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Anterior</button><button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Próxima</button></nav>;
}
