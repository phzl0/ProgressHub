import React, { useState } from 'react';
import { Bell, Menu, Search, UserRound } from 'lucide-react';
import { formatDate } from './api';

const normalize = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
export default function WorkspaceHeader({ data, me, menu, onMenu, onFind, onProfile, onActivities }) {
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState(null);
  const available = data && !data.locked;
  const search = normalize(query.trim());
  const results = !available || !search ? [] : [
    ...data.members.map(item => ({ item, type: 'members', label: item.name, kind: 'Participante', id: item.githubId })),
    ...data.projects.map(item => ({ item, type: 'projects', label: item.name, kind: 'Projeto', id: item._id })),
    ...data.activities.map(item => ({ item, type: 'activities', label: item.title, kind: 'Atividade', id: item._id }))
  ].filter(result => normalize(`${result.label} ${result.item.login || ''} ${result.item.repository || ''}`).includes(search)).slice(0, 8);
  const notices = !available ? [] : data.role === 'owner'
    ? data.submissions.filter(s => !s.reviewedAt).slice(0, 8).map(s => ({ id: s._id, title: 'Entrega aguardando avaliação', detail: data.activities.find(a => a._id === s.activityId)?.title || 'Atividade', itemId: s.activityId }))
    : data.activities.filter(a => !data.submissions.some(s => s.activityId === a._id) && new Date(a.dueAt).getTime() <= Date.now() + 7 * 86400000).slice(0, 8).map(a => ({ id: a._id, title: a.title, detail: `Entrega pendente · ${formatDate(a.dueAt)}`, itemId: a._id }));
  const close = () => { setPanel(null); setQuery(''); };
  return <header className="env-topbar" onKeyDown={e => { if (e.key === 'Escape') close(); }}>
    <button type="button" className="env-menu env-icon-button" aria-label="Abrir menu do ambiente" aria-expanded={menu} onClick={onMenu}><Menu size={20}/></button>
    <div className="env-search">
      <Search size={18} aria-hidden="true" />
      <input type="search" aria-label="Buscar no ambiente" placeholder="Buscar no ambiente" value={query} disabled={!available} onFocus={() => setPanel('search')} onChange={e => { setQuery(e.target.value); setPanel('search'); }} />
      {panel === 'search' && search && <section className="env-header-popover" aria-label="Resultados da busca">
        {results.length ? results.map(result => <button type="button" key={`${result.type}-${result.id}`} onClick={() => { onFind(result); close(); }}><span>{result.label}</span><small>{result.kind}</small></button>) : <p>Nenhum resultado para “{query}”.</p>}
      </section>}
    </div>
    <div className="env-header-actions">
      <button type="button" className="env-icon-button" aria-label="Notificações do ambiente" aria-expanded={panel === 'notices'} disabled={!available} onClick={() => setPanel(panel === 'notices' ? null : 'notices')}><Bell size={20}/>{notices.length > 0 && <span className="env-notice-count">{notices.length}</span>}</button>
      <button type="button" className="env-icon-button env-account-button" aria-label="Meu perfil" disabled={!me} onClick={() => { close(); onProfile(); }}>{me?.picture ? <img src={me.picture} alt=""/> : <UserRound size={20}/>}<span>{me?.login || 'Perfil'}</span></button>
      {panel === 'notices' && available && <section className="env-header-popover" aria-label="Avisos do ambiente"><h2>Avisos do ambiente</h2>{notices.length ? notices.map(item => <button type="button" key={item.id} onClick={() => { onActivities(item.itemId); close(); }}><span>{item.title}</span><small>{item.detail}</small></button>) : <p>Nenhum aviso pendente.</p>}</section>}
    </div>
  </header>;
}
