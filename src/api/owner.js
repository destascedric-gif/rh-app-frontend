const API = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const req = async (method, url, token, body = null) => {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : null,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Erreur serveur');
  return data;
};

// Page de pilotage (propriétaire d'Orgaly uniquement)
export const getOwnerStats      = (days, token) => req('GET', `/owner/stats?days=${days}`, token);
export const setupOwnerPassword = (data)        => req('POST', '/owner/setup', null, data);
export const getOwnerActivity   = (params, token) => req('GET', `/owner/activity?${new URLSearchParams(params)}`, token);
export const getOwnerHealth     = (token)         => req('GET', '/owner/health', token);
// Historique jour par jour (7, 30 ou 90 jours)
export const getOwnerHealthHistory = (days, token) => req('GET', `/owner/health/history?days=${days}`, token);
export const getOwnerCompany    = (id, token)     => req('GET', `/owner/companies/${id}`, token);
// Intelligence artificielle : dépenses et crédit estimé ; visites du site
export const getOwnerAi          = (days, token)         => req('GET', `/owner/ai?days=${days}`, token);
// { kind: 'recharge' | 'releve', amount } → crédit recalculé
export const addOwnerAiCredit    = (data, token)         => req('POST', '/owner/ai/credit', token, data);
export const deleteOwnerAiCredit = (id, token)           => req('DELETE', `/owner/ai/credit/${id}`, token);
export const getOwnerVisits      = (days, token)         => req('GET', `/owner/visits?days=${days}`, token);
// Interrupteur de l'option « IA avancée » d'une entreprise : { enabled }
export const setOwnerCompanyAi   = (id, enabled, token)  => req('PATCH', `/owner/companies/${id}/ai`, token, { enabled });
// Paie sur demande (2 déc. 2026) : interrupteur « Paie » de la fiche entreprise
// Plusieurs magasins (5 déc. 2026) : interrupteur « Magasins » de la fiche entreprise
export const setOwnerCompanyMultiSite = (id, enabled, token) => req('PATCH', `/owner/companies/${id}/multi-site`, token, { enabled });
// Pointage par QR code (6 déc. 2026)
export const setOwnerCompanyQrClock = (id, enabled, token) => req('PATCH', `/owner/companies/${id}/qr-clock`, token, { enabled });
// Fichiers d'import Silae (31 déc. 2026)
export const setOwnerCompanySilae = (id, enabled, token) => req('PATCH', `/owner/companies/${id}/silae`, token, { enabled });
// Fermeture du compte à la demande du client (4 déc. 2026) : suppression
// définitive ; confirmName = nom de l'entreprise retapé
export const deleteOwnerCompany = (id, confirmName, token) => req('DELETE', `/owner/companies/${id}`, token, { confirmName });
// Double authentification du compte propriétaire (onglet Sécurité)
export const getOwner2fa     = (token)       => req('GET', '/owner/2fa', token);
export const startOwner2fa   = (token)       => req('POST', '/owner/2fa/setup', token, {});
export const enableOwner2fa  = (code, token) => req('POST', '/owner/2fa/enable', token, { code });
export const disableOwner2fa = (code, token) => req('POST', '/owner/2fa/disable', token, { code });
