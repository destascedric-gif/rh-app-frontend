import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getEmployee } from '../api/employees';
import { resendInvite } from '../api/auth';
import ResumeTab    from '../components/tabs/ResumeTab';
import DocumentsTab from '../components/tabs/DocumentsTab';
import TimesheetTab from '../components/tabs/TimesheetTab';
import MonthlySummaryTab from '../components/tabs/MonthlySummaryTab';
import PageHeader from '../components/PageHeader';
import EmployeeStatusModal from '../components/EmployeeStatusModal';

const TABS = [
  { key: 'resume',    label: 'Résumé général' },
  { key: 'summary',   label: 'Récap mensuel' },
  { key: 'documents', label: 'Documents' },
  { key: 'timesheet', label: 'Pointage' },
];

const Avatar = ({ firstName, lastName, photoUrl }) => {
  if (photoUrl) return <img src={photoUrl} alt="photo" className="avatar-lg" />;
  const initials = `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase();
  return <div className="avatar-lg avatar-initials-lg">{initials}</div>;
};

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('fr-FR') : '—';

export default function EmployeeDetail() {
  const { id }    = useParams();
  const { token } = useAuth();
  const navigate  = useNavigate();

  const [employee, setEmployee] = useState(null);
  // ?onglet=timesheet&mois=2026-12 : ouvert depuis un écart de pointage du
  // tableau de bord (6 déc. 2026)
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => (
    TABS.some((t) => t.key === searchParams.get('onglet')) ? searchParams.get('onglet') : 'resume'
  ));
  const monthParam = /^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.get('mois') ?? '') ? searchParams.get('mois') : null;
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [confirmAction, setConfirmAction] = useState(null); // 'deactivate' | 'reactivate'
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await getEmployee(id, token);
      setEmployee(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => { load(); }, [load]);

  const handleResend = async () => {
    setBusy(true);
    setActionMsg('');
    try {
      const result = await resendInvite(id, token);
      setActionMsg(result.emailSent === false
        ? "L'email n'a pas pu être envoyé."
        : 'Invitation renvoyée.');
    } catch (err) {
      setActionMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Désactivation ou réactivation faite : on recharge la fiche
  const handleStatusDone = async () => {
    // Fiche supprimée pour de bon : retour à l'équipe
    if (confirmAction === 'delete') { navigate('/employees'); return; }
    setConfirmAction(null);
    await load();
  };

  if (loading) return <div className="page-loading">Chargement…</div>;
  if (error)   return <div className="page-error">{error}</div>;
  if (!employee) return null;

  const fullName = `${employee.first_name} ${employee.last_name}`;

  return (
    <div className="page">
      <PageHeader title="Fiche employé" />
      {/* Retour */}
      <button className="btn-ghost back-btn" onClick={() => navigate('/employees')}>
        ← Retour à la liste
      </button>

      {/* En-tête fiche */}
      <div className="employee-header">
        <Avatar
          firstName={employee.first_name}
          lastName={employee.last_name}
          photoUrl={employee.photo_url}
        />
        <div className="employee-header-info">
          <h1>{fullName}</h1>
          <p className="emp-job">{employee.job_title ?? 'Poste non défini'}</p>
          <div className="emp-meta">
            <span>{employee.email}</span>
            {employee.phone && <span>· {employee.phone}</span>}
            {employee.department && <span>· {employee.department}</span>}
          </div>
          <div className="emp-tags">
            {employee.contract_type && (
              <span className="tag">{employee.contract_type}</span>
            )}
            {employee.work_time && employee.contract_type !== 'Freelance' && (
              <span className="tag">{employee.work_time}</span>
            )}
            <span className={`badge ${employee.is_active ? 'badge-active' : 'badge-inactive'}`}>
              {employee.is_active ? 'Actif' : 'Ancien salarié'}
            </span>
          </div>
        </div>
        <div className="employee-header-actions">
          <button className="btn-secondary" onClick={() => navigate(`/employees/${id}/edit`)}>
            Modifier la fiche
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {!employee.invite_accepted && employee.is_active && (
              <button className="btn-ghost team-action--blue" disabled={busy} onClick={handleResend}>
                Renvoyer l'invitation
              </button>
            )}
            {/* Départ (7 déc. 2026) : « Retirer de l'équipe » garde l'historique ;
                une fiche sans aucune trace peut être supprimée pour de bon */}
            {!employee.is_active && (
              <button className="btn-ghost team-action--blue" onClick={() => setConfirmAction('reactivate')}>
                Réactiver
              </button>
            )}
            {employee.can_delete ? (
              <button className="btn-ghost" onClick={() => setConfirmAction('delete')}>
                Supprimer
              </button>
            ) : employee.is_active && (
              <button className="btn-ghost" onClick={() => setConfirmAction('deactivate')}>
                Retirer de l'équipe
              </button>
            )}
          </div>
        </div>
      </div>

      {actionMsg && <p className="notif-bar">{actionMsg}</p>}

      {/* Onglets */}
      <div className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            className={`tab-btn ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Contenu de l'onglet actif */}
      <div className="tab-content">
        {activeTab === 'resume'    && <ResumeTab    employee={employee} formatDate={formatDate} />}
        {activeTab === 'summary'   && <MonthlySummaryTab employeeId={id} />}
        {activeTab === 'documents' && <DocumentsTab employeeId={id} />}
        {activeTab === 'timesheet' && <TimesheetTab employeeId={id} initialMonth={monthParam} />}
      </div>

      {confirmAction && (
        <EmployeeStatusModal
          employee={employee}
          action={confirmAction}
          onClose={() => setConfirmAction(null)}
          onDone={handleStatusDone}
        />
      )}
    </div>
  );
}
