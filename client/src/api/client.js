const AUTH_KEY = 'krikbuzz.auth.v1';

export function readAuth() {
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function emit(auth) {
  window.dispatchEvent(new CustomEvent('krikbuzz-auth', { detail: auth }));
}

export function saveAuth(auth) {
  window.localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  emit(auth);
}

export function clearAuth() {
  window.localStorage.removeItem(AUTH_KEY);
  emit(null);
}

export async function api(path, {
  method = 'GET', body, signal, withAuth = true,
} = {}) {
  const headers = { Accept: 'application/json' };
  const token = withAuth ? readAuth()?.token : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    const offline = new Error('We could not reach the server. Check your connection and try again.');
    offline.isNetwork = true;
    throw offline;
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!res.ok) {
    const error = new Error(data?.error || `Request failed (${res.status}). Please try again.`);
    error.status = res.status;
    error.data = data;
    if (res.status === 401 && token) clearAuth();
    throw error;
  }
  return data;
}
