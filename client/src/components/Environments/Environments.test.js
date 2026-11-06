import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup
} from '@testing-library/react';
import '@testing-library/jest-dom';
import EnvironmentHub from './EnvironmentHub';
import EnvironmentWorkspace from './EnvironmentWorkspace';
import { environmentRequest } from './api';
jest.mock('./api', () => ({
  environmentRequest: jest.fn(),
  formatDate: (value) => value || 'Sem dados'
}));
jest.mock('../Community/PublicProfile', () => ({
  __esModule: true,
  default: ({ githubId }) => <p>Perfil {githubId}</p>
}));
jest.mock('../Community/SafetyContext', () => ({
  SafetyProvider: ({ children }) => children
}));
const id = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const me = { githubId: '1', login: 'teacher', connected: true };
const base = {
  environment: { id, name: 'Turma de APIs', owner: '1' },
  role: 'owner',
  locked: false,
  days: 30,
  members: [
    { githubId: '1', name: 'Professora' },
    { githubId: '2', name: 'Aluno' }
  ],
  projects: [],
  activities: [],
  submissions: [],
  snapshots: []
};
beforeEach(() => {
  window.location.hash = '';
  sessionStorage.clear();
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => me }));
  environmentRequest.mockReset();
});
afterEach(cleanup);

test('hub keeps login and explicit consent in public interface', () => {
  render(<EnvironmentHub connected={false} loading={false} />);
  expect(
    screen.getByRole('link', { name: 'Entrar com GitHub' })
  ).toHaveAttribute('href', expect.stringContaining('/community/auth'));
  expect(
    screen.queryByRole('button', { name: 'Criar e acessar' })
  ).not.toBeInTheDocument();
});
test('invitation is not accepted automatically and survives OAuth redirect', async () => {
  window.location.hash = 'environments?invite=' + 'a'.repeat(48);
  environmentRequest.mockResolvedValue({ environments: [] });
  render(<EnvironmentHub connected loading={false} />);
  expect(screen.getByLabelText('Código do convite')).toHaveValue(
    'a'.repeat(48)
  );
  await screen.findByText('Você ainda não participa de nenhum ambiente.');
  expect(environmentRequest).toHaveBeenCalledTimes(1);
  expect(sessionStorage.getItem('ph-environment-invite')).toBe('a'.repeat(48));
  expect(screen.getByText(/Ao aceitar, você compartilha/)).toBeInTheDocument();
});
test('creating a workspace navigates away from public shell with additional password', async () => {
  environmentRequest.mockImplementation(async (_path, body) =>
    body ? { environment: { id } } : { environments: [] }
  );
  render(<EnvironmentHub connected loading={false} />);
  fireEvent.change(screen.getByLabelText('Nome do ambiente'), {
    target: { value: 'Turma Web' }
  });
  fireEvent.change(screen.getByLabelText('Senha de gestão'), {
    target: { value: 'private-password-123' }
  });
  fireEvent.submit(
    screen.getByRole('button', { name: 'Criar e acessar' }).closest('form')
  );
  await waitFor(() => expect(window.location.hash).toBe('#environment/' + id));
  expect(environmentRequest).toHaveBeenCalledWith('', {
    name: 'Turma Web',
    password: 'private-password-123'
  });
});
test('locked owner sees no classroom data until password succeeds', async () => {
  let locked = true;
  environmentRequest.mockImplementation(async (path, body) => {
    if (path.endsWith('/unlock')) {
      locked = false;
      return { ok: true };
    }
    return { ...base, locked };
  });
  render(<EnvironmentWorkspace id={id} />);
  await screen.findByRole('heading', { name: 'Desbloquear Turma de APIs' });
  expect(screen.queryByText('Commits observados')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Senha de gestão'), {
    target: { value: 'private-password-123' }
  });
  fireEvent.submit(
    screen.getByRole('button', { name: 'Desbloquear' }).closest('form')
  );
  await screen.findByText('Commits observados');
  expect(
    screen.getByRole('link', { name: 'Voltar ao Progress Hub' })
  ).toHaveAttribute('href', '#home');
  expect(
    screen.queryByRole('navigation', { name: 'Navegação principal' })
  ).not.toBeInTheDocument();
});
test('participant has projects, personal delivery and private chat but no management controls', async () => {
  global.fetch.mockResolvedValue({
    ok: true,
    json: async () => ({ ...me, githubId: '2', login: 'student' })
  });
  environmentRequest.mockImplementation(async (path) =>
    path.endsWith('/messages') ? { messages: [] } : { ...base, role: 'member' }
  );
  render(<EnvironmentWorkspace id={id} />);
  await screen.findByText('Commits observados');
  expect(
    screen.queryByRole('button', { name: 'Configurações' })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Atividades' }));
  expect(
    screen.queryByRole('heading', { name: 'Nova atividade' })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Projetos' }));
  expect(
    screen.getByRole('button', { name: 'Buscar meus repositórios públicos' })
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Chat da turma' }));
  await screen.findByText('Comece a conversa da turma.');
  fireEvent.change(screen.getByLabelText('Mensagem para o ambiente'), {
    target: { value: 'Olá turma' }
  });
  fireEvent.submit(
    screen.getByRole('button', { name: 'Enviar' }).closest('form')
  );
  await waitFor(() =>
    expect(environmentRequest).toHaveBeenCalledWith(`/${id}/messages`, {
      text: 'Olá turma'
    })
  );
});
test('removing participant requires explicit confirmation and private profile opens without leaving workspace', async () => {
  environmentRequest.mockResolvedValue(base);
  render(<EnvironmentWorkspace id={id} />);
  await screen.findByText('Commits observados');
  fireEvent.click(screen.getByRole('button', { name: 'Participantes' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aluno' }));
  expect(await screen.findByText('Perfil 2')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Fechar perfil' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Remover participante?');
  expect(environmentRequest).not.toHaveBeenCalledWith(
    `/${id}/manage`,
    expect.anything()
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  await waitFor(() =>
    expect(environmentRequest).toHaveBeenCalledWith(`/${id}/manage`, {
      action: 'remove',
      githubId: '2'
    })
  );
});
test('failed invitation stays on hub with actionable error', async () => {
  environmentRequest.mockImplementation(async (path) => {
    if (path === '/join') throw new Error('Convite expirado ou revogado.');
    return { environments: [] };
  });
  render(<EnvironmentHub connected loading={false} />);
  fireEvent.change(screen.getByLabelText('Código do convite'), {
    target: { value: 'b'.repeat(48) }
  });
  fireEvent.submit(
    screen
      .getByRole('button', { name: 'Aceitar convite e entrar' })
      .closest('form')
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Convite expirado'
  );
  expect(window.location.hash).toBe('');
});
