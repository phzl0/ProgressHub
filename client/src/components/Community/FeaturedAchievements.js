import React from 'react';
import { Award } from 'lucide-react';
export default function FeaturedAchievements({ names, earned }) {
  const unlocked = new Set(earned || []);
  const featured = [...new Set(names || [])].filter(name => unlocked.has(name)).slice(0, 3);
  if (!featured.length) return null;
  return <section className="ql-panel arena-achievement-showcase" aria-label="Conquistas em destaque">
    <div className="ql-panel-head"><h2>Conquistas em destaque</h2><Award size={20} aria-hidden="true" /></div>
    <ul>{featured.map(name => <li key={name}><Award size={20} aria-hidden="true"/><strong>{name}</strong></li>)}</ul>
  </section>;
}
