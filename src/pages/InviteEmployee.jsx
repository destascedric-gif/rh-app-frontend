import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { inviteEmployee } from '../api/auth';
import { getSettings } from '../api/settings';
import PageHeader from '../components/PageHeader';
import EmployeeSiteFields from '../components/EmployeeSiteFields';
import ContractFields from '../components/ContractFields';
import { useCompanySites } from '../hooks/useCompanySites';

const EMPTY_FORM = { firstName: '', lastName: '', email: '', jobTitle: '', contractType: '', workTime: '', weeklyHours: '', siteId: '', backupSiteIds: [] };

export default function InviteEmployee() {
  const { token } = useAuth();
  const navigate  = useNavigate();
  const [form, setForm] = useState(EMPTY_FORM);
  // Magasins de l'entreprise (null : un seul magasin, rien ne change)
  const sites = useCompanySites(token);
  // Heures d'un temps plein dans l'entreprise (Paramètres)
  const [fullTime, setFullTime] = useState(35);
  useEffect(() => {
    getSettings(token).then((s) => setFullTime(Number(s.default_weekly_hours) || 35)).catch(() => {});
  }, [token]);
  const [msg, setMsg]   = useState('');
  const [error, setError] = useState('');
  const [planLimit, setPlanLimit] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setPlanLimit(false);
    if (!form.contractType) { setError('Choisissez le type de contrat.'); return; }
    setLoading(true);
    setError('');
    try {
      // Magasin envoyé seulement quand l'entreprise en a plusieurs
      const { siteId: _siteId, backupSiteIds: _backupSiteIds, ...rest } = form;
      const result = await inviteEmployee(sites ? form : rest, token);
      setMsg(result.emailSent === false
        ? `Employé créé, mais l'email n'a pas pu être envoyé. Vous pourrez le renvoyer depuis sa fiche.`
        : `Invitation envoyée à ${form.email} !`);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err.message);
      setPlanLimit(err.code === 'PLAN_LIMIT');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <PageHeader title="Ajouter un employé" />
      {/* Refonte (lot 3, 7 déc. 2026) : le formulaire dans une carte, sur deux
          colonnes, sans astérisques ; la phrase du haut dit ce qui va se passer */}
      <form onSubmit={handleSubmit} className="invite-card">
        <p className="invite-intro">La personne recevra un e-mail d'invitation pour créer son accès.</p>
        <div className="field"><label htmlFor="inv-first">Prénom</label>
          <input id="inv-first" value={form.firstName} onChange={e => setForm({...form, firstName: e.target.value})} required /></div>
        <div className="field"><label htmlFor="inv-last">Nom</label>
          <input id="inv-last" value={form.lastName} onChange={e => setForm({...form, lastName: e.target.value})} required /></div>
        <div className="field"><label htmlFor="inv-email">Email</label>
          <input id="inv-email" type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} required /></div>
        <div className="field"><label htmlFor="inv-job">Poste</label>
          <input id="inv-job" value={form.jobTitle} onChange={e => setForm({...form, jobTitle: e.target.value})} /></div>
        {/* Le contrat dès l'invitation (31 déc. 2026) : avant, tout le monde
            recevait 35 h, même un freelance */}
        <ContractFields form={form} setForm={(next) => { setError(''); setForm(next); }} fullTime={fullTime} short />
        {sites && (
          <div className="invite-full">
            <EmployeeSiteFields
              sites={sites}
              siteId={form.siteId}
              backupSiteIds={form.backupSiteIds}
              firstName={form.firstName}
              onChange={(v) => setForm((f) => ({ ...f, ...v }))}
            />
          </div>
        )}
        {msg && <p className="invite-full invite-ok">{msg}</p>}
        {error && (
          <p className="error-msg invite-full">
            {error}
            {planLimit && <> <Link to="/abonnement">Voir les offres →</Link></>}
          </p>
        )}
        <div className="invite-actions">
          <button type="button" className="btn-ghost" onClick={() => navigate('/employees')}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Envoi…' : "Envoyer l'invitation"}
          </button>
        </div>
      </form>
    </div>
  );
}