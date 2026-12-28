import React, { useEffect, useState } from 'react';
import { Award, CalendarDays, Flag, Target, Trophy, Zap } from 'lucide-react';
import useCommunityData from './useCommunityData';

const numbers = new Intl.NumberFormat('pt-BR');
export function seasonDeadline(period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) return null;
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1));
}
export function seasonName(period) {
  const end = seasonDeadline(period);
  if (!end) return period || '';
  return new Date(end.getTime() - 86400000).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
export function SeasonBanner({ period, position }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!seasonDeadline(period)) return;
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [period]);
  const end = seasonDeadline(period);
  if (!end) return null;
  const hours = Math.max(0, Math.ceil((end.getTime() - now) / 3600000));
  const left = hours > 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h restantes` : hours > 0 ? `${hours}h restantes` : 'Temporada encerrada';
  return <section className="arena-season" aria-label="Temporada em destaque">
    <div className="arena-season-emblem"><Flag size={24} aria-hidden="true" /></div>
    <div className="arena-season-title"><p>ARENA DE CONTRIBUIÇÕES</p><h2>Temporada de {seasonName(period)}</h2><span><CalendarDays size={16} aria-hidden="true" /> {left}</span></div>
    <div className="arena-season-actions"><span><Trophy size={16} aria-hidden="true" /> {position ? `#${numbers.format(position)} · Sua posição` : 'Sem posição registrada'}</span><a href="#ranking/community" className="ql-button ql-button-secondary">Missão comunitária</a></div>
  </section>;
}
export function chooseNext(items = [], isComplete = item => item.unlocked) {
  return [...items].filter(item => !isComplete(item) && Number.isFinite(item.progress))
    .sort((a, b) => b.progress - a.progress)[0] || null;
}
export function ProgressHighlights({ enabled, revision }) {
  const [attempt, retry] = useState(0);
  const version = `${revision ?? ''}:${attempt}`;
  const missions = useCommunityData('/missions', enabled, version);
  const achievements = useCommunityData('/achievements', enabled, version);
  if (!enabled) return null;
  const active = (missions.data?.missions || []).filter(m => !m.previousPeriod && !m.awarded);
  const mission = active.find(m => m.completedAt) || chooseNext(active, m => m.awarded);
  const achievement = chooseNext(achievements.data?.achievements || []);
  const retryObjectives = () => retry(count => count + 1);
  return <section className="ql-panel arena-next" aria-label="Próximos objetivos">
    <div className="ql-panel-head"><div><p className="ql-eyebrow">CONTINUE SUA EVOLUÇÃO</p><h2>Próximos objetivos</h2></div><Zap size={20} aria-hidden="true" /></div>
    <div className="arena-next-grid">
      {!missions.data && !missions.error ? <ObjectiveSkeleton label="Carregando missões" /> : <Objective icon={Target} label="Missão em andamento" title={mission?.title || mission?.description} xp={mission?.xp} progress={mission?.progress} href="#missions" action={mission?.completedAt ? 'Resgatar na aba Missões' : 'Ver missões'} empty={missions.error ? 'Missões indisponíveis agora.' : 'Nenhuma missão pendente.'} onRetry={missions.error && !mission ? retryObjectives : undefined}/>}
      {!achievements.data && !achievements.error ? <ObjectiveSkeleton label="Carregando conquistas" /> : <Objective icon={Award} label="Próxima conquista" title={achievement?.name} xp={achievement?.xp} progress={achievement?.progress} href={achievement ? `#progress/achievements?achievement=${encodeURIComponent(achievement.id)}` : '#progress/achievements'} action="Ver conquistas" empty={achievements.error ? 'Conquistas indisponíveis agora.' : 'Nenhuma conquista pendente.'} onRetry={achievements.error && !achievement ? retryObjectives : undefined}/>}
    </div>
  </section>;
}
function ObjectiveSkeleton({ label }) {
  return <span className="arena-next-skeleton" role="status" aria-label={label} />;
}
function Objective({ icon: Icon, label, title, xp, progress, href, action, empty, onRetry }) {
  const value = Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : null;
  return <article className="arena-objective">
    <div className="arena-objective-top"><span>{label}</span><Icon size={18} aria-hidden="true" /></div>
    <h3>{title || empty}</h3>
    {title && value !== null && <><div className="arena-objective-values"><span>{value}% concluído</span>{xp > 0 && <strong>+{numbers.format(xp)} XP</strong>}</div><div className="ql-xp-track" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{width: `${value}%`}} /></div></>}
    {onRetry ? <button type="button" className="ql-button ql-button-secondary" onClick={onRetry}>Tentar novamente</button> : <a href={href} className="ql-text-link">{action} →</a>}
  </article>;
}
