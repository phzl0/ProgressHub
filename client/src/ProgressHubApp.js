import React, { useEffect, useState } from 'react';
import './styles/progress-hub-base.css';
import Community from './components/Community/Community';
import EnvironmentWorkspace from './components/Environments/EnvironmentWorkspace';
import './styles/arena-theme.css';
// Original task/Google/AI screens stay in source; the public entry is Progress Hub.
export default function ProgressHubApp() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    if (
      !window.location.hash &&
      sessionStorage.getItem('ph-environment-invite')
    )
      window.location.hash = 'environments';
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const environmentId = hash.match(/^#environment\/([a-f0-9]{24})$/)?.[1];
  const target = {
    '/legal/privacy': '/community#privacy',
    '/legal/terms': '/community#information'
  }[window.location.pathname];
  useEffect(() => {
    if (target) window.location.replace(target);
  }, [target]);
  return target ? null : environmentId ? (
    <EnvironmentWorkspace key={environmentId} id={environmentId} />
  ) : (
    <Community />
  );
}
