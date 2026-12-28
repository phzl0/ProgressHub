import React, { useEffect, useState } from 'react';

const API = `${process.env.REACT_APP_PROD || 'http://localhost:3001/api'}/auth/local-test`;
export default function LocalTestLogin() {
  const [enabled, setEnabled] = useState(false);
  const [register, setRegister] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) return;
    const controller = new AbortController();
    Promise.resolve().then(() => fetch(API, { credentials: 'include', signal: controller.signal }))
      .then(response => response?.ok ? response.json() : null)
      .then(result => { if (!controller.signal.aborted && result?.enabled === true) setEnabled(true); }).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!enabled) return null;
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const response = await fetch(API, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: form.get('username'), password: form.get('password'), action: register ? 'register' : 'login' }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      window.location.reload();
    } catch (e) { setError(e.message || 'Não foi possível entrar.'); setBusy(false); }
  }
  return <form className="env-card" onSubmit={submit}>
    <h2>Login de teste local</h2>
    <p className="env-muted">Use uma senha de teste. Os repositórios e indicadores desta conta são simulados.</p>
    <label>Usuário<input name="username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9][A-Za-z0-9\-]{2,23}" required placeholder="professor" /></label>
    <label>Senha de teste<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} maxLength={72} required /></label>
    {error && <p role="alert" className="env-error">{error}</p>}
    <button disabled={busy}>{register ? 'Criar conta de teste' : 'Entrar com conta de teste'}</button>
    <button type="button" disabled={busy} onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Já tenho conta de teste' : 'Quero criar uma conta'}</button>
  </form>;
}
