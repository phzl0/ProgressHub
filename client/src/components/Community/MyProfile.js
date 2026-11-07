import FeaturedAchievements from './FeaturedAchievements';
import useCommunityData from './useCommunityData';
import ProfilePosts from './ProfilePosts';
import React, { useState } from 'react';
import HelpRequests from './HelpRequests';
import InventoryDialog from './InventoryDialog';
import { CosmeticAvatar, CosmeticTitle, CosmeticCover, ProfileCard } from './Appearance';
import ProjectShowcase from './ProjectShowcase';
import ProfileEditor from './ProfileEditor';
import ProfileDetails from './ProfileDetails';
import { Github, Award, Trophy, Zap, ArrowUpRight, ShieldCheck, LockKeyhole, Target } from 'lucide-react';
export default function MyProfile({ me, onSaved, onAppearanceSaved }) {
  const social=useCommunityData(`/profile-social?githubId=${me?.githubId||''}`,Boolean(me?.connected));
  const [editing, setEditing] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!me?.connected) return <section className="ql-panel ql-empty"><Github size={36} /><h2>Seu lugar na comunidade começa aqui.</h2><p>Entre com GitHub para ter seu perfil, conquistas e evolução.</p></section>;
  const career = me.career || me.stats || {};
  const number = (value) => (value || 0).toLocaleString('pt-BR');
  const progress = Math.min(100, Math.round((career.experience || 0) / (career.nextLevelXP || 200) * 100));
  return <div className="ql-my-profile">
    <ProfileCard appearance={me.appearance} rank={me.optedIn ? me.position : null} className="ql-panel ql-my-profile-hero"><CosmeticCover className="ql-my-profile-cover" appearance={me.appearance} banner={me.profile?.banner}><span className="ql-tag ql-purple-tag">{career.title || 'Explorador'} · NÍVEL {career.level || 1}</span><span className="ql-profile-cover-caption">CONSTRUA SUA HISTÓRIA.</span></CosmeticCover><div className="ql-my-profile-body"><div className="ql-my-profile-avatar"><CosmeticAvatar src={me.picture} alt={`Sua foto do GitHub: ${me.login}`} appearance={me.appearance} frame={me.appearance?.frame} size={115} /><span className="ql-profile-level">LVL {career.level || 1}</span></div><div className="ql-my-profile-identity"><p className="ql-eyebrow">MEU PERFIL</p><h2>{me.name || me.login}</h2><p>@{me.login}</p><div className="ql-profile-titles"><span className="ql-tag">{career.title || 'Explorador'}</span><CosmeticTitle appearance={me.appearance} title={me.appearance?.title} /><span className="ql-profile-achievement-count"><Award size={13} />{career.achievements?.length || 0} conquistas desbloqueadas</span><a href="#progress/achievements" className="ql-text-link">Ver conquistas <ArrowUpRight size={13} /></a></div><p className="ql-caption">{career.since ? `Evoluindo na comunidade desde ${career.since}.` : 'Cada contribuição começa uma nova conquista.'}</p></div><div className="ql-public-actions"><button className="ql-button ql-button-secondary" aria-expanded={appearanceOpen} onClick={() => setAppearanceOpen(open => !open)}>Personalizar aparência</button><button className="ql-button ql-button-secondary" onClick={() => { setEditing(true); setSaved(false); }}>Editar perfil</button>{me.optedIn && me.githubId ? <a className="ql-button" href={`#profile/${me.githubId}`}>Ver meu perfil público <ArrowUpRight size={16} /></a> : <a className="ql-button ql-button-secondary" href="#ranking">Participar e tornar público <ArrowUpRight size={16} /></a>}<a className="ql-back-link" href={`https://github.com/${me.login}`} target="_blank" rel="noreferrer"><Github size={14} />Meu GitHub <ArrowUpRight size={13} /></a></div></div><ProfileDetails profile={me.profile} /><div className="ph-follower-counts"><strong>{social.data?.followers||0} seguidores</strong><span>{social.data?.following||0} seguindo</span></div><div className="ql-profile-inline-stats"><ProfileMetric icon={Zap} label="XP de carreira" value={number(career.xp)} tone="green" /><ProfileMetric icon={Trophy} label="Posição atual" value={me.position ? `#${me.position}` : '—'} tone="gold" /><ProfileMetric icon={Award} label="Melhor posição final" value={career.bestPosition ? `#${career.bestPosition}` : '—'} tone="purple" /><ProfileMetric icon={Target} label="XP desta temporada" value={number(me.stats?.xp)} tone="blue" /></div><p className="ql-my-profile-visibility">{me.optedIn ? <ShieldCheck size={15} /> : <LockKeyhole size={15} />}{me.optedIn ? 'Seu resumo de carreira está visível para a comunidade.' : 'Seu perfil está privado. Você escolhe quando aparecer no ranking e disponibilizar a versão pública.'}</p></ProfileCard>
    {appearanceOpen && <InventoryDialog me={me} onClose={()=>setAppearanceOpen(false)} onEquipped={onAppearanceSaved} />}
    {editing && <ProfileEditor profile={me.profile} achievements={career.achievements || []} onCancel={() => setEditing(false)} onSaved={(profile, appearance) => { if (onSaved) onSaved(profile, appearance); setEditing(false); setSaved(true); }} />}
    {saved && <p className="ql-profile-saved" role="status">Perfil atualizado. Sua identidade está pronta para a comunidade.</p>}

    <section className="ql-panel"><div className="ql-panel-head"><div><p className="ql-eyebrow">SEU PRÓXIMO MARCO</p><h2>Nível {career.level || 1} <span className="ql-muted">→</span> Nível {(career.level || 1) + 1}</h2></div><a className="ql-text-link" href="#missions">Ganhar bônus nas missões <ArrowUpRight size={16} /></a></div><div className="ql-xp-track" role="progressbar" aria-label="Evolução do meu perfil" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div><p className="ql-caption">Você já percorreu {progress}% deste nível. Faltam {number((career.nextLevelXP || 200) - (career.experience || 0))} XP para avançar. Continue construindo!</p></section>
    <a className="ql-text-link" href="#community/projects?tab=mine">Gerenciar meus projetos e colaborações →</a>
    <FeaturedAchievements names={me.profile?.featuredAchievements} earned={career.achievements} />
    <ProjectShowcase own projects={me.profile?.projects} onEdit={() => { setEditing(true); setSaved(false); }} />
    <p className="ql-caption">Seu nome e sua foto vêm do GitHub. A versão pública mostra seu banner, descrição, links e resumo de carreira e temporada, nunca e-mail, tokens ou histórico privado.</p>
    <ProfilePosts githubId={me.githubId} data={social.data} error={social.error}/>
    <HelpRequests history />
  </div>;
}
function ProfileMetric({ icon: Icon, label, value, tone }) { return <section className={`ql-profile-stat ql-tone-${tone}`}><span className="ql-metric-icon"><Icon size={19} /></span><p>{label}</p><strong>{value}</strong></section>; }
