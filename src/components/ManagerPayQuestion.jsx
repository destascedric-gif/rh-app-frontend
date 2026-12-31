import { payKey } from '../utils/contractRules';

// Fiche du gérant qui travaille en boutique (31 déc. 2026, demande de Cédric).
// Son statut dépend de la société, et peu de gérants en connaissent le nom :
// on demande donc ce qu'ils savent, s'ils reçoivent une fiche de paie. La
// réponse donne le « contrat » enregistré (utils/contractRules.js).
const CHOICES = [
  { key: 'Dirigeant', title: 'Oui, comme dirigeant', text: 'Président de SAS, ou gérant de SARL avec 50 % des parts ou moins.' },
  { key: 'contrat', title: 'Oui, avec un contrat de travail', text: 'Un contrat signé en plus, pour un poste précis.' },
  { key: 'Non salarié', title: 'Non', text: 'Gérant de SARL avec plus de 50 % des parts, entreprise individuelle ou micro-entreprise.' },
];

export default function ManagerPayQuestion({ contractType, onChange }) {
  const current = payKey(contractType);
  return (
    <div className="mgr-pay" role="radiogroup" aria-labelledby="mgr-pay-q">
      <p id="mgr-pay-q" className="mgr-pay-q">Recevez-vous une fiche de paie ?</p>
      <div className="mgr-pay-list">
        {CHOICES.map((c) => (
          <button
            key={c.key} type="button" role="radio" aria-checked={current === c.key}
            className={`mgr-pay-btn${current === c.key ? ' on' : ''}`}
            onClick={() => { if (current !== c.key) onChange(c.key === 'contrat' ? 'CDI' : c.key); }}
          >
            <strong>{c.title}</strong>
            <span>{c.text}</span>
          </button>
        ))}
      </div>
      {current === 'Non salarié' && (
        <p className="mgr-pay-note">Rien d'autre à remplir : vous êtes au planning, mais pas dans le récap de paie.</p>
      )}
    </div>
  );
}
