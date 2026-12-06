// Pointage par QR code en boutique (6 déc. 2026)
const API = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const request = async (method, url, token, body = null) => {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : null,
  });
  let data = {};
  try { data = await res.json(); } catch { /* réponse sans contenu */ }
  if (!res.ok) {
    const err = new Error(data.message || 'Erreur serveur');
    err.status = res.status;
    err.reason = data.reason;
    throw err;
  }
  return data;
};

// Salarié : le QR a été scanné. Renvoie { kind, time, duplicate, event_id, can_undo, site, planned, first_name }
export const scanClock = (code, token) => request('POST', '/clock/scan', token, { code });
export const undoClock = (eventId, token) => request('POST', '/clock/undo', token, { eventId });

// Gérant : QR de chaque magasin et réglage des alertes
export const getClockSettings = (token) => request('GET', '/clock/settings', token);
export const updateClockSettings = (data, token) => request('PUT', '/clock/settings', token, data);
export const renewClockCode = (siteId, token) => request('POST', `/clock/sites/${siteId}/renew`, token);

// Affiche A4 à imprimer (Blob)
export const downloadClockPoster = async (siteId, token) => {
  const res = await fetch(`${API}/clock/sites/${siteId}/poster`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    let message = 'Erreur serveur';
    try { message = (await res.json()).message || message; } catch { /* réponse sans message */ }
    throw new Error(message);
  }
  return res.blob();
};

// Gérant ou responsable : écarts entre le pointage et le planning
export const getClockAlerts = (token) => request('GET', '/clock/alerts', token);
export const markClockAlertSeen = (timesheetId, cases, token) =>
  request('PATCH', `/clock/alerts/${timesheetId}/seen`, token, { cases });

// « Mettre le planning à l'heure pointée » : aperçu (fenêtre de
// confirmation) puis application. Renvoie { kind: 'update' | 'create',
// employee_name, date, before, after: { start, end, minutes }, … }
export const previewClockAdjust = (timesheetId, token) => request('GET', `/clock/alerts/${timesheetId}/adjust`, token);
export const applyClockAdjust = (timesheetId, token) => request('POST', `/clock/alerts/${timesheetId}/adjust`, token);
