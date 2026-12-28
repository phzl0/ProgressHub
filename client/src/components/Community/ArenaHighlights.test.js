import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SeasonBanner, chooseNext, seasonDeadline } from './ArenaHighlights';
import { achievementRarity } from './Achievements';
import FeaturedAchievements from './FeaturedAchievements';

test('season deadline is first day of the next month in UTC', () => {
  expect(seasonDeadline('2026-12').toISOString()).toBe('2027-01-01T00:00:00.000Z');
  expect(seasonDeadline('2026-13')).toBeNull();
  render(<SeasonBanner period="2020-12" position={7}/>);
  expect(screen.getByText('Temporada de dezembro de 2020')).toBeInTheDocument();
  expect(screen.getByText('Temporada encerrada')).toBeInTheDocument();
  expect(screen.getByText('#7 · Sua posição')).toBeInTheDocument();
});
test('the closest pending achievement is selected without reordering the input', () => {
  const items = [{ id: 'a', progress: 30 }, { id: 'b', progress: 70 }, { id: 'c', progress: 100, unlocked: true }];
  expect(chooseNext(items).id).toBe('b');
  expect(items.map(item => item.id)).toEqual(['a', 'b', 'c']);
  expect(achievementRarity({ xp: 5000 })).toEqual(['legendary', 'Lendária']);
});
test('the showcase only renders unlocked, unique achievements', () => {
  render(<FeaturedAchievements names={['Primeiro commit', 'Bloqueada', 'Primeiro commit', 'Dez entregas']} earned={['Primeiro commit', 'Dez entregas']}/>);
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(screen.queryByText('Bloqueada')).not.toBeInTheDocument();
});
