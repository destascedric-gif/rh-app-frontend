import { rulesFor } from '../../utils/contractRules';

// Onglet "Résumé général" — affiche toutes les infos personnelles et pro

const InfoRow = ({ label, value }) => (
  <div className="info-row">
    <span className="info-label">{label}</span>
    <span className="info-value">{value || '—'}</span>
  </div>
);

export default function ResumeTab({ employee, formatDate }) {
  // Mêmes lignes que le formulaire : seulement ce qui concerne ce contrat
  const rules = rulesFor(employee.contract_type);
  const unit = (label) => label.replace(' (€)', '');
  return (
    <div className="resume-tab resume-grid">
      {/* Identité & contact */}
      <section className="info-section">
        <h2>Identité & contact</h2>
        <div className="info-grid">
          <InfoRow label="Prénom"              value={employee.first_name} />
          <InfoRow label="Nom"                 value={employee.last_name} />
          <InfoRow label="Email"               value={employee.email} />
          <InfoRow label="Téléphone"           value={employee.phone} />
          {rules.birthDate && <InfoRow label="Date de naissance" value={formatDate(employee.birth_date)} />}
        </div>
      </section>

      {/* Contrat & rémunération */}
      <section className="info-section">
        <h2>{rules.pay ? 'Contrat & rémunération' : 'Contrat'}</h2>
        <div className="info-grid">
          <InfoRow label="Type de contrat"  value={employee.contract_type} />
          {rules.workTime && <InfoRow label="Temps de travail" value={employee.work_time} />}
          {rules.hours && (
            <InfoRow label={rules.hours} value={employee.weekly_hours ? `${String(Number(employee.weekly_hours)).replace('.', ',')} h` : null} />
          )}
          {rules.start && <InfoRow label={rules.start} value={formatDate(employee.hire_date)} />}
          {rules.end && <InfoRow label={rules.end} value={formatDate(employee.contract_end_date)} />}
          {employee.departure_date && (
            <InfoRow label="Date de départ" value={formatDate(employee.departure_date)} />
          )}
          {rules.pay && (
            <InfoRow label={unit(rules.pay)} value={employee.gross_salary ? `${Number(employee.gross_salary).toLocaleString('fr-FR')} €` : null} />
          )}
          {rules.payroll && employee.silae_enabled && <InfoRow label="Matricule de paie" value={employee.payroll_number} />}
          <InfoRow label="Poste"            value={employee.job_title} />
          <InfoRow label="Département"      value={employee.department} />
        </div>
      </section>

      {/* Système */}
      <section className="info-section resume-system">
        <h2>Informations système</h2>
        <div className="info-grid">
          <InfoRow label="Compte créé le"  value={formatDate(employee.created_at)} />
          <InfoRow label="Invitation"      value={employee.invite_accepted ? 'Acceptée' : 'En attente'} />
          <InfoRow label="Statut"          value={employee.is_active ? 'Actif' : 'Inactif'} />
        </div>
      </section>
    </div>
  );
}
