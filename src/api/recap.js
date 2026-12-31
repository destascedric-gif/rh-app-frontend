// Récap de paie pour l'expert-comptable (6 déc. 2026, remplace les bulletins)
const API = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const request = async (method, url, token, body = null) => {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : null,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Erreur serveur');
  return data;
};

// month : 'AAAA-MM'
export const getRecap            = (month, token)       => request('GET', `/recap?month=${month}`, token);
export const createRecapItem     = (data, token)        => request('POST', '/recap/items', token, data);
export const updateRecapItem     = (id, data, token)    => request('PUT', `/recap/items/${id}`, token, data);
export const deleteRecapItem     = (id, token)          => request('DELETE', `/recap/items/${id}`, token);
export const sendRecap           = (data, token)        => request('POST', '/recap/send', token, data);
export const getRecapSettings    = (token)              => request('GET', '/recap/settings', token);
export const updateRecapSettings = (data, token)        => request('PUT', '/recap/settings', token, data);

// PDF ou Excel (type 'pdf' | 'xlsx') du récap actuel ou d'une version envoyée,
// ou fichier d'import Silae ('silae/heures' | 'silae/acomptes' | 'silae/variables')
export const fetchRecapFile = async ({ month, type, version, inline }, token) => {
  const params = new URLSearchParams({ month });
  if (version) params.set('version', version);
  if (inline) params.set('inline', '1');
  const res = await fetch(`${API}/recap/${type}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    let message = 'Erreur serveur';
    try { message = (await res.json()).message || message; } catch { /* réponse sans message */ }
    throw new Error(message);
  }
  return res.blob();
};

// Téléchargement d'un fichier reçu
export const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
