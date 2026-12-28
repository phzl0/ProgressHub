import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import LocalTestLogin from './LocalTestLogin';

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

test('local login renders only when the backend explicitly enables it', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });
  render(<LocalTestLogin />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('heading', { name: 'Login de teste local' })).not.toBeInTheDocument();
});

test('local login submits credentials to the local endpoint and surfaces errors', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) })
    .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Usuário ou senha incorretos.' }) });
  render(<LocalTestLogin />);
  await screen.findByRole('heading', { name: 'Login de teste local' });
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho conta de teste' }));
  fireEvent.change(screen.getByLabelText('Usuário'), { target: { value: 'aluno' } });
  fireEvent.change(screen.getByLabelText('Senha de teste'), { target: { value: 'senha-de-teste' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar com conta de teste' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Usuário ou senha incorretos.');
  const [endpoint, options] = global.fetch.mock.calls[1];
  expect(endpoint).toMatch(/\/auth\/local-test$/);
  expect(options.credentials).toBe('include');
  expect(JSON.parse(options.body)).toEqual({ username: 'aluno', password: 'senha-de-teste', action: 'login' });
});
