/* Public URLs only. No server paths, credentials or secrets in this file. */
const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
window.PYQ_CONFIG = Object.freeze({
  apiBase: local ? '/api/pyqs' : 'https://study2success.com/api/pyqs',
  loginUrl: 'https://study2success.com/login' // Intern: confirm the real login URL.
});
window.pyqUrl = (action, params = {}) => {
  const url = new URL(PYQ_CONFIG.apiBase.replace(/\/$/,'') + '/' + action, location.href);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return url.href;
};
window.pyqFetch = async (action, params) => {
  const response = await fetch(pyqUrl(action, params), {cache:'no-store', credentials:'omit'});
  if (!response.ok) {
    let reason;
    try {reason = (await response.json()).error;} catch {}
    throw Error(reason || 'Server request failed ('+response.status+').');
  }
  return response;
};
