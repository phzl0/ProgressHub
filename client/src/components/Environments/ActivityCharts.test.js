import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Users } from 'lucide-react';
import { CommitHistory, ParticipantComparison, commitSeries } from './ActivityCharts';
import { MetricCards, comparison } from './DashboardPrimitives';

const snapshot = { githubId: '42', commits: 12, pullRequests: 3, issues: 1, previous: { commits: 8 },
  to: '2026-11-07T12:00:00.000Z', commitsByDay: [{ day: '2026-10-31', count: 4 }, { day: '2026-11-07', count: 8 }] };

test('commit chart keeps real counts, including the first partial calendar day', () => {
  expect(commitSeries([snapshot], 7).map(row => row.value)).toEqual([4, 0, 0, 0, 0, 0, 0, 8]);
  render(<CommitHistory snapshots={[snapshot]} days={7} />);
  expect(screen.getByRole('button', { name: '07/11: 8 commits' })).toBeInTheDocument();
});
test('older snapshots do not invent a trend or time series', () => {
  const collect = jest.fn();
  render(<CommitHistory snapshots={[{ commits: 10 }]} days={30} onCollect={collect} />);
  expect(screen.getByText('Histórico ainda indisponível')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Acompanhar participantes' }));
  expect(collect).toHaveBeenCalledTimes(1);
  expect(comparison([{ ...snapshot, partial: true }], 'commits')).toBeNull();
  expect(comparison([{ ...snapshot, previous: { commits: 0 } }], 'commits')).toBeNull();
  expect(comparison([snapshot], 'commits')).toBe(.5);
});
test('metric cards identify positive and negative trends without relying on color', () => {
  render(<MetricCards metrics={[{ label: 'Commits', value: 12, icon: Users, change: .5 }, { label: 'PRs', value: 3, icon: Users, change: -.25 }, { label: 'Issues', value: null, icon: Users }]} />);
  expect(screen.getByText('+50% vs. coleta anterior')).toBeInTheDocument();
  expect(screen.getByText('-25% vs. coleta anterior')).toBeInTheDocument();
  expect(screen.getByText('Sem comparação')).toBeInTheDocument();
});
test('participant chart paginates and uses the selected metric for accessible values', () => {
  const members = Array.from({ length: 9 }, (_, i) => ({ githubId: String(i), name: `Aluno ${i}` }));
  const snapshots = members.map((m, i) => ({ githubId: m.githubId, commits: i, pullRequests: 8 - i, issues: 0 }));
  const details = jest.fn();
  render(<ParticipantComparison members={members} snapshots={snapshots} onDetails={details} />);
  expect(screen.queryByRole('button', { name: 'Aluno 0: 0 Commits. Ver dados' })).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Páginas do gráfico' })).getByRole('button', { name: 'Próxima' }));
  expect(screen.getByRole('button', { name: 'Aluno 0: 0 Commits. Ver dados' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Indicador'), { target: { value: 'pullRequests' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aluno 0: 8 PRs. Ver dados' }));
  expect(details).toHaveBeenCalledWith(members[0]);
});
