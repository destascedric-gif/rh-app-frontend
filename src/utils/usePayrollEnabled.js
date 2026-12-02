import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSettings } from '../api/settings';

// Paie sur demande (2 déc. 2026) : la paie (menu « Paie », bulletins de la
// fiche salarié) n'apparaît que si Cédric l'a activée pour l'entreprise
// (interrupteur « Paie » du pilotage). Renvoie null tant que ce n'est pas
// connu. La dernière réponse est gardée en mémoire pour que le menu ne
// clignote pas d'une page à l'autre.
const known = new Map(); // jeton → true / false

export default function usePayrollEnabled() {
  const { token } = useAuth();
  const [enabled, setEnabled] = useState(() => (token && known.has(token) ? known.get(token) : null));

  useEffect(() => {
    if (!token) return undefined;
    let alive = true;
    getSettings(token)
      .then((s) => {
        const on = Boolean(s.payroll_enabled);
        known.set(token, on);
        if (alive) setEnabled(on);
      })
      .catch(() => { if (alive) setEnabled((v) => v ?? false); });
    return () => { alive = false; };
  }, [token]);

  return enabled;
}
