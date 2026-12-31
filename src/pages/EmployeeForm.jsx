import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getEmployee, updateEmployee } from '../api/employees';
import PageHeader from '../components/PageHeader';
import EmployeeSiteFields from '../components/EmployeeSiteFields';
import ContractFields from '../components/ContractFields';
import { rulesFor } from '../utils/contractRules';
import { useCompanySites } from '../hooks/useCompanySites';

export default function EmployeeForm() {
  const { id }    = useParams();
  const { token } = useAuth();
  const navigate  = useNavigate();

  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', phone: '',
    jobTitle: '', department: '', contractType: '', workTime: '', weeklyHours: '',
    hireDate: '', contractEndDate: '', grossSalary: '', birthDate: '', payrollNumber: '',
    siteId: '', backupSiteIds: [],
  });
  // Magasins de l'entreprise (null : un seul magasin, rien ne change)
  const sites = useCompanySites(token);
  const [silae, setSilae] = useState(false);
  const [loading,  setLoading]  = useState(true);
  const [saving,   setSaving]   = useState(false);
  const [error,    setError]    = useState('');
  const [success,  setSuccess]  = useState('');

  useEffect(() => {
    getEmployee(id, token).then(emp => {
      setSilae(Boolean(emp.silae_enabled));
      setForm({
        firstName:      emp.first_name      ?? '',
        lastName:       emp.last_name       ?? '',
        email:          emp.email           ?? '',
        phone:          emp.phone           ?? '',
        jobTitle:       emp.job_title       ?? '',
        department:     emp.department      ?? '',
        contractType:   emp.contract_type   ?? '',
        workTime:       emp.work_time       ?? '',
        weeklyHours:    emp.weekly_hours    ?? '',
        hireDate:       emp.hire_date?.slice(0,10) ?? '',
        contractEndDate: emp.contract_end_date?.slice(0,10) ?? '',
        payrollNumber:  emp.payroll_number  ?? '',
        grossSalary:    emp.gross_salary    ?? '',
        birthDate:      emp.birth_date?.slice(0,10) ?? '',
        siteId:         emp.site_id ?? '',
        backupSiteIds:  emp.backup_site_ids ?? [],
      });
    }).catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, token]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      // Magasin envoyé seulement quand l'entreprise en a plusieurs
      const { siteId: _siteId, backupSiteIds: _backupSiteIds, ...rest } = form;
      await updateEmployee(id, sites ? form : rest, token);
      setSuccess('Fiche mise à jour avec succès !');
      setTimeout(() => navigate(`/employees/${id}`), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="page-loading">Chargement…</div>;

  return (
    <div className="page">
      <button className="btn-ghost btn-sm back-btn" onClick={() => navigate(`/employees/${id}`)}>
        ← Retour à la fiche
      </button>

      <PageHeader title={form.firstName ? `Modifier la fiche de ${form.firstName} ${form.lastName}` : 'Modifier la fiche'} />

      {/* Refonte (lot 3) : trois champs par ligne (deux sur téléphone),
          boutons Annuler / Enregistrer qui flottent en bas à droite */}
      <form onSubmit={handleSubmit} className="emp-form">
        {/* 1. Contrat : la première donnée, qui décide de toutes les autres */}
        <div className="section-card contract-card">
          <h3>Contrat</h3>
          <ContractFields form={form} setForm={setForm} silae={silae} />
        </div>

        {/* 2. Poste */}
        <div className="section-card">
          <h3>Poste</h3>
          <div className="field">
            <label>Poste</label>
            <input name="jobTitle" value={form.jobTitle} onChange={handleChange} placeholder="Vendeur, Opticien…" />
          </div>
          <div className="field">
            <label>Département</label>
            <input name="department" value={form.department} onChange={handleChange} placeholder="Vente, Atelier…" />
          </div>
          {sites && (
            <EmployeeSiteFields
              sites={sites}
              siteId={form.siteId}
              backupSiteIds={form.backupSiteIds}
              firstName={form.firstName}
              onChange={(v) => setForm((f) => ({ ...f, ...v }))}
            />
          )}
        </div>

        {/* 3. Identité et contact */}
        <div className="section-card">
          <h3>Identité et contact</h3>
          <div className="field">
            <label>Prénom</label>
            <input name="firstName" value={form.firstName} onChange={handleChange} />
          </div>
          <div className="field">
            <label>Nom</label>
            <input name="lastName" value={form.lastName} onChange={handleChange} />
          </div>
          {rulesFor(form.contractType).birthDate && (
            <div className="field">
              <label>Date de naissance</label>
              <input type="date" name="birthDate" value={form.birthDate} onChange={handleChange} />
            </div>
          )}
          <div className="field emp-full">
            <label>Email</label>
            <input type="email" name="email" value={form.email} onChange={handleChange} />
          </div>
          <div className="field">
            <label>Téléphone</label>
            <input name="phone" value={form.phone} onChange={handleChange} placeholder="06 00 00 00 00" />
          </div>
        </div>

        {error   && <p className="error-msg">{error}</p>}
        {success && <p style={{ color: 'var(--success)', background: 'var(--success-bg)', padding: '8px 12px', borderRadius: 8, fontSize: 13 }}>{success}</p>}

        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={() => navigate(`/employees/${id}`)}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
          </button>
        </div>
      </form>
    </div>
  );
}