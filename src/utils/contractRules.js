// Fiche salarié selon le contrat (31 déc. 2026, demande de Cédric) : le type
// de contrat est la première donnée demandée, et il décide de toutes les
// autres. Une seule table, lue par le formulaire, l'invitation et la fiche :
// pour changer ce qui est demandé à un contrat, on ne modifie que ces lignes.
//
// workTime : temps plein / temps partiel demandé
// hours    : libellé des heures par semaine (null : pas d'heures)
// start    : libellé de la date de début
// end      : libellé de la date de fin (null : pas de date de fin)
// pay      : libellé de la rémunération (null : pas de rémunération)
// payroll  : suivi par le comptable (matricule, récap de paie)
// birthDate: date de naissance demandée
export const CONTRACT_TYPES = ['CDI', 'CDD', 'Alternance', 'Stage', 'Freelance'];

const EMPLOYEE = {
  workTime: true, hours: 'Heures par semaine', start: "Date d'embauche", end: null,
  pay: 'Salaire brut mensuel (€)', payroll: true, birthDate: true, note: null,
};

export const CONTRACT_RULES = {
  CDI: EMPLOYEE,
  CDD: { ...EMPLOYEE, end: 'Fin du contrat', endHint: 'Vide si la date n\'est pas connue (remplacement).' },
  // Toujours à temps plein : les heures d'école comptent comme du travail
  Alternance: { ...EMPLOYEE, workTime: false, end: 'Fin du contrat', hoursHint: 'École comprise.' },
  Stage: {
    ...EMPLOYEE, workTime: false, hours: 'Heures de présence par semaine',
    start: 'Début du stage', end: 'Fin du stage', pay: 'Gratification mensuelle (€)',
    payHint: 'Obligatoire au-delà de 2 mois de stage.',
    note: 'Un stagiaire n\'a ni heures supplémentaires ni congés payés acquis.',
  },
  Freelance: {
    workTime: false, hours: null, start: 'Début de la mission', end: null, pay: null, payroll: false, birthDate: false,
    note: 'Un freelance vous envoie ses factures : il n\'est ni dans le récap de paie, ni dans les soldes de congés.',
  },
};

export const rulesFor = (type) => CONTRACT_RULES[type] ?? EMPLOYEE;
