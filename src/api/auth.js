const API = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

// ── Helpers ───────────────────────────────────────────
const post = async (url, body, token = null) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API}${url}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    // code : motif exploitable par l'interface (ex. PLAN_LIMIT → lien vers l'abonnement)
    // status : 401 = connexion refusée (compte désactivé, mot de passe changé…)
    throw Object.assign(new Error(data.message || 'Erreur serveur'), { code: data.code, status: res.status });
  }
  return data;
};

const put = async (url, body, token = null) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API}${url}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Erreur serveur');
  return data;
};

// ── Auth API ──────────────────────────────────────────
export const setupAdmin       = (data)           => post('/auth/setup/admin', data);
export const setupCompany     = (data, token)    => post('/auth/setup/company', data, token);
export const login            = (data)           => post('/auth/login', data);
// 2e étape du propriétaire quand la double authentification est active
export const loginCode        = (data)           => post('/auth/login/code', data);
// Orgaly rouvert : nouveau jeton, la durée de connexion repart de zéro
export const refreshSession   = (token)          => post('/auth/refresh', {}, token);
export const inviteEmployee   = (data, token)    => post('/auth/invite', data, token);
export const resendInvite     = (id, token)      => post(`/auth/invite/${id}/resend`, {}, token);
export const changePassword   = (data, token)    => put('/auth/change-password', data, token);
export const acceptInvite     = (data)           => post('/auth/accept-invite', data);
export const forgotPassword   = (data)           => post('/auth/forgot-password', data);
export const resetPassword    = (data)           => post('/auth/reset-password', data);
