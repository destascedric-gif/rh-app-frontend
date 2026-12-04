// Dates en français avec « 1er » pour le premier jour du mois : « 1er janvier »,
// pas « 1 janvier » (petit défaut corrigé le 4 déc. 2026). Le navigateur
// écrit toujours « 1 janvier » : on remplace seulement le numéro du jour.

// Numéro du jour pour un texte écrit à la main : 1 → « 1er », 12 → « 12 »
export const dayNum = (n) => (Number(n) === 1 ? '1er' : String(Number(n)));

// Comme date.toLocaleDateString('fr-FR', options), avec « 1er » quand le mois
// est écrit en lettres (« 1er janv. », « lundi 1er décembre »). Les dates en
// chiffres (01/12/2026) restent telles quelles.
export const frDate = (d, options = {}) => {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return date.toLocaleDateString('fr-FR', options);
  const monthInLetters = options.month === 'long' || options.month === 'short';
  return new Intl.DateTimeFormat('fr-FR', options)
    .formatToParts(date)
    .map((p) => (p.type === 'day' && monthInLetters ? dayNum(p.value) : p.value))
    .join('');
};
