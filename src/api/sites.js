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

// Magasins de l'entreprise (multi-magasins, 5 déc. 2026). Chaque appel
// renvoie { enabled, colors, sites } : enabled = fonction activée par Orgaly
// pour l'entreprise ; sites = le magasin principal d'abord.
export const getSites   = (token)           => req('GET',    '/sites', token);
export const createSite = (data, token)     => req('POST',   '/sites', token, data);
export const updateSite = (id, data, token) => req('PUT',    `/sites/${id}`, token, data);
export const deleteSite = (id, token)       => req('DELETE', `/sites/${id}`, token);
