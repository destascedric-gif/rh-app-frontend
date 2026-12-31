import Segmented from './Segmented';
import { CONTRACT_TYPES, rulesFor, withContract } from '../utils/contractRules';

// Champs du contrat, dans l'ordre d'importance (31 déc. 2026) : le type de
// contrat d'abord, puis seulement ce qu'il rend utile (utils/contractRules.js).
// types    : contrats proposés
// typeField: false quand le type est choisi ailleurs (fiche du gérant)
// short    : version de l'invitation (contrat et heures, le reste se complète
//            dans la fiche)
// fullTime : heures d'un temps plein dans l'entreprise (Paramètres)

const times = [{ value: 'Temps plein', label: 'Temps plein' }, { value: 'Temps partiel', label: 'Temps partiel' }];

export default function ContractFields({ form, setForm, types = CONTRACT_TYPES, typeField = true, silae = false, short = false, fullTime = 35 }) {
  const rules = rulesFor(form.contractType);
  const change = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  // Temps plein : les heures de l'entreprise, modifiables ; temps partiel : à saisir
  const chooseTime = (workTime) => setForm((f) => ({
    ...f,
    workTime,
    weeklyHours: workTime === 'Temps plein' ? fullTime : Number(f.weeklyHours) >= fullTime ? '' : f.weeklyHours,
  }));

  const partTime = rules.workTime && form.workTime === 'Temps partiel';
  const chosen = Boolean(form.contractType);

  return (
    <>
      {typeField && (
        <div className="field contract-type">
          <label>Type de contrat</label>
          <Segmented
            label="Type de contrat"
            options={types.map((t) => ({ value: t, label: t }))}
            value={form.contractType}
            onChange={(t) => setForm((f) => withContract(f, t, fullTime))}
          />
          {chosen && rules.note && <span className="hint">{rules.note}</span>}
        </div>
      )}
      {chosen && rules.workTime && (
        <div className="field contract-time">
          <label>Temps de travail</label>
          <Segmented label="Temps de travail" options={times} value={form.workTime} onChange={chooseTime} />
        </div>
      )}
      {chosen && rules.hours && (
        <div className="field">
          <label htmlFor="ct-hours">{rules.hours}</label>
          <input id="ct-hours" type="number" step="0.5" min="1" max="60" name="weeklyHours" value={form.weeklyHours}
            onChange={change} required={partTime} placeholder={partTime ? '24' : String(fullTime)} />
          {rules.hoursHint && <span className="hint">{rules.hoursHint}</span>}
        </div>
      )}
      {!short && chosen && (
        <>
          {rules.start && (
            <div className="field">
              <label htmlFor="ct-start">{rules.start}</label>
              <input id="ct-start" type="date" name="hireDate" value={form.hireDate} onChange={change} />
            </div>
          )}
          {rules.end && (
            <div className="field">
              <label htmlFor="ct-end">{rules.end}</label>
              <input id="ct-end" type="date" name="contractEndDate" value={form.contractEndDate} min={form.hireDate || undefined} onChange={change} />
              {rules.endHint && <span className="hint">{rules.endHint}</span>}
            </div>
          )}
          {rules.pay && (
            <div className="field">
              <label htmlFor="ct-pay">{rules.pay}</label>
              <input id="ct-pay" type="number" min="0" step="0.01" name="grossSalary" value={form.grossSalary} onChange={change} />
              {rules.payHint && <span className="hint">{rules.payHint}</span>}
            </div>
          )}
          {rules.payroll && silae && (
            <div className="field">
              <label htmlFor="ct-number">Matricule de paie (Silae)</label>
              <input id="ct-number" name="payrollNumber" value={form.payrollNumber} onChange={change} maxLength={20} placeholder="EMP0001" />
            </div>
          )}
        </>
      )}
    </>
  );
}
