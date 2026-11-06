export const API = `${process.env.REACT_APP_PROD || 'http://localhost:3001/api'}/community/environments`;
export async function environmentRequest(path = '', body, signal) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    signal,
    ...(body !== undefined
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }
      : {})
  });
  let data;
  try {
    data = await response.json();
  } catch (_) {
    throw new Error(
      'Servidor indisponível. Tente novamente em alguns instantes.'
    );
  }
  if (!response.ok)
    throw Object.assign(new Error(data.error || 'Não foi possível concluir.'), {
      status: response.status
    });
  return data;
}
export const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        dateStyle: 'short',
        timeStyle: 'short'
      })
    : 'Sem dados';
