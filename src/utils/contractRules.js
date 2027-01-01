// Fiche salarié selon le contrat (31 déc. 2026, demande de Cédric) : le type
// de contrat est la première donnée demandée, et il décide de toutes les
// autres. Une seule table, lue par le formulaire, l'invitation, la fiche et
// « Mon compte ». Côté serveur : src/services/contractRules.js, à changer en
// même temps.
//
// workTime : temps plein / temps partiel demandé
// hours    : libellé des heures par semaine (null : pas d'heures)
// start    : libellé de la date de début (null : pas de date)
// end      : libellé de la date de fin (null : pas de date de fin)
// pay      : libellé de la rémunération (null : pas de rémunération)
// payroll  : suivi par le comptable (matricule, récap de paie)
// birthDate: date de naissance demandée
// paidLeave: acquiert des congés payés
export const CONTRACT_TYPES = ['CDI', 'CDD', 'Alternance', 'Stage', 'Freelance'];

const EMPLOYEE = {
  workTime: true, hours: 'Heures par semaine', start: "Date d'embauche", end: null,
  pay: 'Salaire brut mensuel (€)', payroll: true, birthDate: true, paidLeave: true,
};

const CONTRACT_RULES = {
  CDI: EMPLOYEE,
  CDD: { ...EMPLOYEE, end: 'Fin du contrat', endHint: 'Vide si la date n\'est pas connue (remplacement).' },
  // Toujours à temps plein : les heures d'école comptent comme du travail
  Alternance: { ...EMPLOYEE, workTime: false, end: 'Fin du contrat', hoursHint: 'École comprise.' },
  Stage: {
    ...EMPLOYEE, workTime: false, hours: 'Heures de présence par semaine',
    start: 'Début du stage', end: 'Fin du stage', pay: 'Gratification mensuelle (€)', paidLeave: false,
    payHint: 'Obligatoire au-delà de 2 mois de stage.',
    note: 'Un stagiaire n\'a ni heures supplémentaires ni congés payés acquis.',
  },
  Freelance: {
    workTime: false, hours: null, start: 'Début de la mission', end: null, pay: null, payroll: false,
    birthDate: false, paidLeave: false,
    note: 'Un freelance vous envoie ses factures : il n\'est ni dans le récap de paie, ni dans les soldes de congés.',
  },
  // Gérant qui travaille en boutique (fiche du compte gérant seulement)
  Dirigeant: {
    ...EMPLOYEE, workTime: false, hours: null, start: 'En fonction depuis', paidLeave: false,
    pay: 'Rémunération brute mensuelle (€)', payHint: 'Fixe : elle ne dépend pas de vos heures au planning.',
  },
  'Non salarié': {
    workTime: false, hours: null, start: null, end: null, pay: null, payroll: false, birthDate: false, paidLeave: false,
  },
};

export const rulesFor = (type) => CONTRACT_RULES[type] ?? EMPLOYEE;

// Choisir un contrat : temps plein proposé, sans toucher à ce qui est déjà saisi
export const withContract = (form, contractType, fullTime) => {
  const next = rulesFor(contractType);
  const workTime = next.workTime
    ? form.workTime || (form.weeklyHours && Number(form.weeklyHours) < fullTime ? 'Temps partiel' : 'Temps plein')
    : form.workTime;
  const needsHours = next.hours && !form.weeklyHours && !(next.workTime && workTime === 'Temps partiel');
  return { ...form, contractType, workTime, ...(needsHours ? { weeklyHours: fullTime } : {}) };
};

// Fiche du gérant : réponse à « Recevez-vous une fiche de paie ? » d'après le
// contrat enregistré (un vrai contrat de travail : CDI ou CDD)
export const payKey = (contractType) => (!contractType ? ''
  : ['Dirigeant', 'Non salarié'].includes(contractType) ? contractType : 'contrat');
