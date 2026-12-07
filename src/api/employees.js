const API = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const headers = (token) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

const request = async (method, url, token, body = null) => {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: headers(token),
    body: body ? JSON.stringify(body) : null,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Erreur serveur');
  return data;
};

export const getEmployees       = (token)           => request('GET',  '/employees', token);
// Personnes du planning : les employés, plus le gérant s'il l'a choisi (Paramètres)
export const getPlanningPeople  = (token)           => request('GET',  '/employees?planning=1', token);
// Ordre d'affichage dans le planning (glisser-déposer) : liste d'id du haut vers le bas
export const updateEmployeeOrder = (order, token)   => request('PUT',  '/employees/order', token, { order });
export const getEmployee        = (id, token)       => request('GET',  `/employees/${id}`, token);
// Sa propre fiche (page « Mon compte »), lecture seule
export const getMyProfile       = (token)           => request('GET',  '/employees/me', token);
export const updateEmployee     = (id, data, token) => request('PUT',  `/employees/${id}`, token, data);
// Désactivation : date de départ obligatoire si le salarié a déjà travaillé
// (planning) ; elle apparaît comme sortie dans le récap de paie
export const deactivateEmployee = (id, token, departureDate = null) =>
  request('DELETE', `/employees/${id}`, token, departureDate ? { departureDate } : null);
export const getDepartureInfo   = (id, token)       => request('GET',  `/employees/${id}/departure`, token);
export const reactivateEmployee = (id, token)       => request('PUT',  `/employees/${id}/reactivate`, token);
// Fiche vide (jamais planifiée, aucun pointage ni congé) : suppression définitive
export const deleteEmployeePermanently = (id, token) => request('DELETE', `/employees/${id}/permanent`, token);

export const getDocuments       = (id, token)       => request('GET',  `/employees/${id}/documents`, token);
export const addDocument        = (id, data, token) => request('POST', `/employees/${id}/documents`, token, data);

export const getTimesheets      = (id, params, token) =>
  request('GET', `/employees/${id}/timesheets?${new URLSearchParams(params)}`, token);
export const addTimesheet       = (id, data, token) => request('POST', `/employees/${id}/timesheets`, token, data);
export const updateTimesheet    = (id, timesheetId, data, token) =>
  request('PUT', `/employees/${id}/timesheets/${timesheetId}`, token, data);
export const deleteTimesheet    = (id, timesheetId, token) =>
  request('DELETE', `/employees/${id}/timesheets/${timesheetId}`, token);
export const reviewTimesheet    = (id, timesheetId, status, token) =>
  request('PATCH', `/employees/${id}/timesheets/${timesheetId}/status`, token, { status });

export const getMyTimesheets    = (params, token) =>
  request('GET', `/employees/me/timesheets?${new URLSearchParams(params)}`, token);
export const addMyTimesheet     = (data, token) => request('POST', `/employees/me/timesheets`, token, data);
export const updateMyTimesheet  = (timesheetId, data, token) =>
  request('PUT', `/employees/me/timesheets/${timesheetId}`, token, data);
export const deleteMyTimesheet  = (timesheetId, token) =>
  request('DELETE', `/employees/me/timesheets/${timesheetId}`, token);

export const getMonthlySummary  = (id, params, token) =>
  request('GET', `/employees/${id}/monthly-summary?${new URLSearchParams(params)}`, token);

export const getPendingTimesheets = (token) => request('GET', '/employees/timesheets/pending', token);
// Page « Pointages » (7 déc. 2026) : pointages de l'équipe sur la semaine qui
// commence le lundi from (AAAA-MM-JJ), avec les écarts au planning
export const getWeekTimesheets = (from, token) =>
  request('GET', `/employees/timesheets/week?from=${encodeURIComponent(from)}`, token);
