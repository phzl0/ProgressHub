import React from 'react';
import { ArrowDownRight, ArrowUpRight, ChartNoAxesColumn, CircleAlert, Minus } from 'lucide-react';

const format = new Intl.NumberFormat('pt-BR');
export const formatCount = (value) => Number.isFinite(value) ? format.format(value) : '—';
export function comparison(snapshots, key) {
  if (!snapshots.length || snapshots.some(row => row.partial || !Number.isFinite(row[key]) || !Number.isFinite(row.previous?.[key]))) return null;
  const previous = snapshots.reduce((sum, row) => sum + row.previous[key], 0);
  const current = snapshots.reduce((sum, row) => sum + row[key], 0);
  return previous > 0 ? (current - previous) / previous : null;
}
export function MetricCards({ metrics }) {
  return <div className="env-stats">{metrics.map(({ label, value, icon: Icon, change }) => {
    const Trend = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus;
    const percent = change == null ? null : new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(change);
    return <article key={label} className="env-card env-metric">
      <div className="env-metric-heading"><span>{label}</span><Icon size={20} aria-hidden="true" /></div>
      <strong>{formatCount(value)}</strong>
      <span className={`env-trend${change > 0 ? ' is-up' : change < 0 ? ' is-down' : ''}`}><Trend size={16} aria-hidden="true" />{percent === null ? 'Sem comparação' : `${percent} vs. coleta anterior`}</span>
    </article>;
  })}</div>;
}
export function EmptyState({ icon: Icon = ChartNoAxesColumn, title, detail, action, onAction }) {
  return <div className="env-empty"><Icon aria-hidden="true" size={24} /><strong>{title}</strong><p>{detail}</p>{action && <button type="button" onClick={onAction}>{action}</button>}</div>;
}
export function LoadState({ error, onRetry }) {
  if (error) return <div className="env-card"><div role="alert"><EmptyState icon={CircleAlert} title="Não foi possível abrir o ambiente" detail={error} action="Tentar novamente" onAction={onRetry} /></div><a href="#environments">Voltar aos meus ambientes</a></div>;
  return <div role="status" aria-label="Carregando seu ambiente" className="env-loading"><div className="env-skeleton env-skeleton-title"/><div className="env-stats">{Array.from({ length: 5 }, (_, i) => <div key={i} className="env-skeleton env-skeleton-metric" />)}</div><div className="env-dashboard-grid"><div className="env-skeleton env-skeleton-chart"/><div className="env-skeleton env-skeleton-chart"/></div></div>;
}
