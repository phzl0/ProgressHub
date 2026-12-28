import React, { useEffect, useState } from 'react';
import { LockKeyhole, Plus, ArrowUpRight, Users } from 'lucide-react';
import { environmentRequest } from './api';
import './environments.css';
import LocalTestLogin from './LocalTestLogin';

export default function EnvironmentHub({ connected, loading }) {
  const [environments, setEnvironments] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(true);
  const [token, setToken] = useState(
    () =>
      new URLSearchParams(window.location.hash.split('?')[1]).get('invite') ||
      sessionStorage.getItem('ph-environment-invite') ||
      ''
  );
  useEffect(() => {
    if (token) sessionStorage.setItem('ph-environment-invite', token);
  }, [token]);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setPending(true);
    environmentRequest('', undefined, controller.signal)
      .then((data) => setEnvironments(data.environments))
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      })
      .finally(() => setPending(false));
    return () => controller.abort();
  }, [connected]);
  async function act(body, join = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await environmentRequest(join ? '/join' : '', body);
      if (join) sessionStorage.removeItem('ph-environment-invite');
      window.location.hash = `environment/${result.environment.id}`;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ph-environments-hub">
      <header className="env-title">
        <LockKeyhole />
        <div>
          <h1>
            Ambientes privados <span className="env-beta">Beta</span>
          </h1>
          <p>Uma sala própria para sua turma ou equipe.</p>
        </div>
      </header>
      {loading ? (
        <p role="status">Carregando sessão…</p>
      ) : !connected ? (
        <>
        <LocalTestLogin />
        <p>
          Entre com GitHub para criar um ambiente ou aceitar um convite.{' '}
          <a
            href={`${process.env.REACT_APP_PROD || 'http://localhost:3001/api'}/community/auth`}
          >
            Entrar com GitHub
          </a>
        </p>
        </>
      ) : (
        <>
          {error && (
            <p role="alert" className="env-error">
              {error}
            </p>
          )}
          <div className="env-hub-forms">
            <form
              className="env-card"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                act({ name: form.get('name'), password: form.get('password') });
              }}
            >
              <h2>
                <Plus size={18} /> Criar ambiente
              </h2>
              <label>
                Nome do ambiente
                <input
                  name="name"
                  required
                  minLength={3}
                  maxLength={80}
                  placeholder="Turma de desenvolvimento web"
                />
              </label>
              <label>
                Senha de gestão
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={72}
                />
              </label>
              <p className="env-muted">
                A senha é adicional ao login. Somente sua conta terá acesso à
                gestão. Convide alunos sem compartilhar essa senha.
              </p>
              <button disabled={busy}>Criar e acessar</button>
            </form>
            <form
              className="env-card"
              onSubmit={(e) => {
                e.preventDefault();
                act({ token: token.trim() }, true);
              }}
            >
              <h2>
                <Users size={18} /> Participar por convite
              </h2>
              <label>
                Código do convite
                <input
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  maxLength={48}
                />
              </label>
              <p className="env-muted">
                Ao aceitar, você compartilha seu perfil e os dados públicos dos
                projetos que vincular com os membros. Suas entregas e avaliações
                ficam disponíveis para você e o responsável.
              </p>
              <button disabled={busy}>Aceitar convite e entrar</button>
            </form>
          </div>
          <h2>Meus ambientes</h2>
          {pending ? (
            <p role="status">Carregando ambientes…</p>
          ) : !environments.length ? (
            <p className="env-muted">
              Você ainda não participa de nenhum ambiente.
            </p>
          ) : (
            <div className="env-grid">
              {environments.map((env) => (
                <a
                  className="env-card env-room-link"
                  key={env.id}
                  href={`#environment/${env.id}`}
                >
                  <span className="env-eyebrow">
                    {env.role === 'owner' ? 'Responsável' : 'Participante'}
                  </span>
                  <h3>{env.name}</h3>
                  <p>{env.members} participante(s)</p>
                  <span>
                    Acessar ambiente <ArrowUpRight size={16} />
                  </span>
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
