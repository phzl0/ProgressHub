import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  FolderGit2,
  ListChecks,
  MessagesSquare,
  Settings,
  ArrowLeft,
  LockKeyhole,
  X, LogOut, DoorOpen, GitCommitHorizontal, GitPullRequest, CircleDot,
  RefreshCw
} from 'lucide-react';
import { environmentRequest, formatDate } from './api';
import { MetricCards, LoadState, EmptyState, comparison } from './DashboardPrimitives';
import { CommitHistory, ParticipantComparison, Pagination } from './ActivityCharts';
import WorkspaceHeader from './WorkspaceHeader';
import CompactDialog from '../Community/CompactDialog';
import PublicProfile from '../Community/PublicProfile';
import { SafetyProvider } from '../Community/SafetyContext';
import '../Community/community.css';
import './environments.css';

const tabs = [
  ['dashboard', 'Visão geral', LayoutDashboard],
  ['members', 'Participantes', Users],
  ['projects', 'Projetos', FolderGit2],
  ['activities', 'Atividades', ListChecks],
  ['chat', 'Chat da turma', MessagesSquare],
  ['settings', 'Configurações', Settings]
];

export default function EnvironmentWorkspace({ id }) {
  const [data, setData] = useState(null),
    [me, setMe] = useState(null);
  const [tab, setTab] = useState('dashboard'),
    [days, setDays] = useState(30);
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(null),
    [confirm, setConfirm] = useState(null),
    [menu, setMenu] = useState(false);
  const [repositories, setRepositories] = useState(null),
    [invite, setInvite] = useState(null);
  const [messages, setMessages] = useState([]),
    [older, setOlder] = useState(false);
  const [reviewing, setReviewing] = useState(null),
    [memberDetails, setMemberDetails] = useState(null);
  const [retry, setRetry] = useState(0), [memberPage, setMemberPage] = useState(1);
  const [focusItem, setFocusItem] = useState(null);
  const scrollArea = useRef(null);
  const epoch = useRef(0),
    readingHistory = useRef(false);
  const load = useCallback(
    async (signal) => {
      const version = ++epoch.current;
      const next = await environmentRequest(
        `/${id}?days=${days}`,
        undefined,
        signal
      );
      if (version === epoch.current) setData(next);
      return next;
    },
    [id, days]
  );
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    fetch(
      `${process.env.REACT_APP_PROD || 'http://localhost:3001/api'}/community/me`,
      { credentials: 'include', signal: controller.signal }
    )
      .then(async (r) => {
        if (!r.ok)
          throw new Error('Entre pela aba Ambientes na interface principal.');
        setMe(await r.json());
        return load(controller.signal);
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => {
      epoch.current += 1;
      controller.abort();
    };
  }, [load, retry]);
  const owner = data?.role === 'owner';
  useEffect(() => {
    scrollArea.current?.scrollTo?.(0, 0);
    if (focusItem) document.getElementById(`env-item-${focusItem}`)?.scrollIntoView?.({ block: 'start' });
  }, [tab, focusItem]);
  useEffect(() => {
    if (!menu) return;
    function close(event) { if (event.key === 'Escape') setMenu(false); }
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);
  function navigate(next, itemId = null) {
    setTab(next); setFocusItem(itemId); setMenu(false); setNotice('');
  }
  async function logout() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`${process.env.REACT_APP_PROD || 'http://localhost:3001/api'}/auth/logout`, { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error('Não foi possível sair da conta. Tente novamente.');
      window.location.replace('/community#environments');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (tab !== 'chat' || !data || data.locked) return;
    const controller = new AbortController();
    let running = false;
    const read = async () => {
      if (
        running ||
        readingHistory.current ||
        document.visibilityState === 'hidden'
      )
        return;
      running = true;
      try {
        const result = await environmentRequest(
          `/${id}/messages`,
          undefined,
          controller.signal
        );
        if (!controller.signal.aborted) setMessages(result.messages);
      } catch (e) {
        if (e.name !== 'AbortError') {
          setError(e.message);
          if ([403, 404, 423].includes(e.status)) {
            setData(null);
            controller.abort();
          }
        }
      } finally {
        running = false;
      }
    };
    setMessages([]);
    setOlder(false);
    readingHistory.current = false;
    read();
    const timer = setInterval(() => {
      if (!controller.signal.aborted) {
        read();
      }
    }, 10000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
    // Only restart polling when the workspace lock or channel changes.
  }, [tab, id, data?.locked, Boolean(data)]);
  async function act(path, body, message = 'Alteração salva.') {
    if (busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await environmentRequest(`/${id}/${path}`, body);
      if (path === 'manage' && result.token) setInvite(result);
      if (path === 'leave') {
        window.location.hash = 'environments';
        return true;
      }
      await load();
      setNotice(message);
      if (path === 'messages' || path === 'messages/delete') {
        const chat = await environmentRequest(`/${id}/messages`);
        setMessages(chat.messages);
        setOlder(false);
        readingHistory.current = false;
      }
      return true;
    } catch (e) {
      setError(e.message);
      if ([403, 404, 423].includes(e.status)) {
        setData(null);
        try {
          await load();
        } catch (_) {
          /* remain closed */
        }
      }
      return false;
    } finally {
      setBusy(false);
    }
  }
  const openProfile = (member) => setProfile(member.githubId);
  const ownProjects =
    data?.projects?.filter((p) => p.githubId === me?.githubId) || [];
  const visibleSnapshots = (data?.snapshots || []).filter((s) =>
    Number.isFinite(s.commits)
  );
  const mySnapshots = owner
    ? visibleSnapshots
    : visibleSnapshots.filter((s) => s.githubId === me?.githubId);
  const sum = (key) =>
    mySnapshots.reduce((total, row) => total + (row[key] || 0), 0);
  const pending =
    data?.activities?.reduce(
      (count, task) =>
        count +
        (owner
          ? data.members
              .filter((m) => m.githubId !== data.environment.owner)
              .filter(
                (m) =>
                  !data.submissions.some(
                    (s) =>
                      s.activityId === task._id && s.githubId === m.githubId
                  )
              ).length
          : Number(!data.submissions.some((s) => s.activityId === task._id))),
      0
    ) || 0;
  const memberPages = Math.max(1, Math.ceil((data?.members?.length || 0) / 10));
  const currentMemberPage = Math.min(memberPage, memberPages);
  const metrics = [
    { label: 'Participantes', value: data?.members?.length, icon: Users },
    { label: 'Commits observados', value: mySnapshots.length ? sum('commits') : null, icon: GitCommitHorizontal, change: comparison(mySnapshots, 'commits') },
    { label: 'PRs criados', value: mySnapshots.length ? sum('pullRequests') : null, icon: GitPullRequest, change: comparison(mySnapshots, 'pullRequests') },
    { label: 'Issues criadas', value: mySnapshots.length ? sum('issues') : null, icon: CircleDot, change: comparison(mySnapshots, 'issues') },
    { label: 'Entregas pendentes', value: pending, icon: ListChecks }
  ];
  return (
    <div className="env-shell ql-game">
      {menu && <button type="button" className="env-menu-backdrop" aria-label="Fechar menu do ambiente" onClick={() => setMenu(false)} />}
      <aside className={`env-sidebar${menu ? ' is-open' : ''}`}>
        <button type="button" className="env-menu env-sidebar-close env-icon-button" aria-label="Recolher menu" onClick={() => setMenu(false)}><X size={20}/></button>
        <a className="env-brand" href="#environments">
          <LockKeyhole size={22} />
          <span>
            Progress Hub<small>Ambiente privado · Beta</small>
          </span>
        </a>
        <div className="env-room-name">
          {data?.environment.name || 'Meu ambiente'}
          {data && <small className="env-muted env-role">{owner ? 'Responsável' : 'Participante'}{me?.localTestAccount ? ' · Teste local' : ''}</small>}
        </div>
        <nav aria-label="Navegação do ambiente">
          {tabs
            .filter(([key]) => owner || key !== 'settings')
            .map(([key, label, Icon]) => (
              <button
                key={key}
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => navigate(key)}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
        </nav>
        <div className="env-sidebar-bottom">
          {data &&
            !data.locked &&
            (owner ? (
              <button
                disabled={busy}
                onClick={() => act('lock', {}, 'Gestão bloqueada.')}
              >
                <LockKeyhole size={16} /> Bloquear gestão
              </button>
            ) : (
              <button
                disabled={busy}
                onClick={() =>
                  setConfirm({
                    title: 'Sair do ambiente?',
                    text: 'Você perderá o acesso ao chat e precisará de um convite para voltar. Suas entregas permanecem com o responsável.',
                    run: () => act('leave', {})
                  })
                }
              >
                <DoorOpen size={16} /> Sair deste ambiente
              </button>
            ))}
          {me && <button type="button" className="env-logout" disabled={busy} onClick={() => setConfirm({ title: 'Sair da conta?', text: 'Sua sessão será encerrada. Você continuará membro do ambiente.', run: logout })}><LogOut size={16}/> Sair da conta</button>}
          <a href="#home">
            <ArrowLeft size={16} /> Voltar ao Progress Hub
          </a>
        </div>
      </aside>
      <div className="env-content" inert={menu ? '' : undefined}>
        <WorkspaceHeader data={data} me={me} menu={menu} onMenu={() => setMenu(!menu)}
          onFind={result => result.type === 'members' ? setMemberDetails(result.item) : navigate(result.type, result.id)}
          onProfile={() => setProfile(me?.githubId)} onActivities={itemId => navigate('activities', itemId)} />
        <div className="env-scroll-area" ref={scrollArea}>
        <main className="env-main">
          {error && data && (
            <p className="env-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="env-notice" role="status">
              {notice}
            </p>
          )}
          {!data ? (
            <LoadState error={error} onRetry={() => setRetry(value => value + 1)} />
          ) : data.locked ? (
            <form
              className="env-unlock env-card"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const value = new FormData(form).get('password');
                form.reset();
                await act(
                  'unlock',
                  { password: value },
                  'Gestão desbloqueada por duas horas.'
                );
              }}
            >
              <LockKeyhole size={32} />
              <h1>Desbloquear {data.environment.name}</h1>
              <p className="env-muted">
                Confirme a senha adicional para acessar a gestão.
              </p>
              <label>
                Senha de gestão
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={10}
                  maxLength={72}
                />
              </label>
              <button disabled={busy}>Desbloquear</button>
            </form>
          ) : (
            <>
              <div className="env-page-heading">
                <div>
                  <p className="env-eyebrow">{data.environment.name}</p>
                  <h1>{tabs.find(([key]) => key === tab)?.[1]}</h1>
                </div>
                <div className="env-inline">
                  <label>
                    Período
                    <select
                      value={days}
                      onChange={(e) => setDays(Number(e.target.value))}
                    >
                      <option value={7}>7 dias</option>
                      <option value={30}>30 dias</option>
                      <option value={90}>90 dias</option>
                    </select>
                  </label>
                  <button
                    disabled={busy}
                    onClick={() =>
                      act('refresh', { days }, 'Dados públicos atualizados.')
                    }
                  >
                    <RefreshCw size={16} /> Atualizar meus dados
                  </button>
                </div>
              </div>
              {tab === 'dashboard' && (
                <>
                  <MetricCards metrics={metrics} />
                  <CommitHistory snapshots={mySnapshots} days={days} onCollect={() => navigate('members')} />
                  <p className="env-muted env-coverage">
                    {owner
                      ? `${visibleSnapshots.length} de ${data.members.length} participantes com dados atualizados neste período.`
                      : 'Os indicadores de atividade deste resumo são seus.'}{' '}
                    Somente projetos vinculados ao ambiente. Sem atualização,
                    zero não significa ausência de atividade.
                  </p>
                  <div className="env-dashboard-grid">
                    <section className="env-card">
                      <h2>Próximas atividades</h2>
                      {!data.activities.length ? (
                        <EmptyState icon={ListChecks} title="Nenhuma atividade cadastrada" detail="As atividades da turma vão aparecer aqui." action="Abrir atividades" onAction={() => navigate('activities')} />
                      ) : (
                        [...data.activities]
                          .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))
                          .slice(0, 5)
                          .map((a) => (
                            <button
                              className="env-list-link"
                              key={a._id}
                              onClick={() => setTab('activities')}
                            >
                              <span>{a.title}</span>
                              <small>{formatDate(a.dueAt)}</small>
                            </button>
                          ))
                      )}
                    </section>
                    <section className="env-card">
                      <h2>Linguagens nos projetos</h2>
                      <p className="env-muted">
                        Composição atual dos repositórios, em bytes. Não
                        representa domínio ou atividade no período.
                      </p>
                      {Object.entries(
                        mySnapshots.reduce((result, s) => {
                          Object.entries(s.languages || {}).forEach(
                            ([key, value]) => {
                              result[key] = (result[key] || 0) + value;
                            }
                          );
                          return result;
                        }, {})
                      )
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 8)
                        .map(([language, bytes]) => (
                          <div className="env-language" key={language}>
                            <span>{language}</span>
                            <span>{bytes.toLocaleString('pt-BR')} bytes</span>
                          </div>
                        ))}
                      {!mySnapshots.length && (
                        <p>Vincule um projeto e atualize os dados.</p>
                      )}
                    </section>
                  </div>
                  <section className="env-card">
                    <h2>Atividade com contexto</h2>
                    <p>
                      Commits e linguagens são evidências para conversar sobre o
                      trabalho. A avaliação é manual; não há notas automáticas
                      nem XP por ações neste ambiente.
                    </p>
                    <button onClick={() => setTab('projects')}>
                      Ver projetos
                    </button>
                  </section>
                </>
              )}
              {tab === 'members' && (
                <>
                <ParticipantComparison members={data.members} snapshots={visibleSnapshots} onDetails={setMemberDetails} />
                <section className="env-card" id="env-participant-table">
                  <h2>Turma e acompanhamento</h2>
                  <p className="env-muted">
                    Dados do GitHub refletem a última coleta manual. Cada
                    participante escolhe os projetos públicos que compartilha.
                  </p>
                  <div className="env-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Pessoa</th>
                          <th className="env-numeric">Commits</th>
                          <th className="env-numeric">PRs</th>
                          <th className="env-numeric">Issues</th>
                          <th>Última atividade observada</th>
                          <th className="env-centered">Coleta</th>
                          {owner && <th>Gestão</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {data.members.slice((currentMemberPage - 1) * 10, currentMemberPage * 10).map((member) => {
                          const s = visibleSnapshots.find(
                            (row) => row.githubId === member.githubId
                          );
                          return (
                            <tr key={member.githubId}>
                              <td>
                                <button
                                  className="env-person"
                                  onClick={() => openProfile(member)}
                                >
                                  <img src={member.picture} alt="" />
                                  {member.name}
                                </button>
                                <button
                                  className="env-link"
                                  onClick={() => setMemberDetails(member)}
                                >
                                  Ver dados
                                </button>
                                {member.githubId === data.environment.owner && (
                                  <small>Responsável</small>
                                )}
                              </td>
                              <td className="env-numeric">{s?.commits ?? '—'}</td>
                              <td className="env-numeric">{s?.pullRequests ?? '—'}</td>
                              <td className="env-numeric">{s?.issues ?? '—'}</td>
                              <td>{formatDate(s?.lastActivity)}</td>
                              <td className="env-centered">
                                {s ? (
                                  <>
                                    {formatDate(s.syncedAt)}
                                    {s.partial && <strong> · Parcial</strong>}
                                  </>
                                ) : (
                                  'Não coletado'
                                )}
                              </td>
                              {owner && (
                                <td>
                                  <button
                                    disabled={busy}
                                    onClick={() =>
                                      act(
                                        'refresh',
                                        { githubId: member.githubId, days },
                                        'Dados do participante atualizados.'
                                      )
                                    }
                                  >
                                    Atualizar
                                  </button>
                                  {member.githubId !==
                                    data.environment.owner && (
                                    <button
                                      disabled={busy}
                                      onClick={() =>
                                        setConfirm({
                                          title: 'Remover participante?',
                                          text: `${member.name} perderá o acesso a este ambiente. As entregas permanecem registradas.`,
                                          run: () =>
                                            act('manage', {
                                              action: 'remove',
                                              githubId: member.githubId
                                            })
                                        })
                                      }
                                    >
                                      Remover
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={currentMemberPage} pages={memberPages} onPage={setMemberPage} label="Páginas de participantes" />
                </section>
                </>
              )}
              {tab === 'projects' && (
                <>
                  <form
                    className="env-card"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget,
                        values = Object.fromEntries(new FormData(form));
                      if (
                        await act(
                          'projects',
                          values,
                          'Projeto vinculado ao ambiente.'
                        )
                      )
                        form.reset();
                    }}
                  >
                    <h2>Criar projeto a partir do GitHub</h2>
                    <div className="env-form-grid">
                      <label>
                        Nome
                        <input
                          name="name" id="env-project-name"
                          required
                          minLength={2}
                          maxLength={100}
                        />
                      </label>
                      <label>
                        Repositório da sua conta
                        <input
                          name="repository"
                          required
                          maxLength={140}
                          list="env-repositories"
                          placeholder="usuario/repositorio"
                        />
                        <datalist id="env-repositories">
                          {repositories?.repositories?.map((repo) => (
                            <option key={repo.fullName} value={repo.fullName} />
                          ))}
                        </datalist>
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          setRepositories(
                            await environmentRequest('/repositories')
                          );
                        } catch (e) {
                          setError(e.message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {me?.localTestAccount ? 'Buscar repositório de teste' : 'Buscar meus repositórios públicos'}
                    </button>
                    {repositories?.limited && (
                      <p className="env-muted">
                        Mostrando os 100 mais recentes. Para outro repositório
                        próprio, digite usuario/repositorio.
                      </p>
                    )}
                    <label>
                      Descrição
                      <textarea name="description" maxLength={1000} />
                    </label>
                    <button disabled={busy}>Vincular projeto</button>
                  </form>
                  <div className="env-grid">
                    {data.projects.map((project) => {
                      const author = data.members.find(
                        (m) => m.githubId === project.githubId
                      );
                      return (
                        <article className="env-card" key={project._id} id={`env-item-${project._id}`}>
                          <span className="env-eyebrow">
                            {project.language}
                          </span>
                          <h2>{project.name}</h2>
                          <p>{project.description}</p>
                          <a
                            href={project.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {project.repository} ↗
                          </a>
                          <p>
                            {author ? (
                              <button
                                className="env-link"
                                onClick={() => openProfile(author)}
                              >
                                {author.name}
                              </button>
                            ) : (
                              'Participante que saiu'
                            )}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                  {!data.projects.length && (
                    <EmptyState icon={FolderGit2} title="Nenhum projeto vinculado" detail="Adicione um projeto para começar a acompanhar a atividade." action="Criar projeto" onAction={() => document.getElementById('env-project-name')?.focus()} />
                  )}
                </>
              )}
              {tab === 'activities' && (
                <>
                  {owner && (
                    <form
                      className="env-card"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget,
                          values = Object.fromEntries(new FormData(form));
                        values.dueAt = new Date(values.dueAt).toISOString();
                        if (
                          await act('activities', values, 'Atividade criada.')
                        )
                          form.reset();
                      }}
                    >
                      <h2>Nova atividade</h2>
                      <div className="env-form-grid">
                        <label>
                          Título
                          <input
                            name="title" id="env-activity-title"
                            required
                            minLength={3}
                            maxLength={120}
                          />
                        </label>
                        <label>
                          Prazo (horário do seu dispositivo)
                          <input name="dueAt" type="datetime-local" required />
                        </label>
                      </div>
                      <label>
                        Repositório de referência (opcional)
                        <input
                          name="referenceRepository"
                          placeholder="responsavel/repositorio"
                          maxLength={140}
                        />
                      </label>
                      <label>
                        Descrição e critérios de entrega
                        <textarea
                          name="description"
                          required
                          minLength={3}
                          maxLength={3000}
                        />
                      </label>
                      <button disabled={busy}>Criar atividade</button>
                    </form>
                  )}
                  {data.activities.map((task) => {
                    const submission = data.submissions.find(
                      (s) =>
                        s.activityId === task._id && s.githubId === me?.githubId
                    );
                    return (
                      <article className="env-card" key={task._id} id={`env-item-${task._id}`}>
                        <h2>{task.title}</h2>
                        <p className="env-prewrap">{task.description}</p>
                        {task.referenceRepository && (
                          <a
                            href={`https://github.com/${task.referenceRepository}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Repositório de referência ↗
                          </a>
                        )}
                        <p className="env-muted">
                          Prazo: {formatDate(task.dueAt)} · Brasília
                        </p>
                        {owner ? (
                          <>
                            <p>
                              {
                                data.submissions.filter(
                                  (s) => s.activityId === task._id
                                ).length
                              }{' '}
                              entrega(s)
                            </p>
                            {data.submissions
                              .filter((s) => s.activityId === task._id)
                              .map((s) => (
                                <div className="env-submission" key={s._id}>
                                  <strong>
                                    {data.members.find(
                                      (m) => m.githubId === s.githubId
                                    )?.name || 'Participante que saiu'}
                                  </strong>
                                  <a
                                    href={`https://github.com/${s.repository}`}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {s.repository} ↗
                                  </a>
                                  <p>{s.note}</p>
                                  <small>
                                    {formatDate(s.submittedAt)}
                                    {s.late ? ' · Após o prazo' : ' · No prazo'}
                                  </small>
                                  {s.feedback && <p>Avaliação: {s.feedback}</p>}
                                  <button
                                    disabled={busy}
                                    onClick={() => setReviewing(s)}
                                  >
                                    Avaliar entrega
                                  </button>
                                  {s.reviewedAt && (
                                    <button
                                      disabled={busy}
                                      onClick={() =>
                                        act(
                                          'review',
                                          {
                                            submissionId: s._id,
                                            version: s.version,
                                            reopen: true
                                          },
                                          'Entrega reaberta.'
                                        )
                                      }
                                    >
                                      Reabrir entrega
                                    </button>
                                  )}
                                </div>
                              ))}
                          </>
                        ) : (
                          <>
                            {submission && (
                              <div className="env-submission">
                                <strong>
                                  {submission.reviewedAt
                                    ? 'Avaliada'
                                    : 'Enviada'}
                                </strong>
                                <p>
                                  {submission.repository} ·{' '}
                                  {formatDate(submission.submittedAt)}
                                  {submission.late ? ' · Após o prazo' : ''}
                                </p>
                                {submission.feedback && (
                                  <p>
                                    Comentário do responsável:{' '}
                                    {submission.feedback}
                                  </p>
                                )}
                              </div>
                            )}
                            {!submission?.reviewedAt && (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  const values = Object.fromEntries(
                                    new FormData(e.currentTarget)
                                  );
                                  await act(
                                    'submit',
                                    { ...values, activityId: task._id },
                                    'Entrega registrada.'
                                  );
                                }}
                              >
                                <label>
                                  Meu projeto
                                  <select
                                    name="projectId"
                                    required
                                    defaultValue=""
                                  >
                                    <option value="" disabled>
                                      Selecione um projeto vinculado
                                    </option>
                                    {ownProjects.map((project) => (
                                      <option
                                        key={project._id}
                                        value={project._id}
                                      >
                                        {project.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  Observação da entrega
                                  <textarea name="note" maxLength={2000} />
                                </label>
                                <button disabled={busy || !ownProjects.length}>
                                  {submission
                                    ? 'Atualizar entrega'
                                    : 'Enviar entrega'}
                                </button>
                                {!ownProjects.length && (
                                  <p>
                                    Vincule um projeto na aba Projetos para
                                    entregar.
                                  </p>
                                )}
                              </form>
                            )}
                          </>
                        )}
                      </article>
                    );
                  })}
                  {!data.activities.length && (
                    <EmptyState icon={ListChecks} title="Nenhuma atividade cadastrada" detail={owner ? 'Cadastre a primeira atividade da turma.' : 'As atividades aparecem quando o responsável as cadastrar.'} action={owner ? 'Criar atividade' : 'Voltar à visão geral'} onAction={() => owner ? document.getElementById('env-activity-title')?.focus() : navigate('dashboard')} />
                  )}
                </>
              )}
              {tab === 'chat' && (
                <section className="env-chat env-card">
                  <header>
                    <h2>Chat de {data.environment.name}</h2>
                    <p className="env-muted">
                      Somente membros deste ambiente. Sem publicação no chat
                      global.
                    </p>
                  </header>
                  <button
                    disabled={busy || !messages.length}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const result = await environmentRequest(
                          `/${id}/messages?before=${messages[0]._id}`
                        );
                        readingHistory.current = true;
                        setMessages((current) => [
                          ...result.messages,
                          ...current
                        ]);
                        setOlder(true);
                      } catch (e) {
                        setError(e.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Ver mensagens anteriores
                  </button>
                  {older && (
                    <button
                      onClick={async () => {
                        setMessages(
                          (await environmentRequest(`/${id}/messages`)).messages
                        );
                        setOlder(false);
                        readingHistory.current = false;
                      }}
                    >
                      Voltar às recentes
                    </button>
                  )}
                  <div
                    className="env-chat-messages"
                    aria-label="Mensagens do ambiente"
                  >
                    {messages.map((message) => (
                      <article
                        key={message._id}
                        className={
                          message.githubId === me?.githubId
                            ? 'env-message mine'
                            : 'env-message'
                        }
                      >
                        <button
                          className="env-person"
                          onClick={() => setProfile(message.githubId)}
                        >
                          <img src={message.author.picture} alt="" />
                          {message.author.name}
                        </button>
                        <p className="env-prewrap">{message.text}</p>
                        <small>{formatDate(message.createdAt)}</small>
                        {(owner || message.githubId === me?.githubId) && (
                          <button
                            className="env-link"
                            disabled={busy}
                            onClick={() =>
                              setConfirm({
                                title: 'Excluir mensagem?',
                                text: 'Esta mensagem será removida do chat do ambiente.',
                                run: () =>
                                  act('messages/delete', {
                                    messageId: message._id
                                  })
                              })
                            }
                          >
                            Excluir
                          </button>
                        )}
                      </article>
                    ))}
                    {!messages.length && (
                      <EmptyState icon={MessagesSquare} title="Comece a conversa da turma." detail="As mensagens ficam visíveis só para os membros." action="Escrever mensagem" onAction={() => document.getElementById('env-message')?.focus()} />
                    )}
                  </div>
                  <form
                    className="env-chat-compose"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget,
                        text = new FormData(form).get('text');
                      if (await act('messages', { text }, 'Mensagem enviada.'))
                        form.reset();
                    }}
                  >
                    <label className="env-sr-only" htmlFor="env-message">
                      Mensagem para o ambiente
                    </label>
                    <input
                      id="env-message"
                      name="text"
                      placeholder="Converse com sua turma…"
                      required
                      maxLength={600}
                    />
                    <button disabled={busy}>Enviar</button>
                  </form>
                </section>
              )}
              {tab === 'settings' && owner && (
                <>
                  <section className="env-card">
                    <h2>Convites</h2>
                    <p>
                      {data.inviteActive
                        ? 'Existe um convite ativo.'
                        : 'Nenhum convite ativo.'}{' '}
                      Convites duram sete dias; gerar outro invalida o anterior.
                    </p>
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(
                          'manage',
                          { action: 'invite' },
                          'Convite criado. Compartilhe apenas com sua turma.'
                        )
                      }
                    >
                      Gerar novo convite
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        setConfirm({
                          title: 'Revogar convite?',
                          text: 'O código atual deixará de permitir novas entradas. Os membros atuais permanecem.',
                          run: async () => {
                            setInvite(null);
                            await act('manage', { action: 'revoke' });
                          }
                        })
                      }
                    >
                      Revogar convite
                    </button>
                    {invite && (
                      <div className="env-invite">
                        <label>
                          Link do convite
                          <input
                            readOnly
                            value={`${window.location.origin}/community#environments?invite=${invite.token}`}
                          />
                        </label>
                        <label>
                          Código
                          <input readOnly value={invite.token} />
                        </label>
                        <small>Expira em {formatDate(invite.expiresAt)}</small>
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                `${window.location.origin}/community#environments?invite=${invite.token}`
                              );
                              setNotice('Convite copiado.');
                            } catch (_) {
                              setError('Selecione o link e copie manualmente.');
                            }
                          }}
                        >
                          Copiar convite
                        </button>
                      </div>
                    )}
                  </section>
                  <form
                    className="env-card"
                    onSubmit={(e) => {
                      e.preventDefault();
                      act('manage', {
                        action: 'rename',
                        name: new FormData(e.currentTarget).get('name')
                      });
                    }}
                  >
                    <h2>Nome do ambiente</h2>
                    <label>
                      Nome
                      <input
                        name="name"
                        defaultValue={data.environment.name}
                        required
                        minLength={3}
                        maxLength={80}
                      />
                    </label>
                    <button disabled={busy}>Salvar nome</button>
                  </form>
                  <form
                    className="env-card"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget,
                        password = new FormData(form).get('password');
                      form.reset();
                      act(
                        'manage',
                        { action: 'password', password },
                        'Senha alterada. Desbloqueie novamente.'
                      );
                    }}
                  >
                    <h2>Alterar senha de gestão</h2>
                    <label>
                      Nova senha
                      <input
                        type="password"
                        name="password"
                        autoComplete="new-password"
                        required
                        minLength={10}
                        maxLength={72}
                      />
                    </label>
                    <p className="env-muted">
                      A troca invalida os desbloqueios de outras sessões.
                      Convites não concedem acesso à gestão.
                    </p>
                    <button disabled={busy}>Alterar senha</button>
                  </form>
                </>
              )}
            </>
          )}
        </main>
        </div>
      </div>
      {profile && (
        <SafetyProvider
          connected={Boolean(me?.connected)}
          viewerId={me?.githubId}
        >
          <CompactDialog
            title="Perfil público"
            size="large"
            closeLabel="Fechar perfil"
            onClose={() => setProfile(null)}
          >
            <PublicProfile
              githubId={profile}
              connected={Boolean(me?.connected)}
            />
          </CompactDialog>
        </SafetyProvider>
      )}
      {confirm && (
        <CompactDialog
          title={confirm.title}
          closeLabel="Fechar confirmação"
          onClose={() => !busy && setConfirm(null)}
        >
          <p>{confirm.text}</p>
          <button
            disabled={busy}
            onClick={async () => {
              await confirm.run();
              setConfirm(null);
            }}
          >
            Confirmar
          </button>
          <button disabled={busy} onClick={() => setConfirm(null)}>
            Cancelar
          </button>
        </CompactDialog>
      )}
      {memberDetails && (
        <CompactDialog
          title={`Dados de ${memberDetails.name}`}
          closeLabel="Fechar dados"
          onClose={() => setMemberDetails(null)}
        >
          <p>Período: {days} dias. Projetos vinculados ao ambiente.</p>
          {(() => {
            const snapshot = visibleSnapshots.find(
              (s) => s.githubId === memberDetails.githubId
            );
            return snapshot ? (
              <>
                <p>
                  Coleta: {formatDate(snapshot.syncedAt)}
                  {snapshot.partial ? ' · Dados parciais' : ''}
                </p>
                {snapshot.repositories.map((repo) => (
                  <div className="env-submission" key={repo.repository}>
                    <a href={repo.url} target="_blank" rel="noreferrer">
                      {repo.repository} ↗
                    </a>
                    <p>
                      {repo.commits} commits · {repo.pullRequests} PRs ·{' '}
                      {repo.issues} issues
                    </p>
                  </div>
                ))}
                <h3>Linguagens (composição atual)</h3>
                {Object.entries(snapshot.languages).map(([name, bytes]) => (
                  <p key={name}>
                    {name}: {bytes.toLocaleString('pt-BR')} bytes
                  </p>
                ))}
              </>
            ) : (
              <p>Ainda não há coleta neste período.</p>
            );
          })()}
        </CompactDialog>
      )}
      {reviewing && (
        <CompactDialog
          title="Avaliar entrega"
          closeLabel="Fechar avaliação"
          onClose={() => setReviewing(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  'review',
                  {
                    submissionId: reviewing._id,
                    version: reviewing.version,
                    feedback: new FormData(e.currentTarget).get('feedback')
                  },
                  'Avaliação salva.'
                )
              )
                setReviewing(null);
            }}
          >
            <label>
              Comentário do responsável
              <textarea
                name="feedback"
                defaultValue={reviewing.feedback || ''}
                required
                maxLength={2000}
              />
            </label>
            <button disabled={busy}>Salvar avaliação</button>
          </form>
        </CompactDialog>
      )}
    </div>
  );
}
