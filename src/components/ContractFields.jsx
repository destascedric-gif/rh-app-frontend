import Segmented from './Segmented';
import { CONTRACT_TYPES, rulesFor } from '../utils/contractRules';

// Champs du contrat, dans l'ordre d'importance (31 déc. 2026) : le type de
// contrat d'abord, puis seulement ce qu'il rend utile (voir contractRules.js).
// short : version courte de l'invitation (contrat et heures, le reste se
// complète dans la fiche).

const FULL_TIME = 35;
const types = CONTRACT_TYPES.map((t) => ({ value: t, label: t }));
const times = [{ value: 'Temps plein', label: 'Temps plein' }, { value: 'Temps partiel', label: 'Temps partiel' }];

export default function ContractFields({ form, setForm, silae = false, short = false }) {
  const rules = rulesFor(form.contractType);
  const set = (v) => setForm((f) => ({ ...f, ...v }));
  const change = (e) => set({ [e.target.name]: e.target.value });

  // Temps plein : 35 h proposées, modifiables ; temps partiel : à saisir
  const chooseTime = (workTime) => set({
    workTime,
    weeklyHours: workTime === 'Temps plein' ? FULL_TIME : Number(form.weeklyHours) >= FULL_TIME ? '' : form.weeklyHours,
  });
  const chooseType = (contractType) => {
    const next = rulesFor(contractType);
    set({ contractType, ...(next.hours && !next.workTime && !form.weeklyHours ? { weeklyHours: FULL_TIME } : {}) });
  };

  const partTime = rules.workTime && form.workTime === 'Temps partiel';
  const showHours = rules.hours && form.contractType && (!rules.workTime || form.workTime);

  return (
    <>
      <div className="field contract-type">
        <label>Type de contrat</label>
        <Segmented label="Type de contrat" options={types} value={form.contractType} onChange={chooseType} />
        {rules.note && <span className="hint">{rules.note}</span>}
      </div>
      {form.contractType && rules.workTime && (
        <div className="field contract-time">
          <label>Temps de travail</label>
          <Segmented label="Temps de travail" options={times} value={form.workTime} onChange={chooseTime} />
        </div>
      )}
      {showHours && (
        <div className="field">
          <label htmlFor="ct-hours">{rules.hours}</label>
          <input id="ct-hours" type="number" step="0.5" min="1" max="60" name="weeklyHours" value={form.weeklyHours}
            onChange={change} required={partTime} placeholder={partTime ? '24' : '35'} />
          {rules.hoursHint && <span className="hint">{rules.hoursHint}</span>}
        </div>
      )}
      {!short && form.contractType && (
        <>
          <div className="field">
            <label htmlFor="ct-start">{rules.start}</label>
            <input id="ct-start" type="date" name="hireDate" value={form.hireDate} onChange={change} />
          </div>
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
              <input id="ct-pay" type="number" name="grossSalary" value={form.grossSalary} onChange={change} placeholder={form.contractType === 'Stage' ? '' : '2500'} />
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
