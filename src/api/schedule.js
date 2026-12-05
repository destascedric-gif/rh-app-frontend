const API = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const req = async (method, url, token, body = null) => {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : null,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Erreur serveur');
  return data;
};

// Employé
export const getMySchedule    = (start, end, token) =>
  req('GET', `/schedule/my?start=${start}&end=${end}`, token);

// Planning de l'équipe (lecture seule, données nettoyées), si le gérant le partage
export const getTeamSchedule  = (start, end, token) =>
  req('GET', `/schedule/team?start=${start}&end=${end}`, token);

// Admin
export const getAdminSchedule = (start, end, userId, token) =>
  req('GET', `/schedule/admin?start=${start}&end=${end}${userId ? `&userId=${userId}` : ''}`, token);

// PDF du planning d'un mois (2 déc. 2026) : renvoie le fichier (Blob).
// layout : 'ensemble' | 'semaines' ; period : 'semaines' (semaines complètes) | 'mois'
export const downloadSchedulePdf = async ({ month, layout, period, userIds = [], siteId = null }, token) => {
  const params = new URLSearchParams({ month, layout, period });
  if (userIds.length > 0) params.set('userIds', userIds.join(','));
  if (siteId) params.set('siteId', siteId);
  const res = await fetch(`${API}/schedule/admin/pdf?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let message = 'Erreur serveur';
    try { message = (await res.json()).message || message; } catch { /* réponse sans message */ }
    throw new Error(message);
  }
  return res.blob();
};

export const createShift = (data, token)      => req('POST',   '/schedule',      token, data);
export const updateShift = (id, data, token)  => req('PUT',    `/schedule/${id}`, token, data);
export const deleteShift = (id, token)        => req('DELETE', `/schedule/${id}`, token);
