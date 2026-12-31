import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getEmployees } from '../api/employees';
import { resendInvite } from '../api/auth';
import PageHeader from '../components/PageHeader';
import Select from '../components/Select';
import { useSiteFilter } from '../hooks/useSiteFilter';
import SiteTabs, { SiteBadge } from '../components/SiteTabs';
import EmployeeStatusModal from '../components/EmployeeStatusModal';

const Avatar = ({ firstName, lastName, photoUrl }) => {
  if (photoUrl) {
    return <img src={photoUrl} alt="photo" className="avatar-img" />;
  }
  const initials = `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase();
  return <div className="avatar-initials">{initials}</div>;
};

// Seuls les cas à signaler ont un badge (un employé actif n'en a pas besoin)
const StatusBadge = ({ inviteAccepted, isActive }) => {
  if (!isActive)       return <span className="badge badge-inactive">Ancien salarié</span>;
  if (!inviteAccepted) return <span className="badge badge-pending">Invitation en attente</span>;
  return null;
};

const CONTRACTS = ['CDI', 'CDD', 'Alternance', 'Stage', 'Freelance'];

export default function EmployeeList() {
  const { token } = useAuth();
  // Plusieurs magasins : onglets en haut, salariés rangés par magasin principal
  const { sites, active, site, setTab, siteById, keep, showTabs } = useSiteFilter(token);
  const navigate  = useNavigate();

  const [employees, setEmployees] = useState([]);
  const [search,    setSearch]    = useState('');
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [contractFilter, setContractFilter] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null); // { employee, action: 'deactivate' | 'reactivate' | 'delete' }
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getEmployees(token);
      setEmployees(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const handleResend = async (emp) => {
    setBusy(true);
    setActionMsg('');
    try {
      const result = await resendInvite(emp.id, token);
      setActionMsg(result.emailSent === false
        ? `L'email n'a pas pu être envoyé à ${emp.email}.`
        : `Invitation renvoyée à ${emp.email}.`);
    } catch (err) {
      setActionMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Retrait, retour ou suppression fait : on recharge la liste
  const handleStatusDone = async () => {
    setConfirmTarget(null);
    await load();
  };

  const visible = (showInactive ? employees : employees.filter((e) => e.is_active))
    .filter((e) => !contractFilter || e.contract_type === contractFilter)
    .filter((e) => keep(e.site_id));

  const filtered = visible.filter((e) => {
    const q = search.toLowerCase();
    return (
      e.first_name.toLowerCase().includes(q) ||
      e.last_name.toLowerCase().includes(q)  ||
      e.email.toLowerCase().includes(q)      ||
      (e.job_title ?? '').toLowerCase().includes(q)
    );
  });

  if (loading) return <div className="page-loading">Chargement…</div>;
  if (error)   return <div className="page-error">{error}</div>;

  return (
    <div className="page">
      <PageHeader
        title="Équipe"
        titleAside={showTabs && <SiteTabs sites={sites} active={active} onChange={setTab} />}
        actions={<button className="btn-primary" onClick={() => navigate('/invite')}>+ Ajouter un employé</button>}
      />

      <div className="team-filters">
        <input
          className="search-input"
          placeholder="Rechercher un employé…"
          aria-label="Rechercher un employé"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={contractFilter} onChange={(e) => setContractFilter(e.target.value)} aria-label="Filtrer par contrat">
          <option value="">Tous les contrats</option>
          {CONTRACTS.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <label className="team-inactive-toggle">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Voir les anciens salariés
        </label>
      </div>

      {actionMsg && <p className="notif-bar">{actionMsg}</p>}

      {filtered.length === 0 ? (
        <p className="empty-state">Aucun employé trouvé.</p>
      ) : (
        <ul className="team-grid">
          {filtered.map((emp) => (
            <li key={emp.id} className={`team-card${emp.is_active ? '' : ' team-card--inactive'}`}>
              <button type="button" className="team-card-main" onClick={() => navigate(`/employees/${emp.id}`)}>
                <Avatar firstName={emp.first_name} lastName={emp.last_name} photoUrl={emp.photo_url} />
                <span className="team-card-id">
                  <span className="team-card-name">{emp.first_name} {emp.last_name}</span>
                  <span className="team-card-job">{emp.job_title ?? 'Poste non défini'}</span>
                </span>
              </button>
              <div className="team-card-tags">
                {emp.contract_type && <span className={`team-tag${emp.contract_type === 'CDI' ? ' team-tag--blue' : ''}`}>{emp.contract_type}</span>}
                {emp.work_time && emp.contract_type !== 'Freelance' && <span className="team-tag">{emp.work_time}</span>}
                <StatusBadge inviteAccepted={emp.invite_accepted} isActive={emp.is_active} />
                {showTabs && !site && <SiteBadge site={siteById.get(emp.site_id)} />}
              </div>
              <div className="team-card-actions">
                {!emp.invite_accepted && emp.is_active && (
                  <button className="btn-ghost btn-sm team-action--blue" disabled={busy} onClick={() => handleResend(emp)}>
                    Renvoyer l'invitation
                  </button>
                )}
                {/* Départ (7 déc. 2026) : « Retirer » garde l'historique ; une
                    fiche sans aucune trace (créée par erreur) peut être supprimée */}
                {!emp.is_active && (
                  <button className="btn-ghost btn-sm team-action--blue" onClick={() => setConfirmTarget({ employee: emp, action: 'reactivate' })}>
                    Réactiver
                  </button>
                )}
                {emp.can_delete ? (
                  <button className="btn-ghost btn-sm" onClick={() => setConfirmTarget({ employee: emp, action: 'delete' })}>
                    Supprimer
                  </button>
                ) : emp.is_active && (
                  <button className="btn-ghost btn-sm" onClick={() => setConfirmTarget({ employee: emp, action: 'deactivate' })}>
                    Retirer
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {confirmTarget && (
        <EmployeeStatusModal
          employee={confirmTarget.employee}
          action={confirmTarget.action}
          onClose={() => setConfirmTarget(null)}
          onDone={handleStatusDone}
        />
      )}
    </div>
  );
}