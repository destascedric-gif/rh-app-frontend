import RecapModal from './RecapModal';
import { sentAtLabel } from './recapFormat';

// « Voir ce qui a changé » : différences entre le dernier envoi et le récap
// d'aujourd'hui, salarié par salarié (6 déc. 2026)
export default function RecapChangesModal({ changes, lastSent, onClose, onResend }) {
  const byPerson = [];
  for (const c of changes) {
    let group = byPerson.find((g) => g.userId === c.userId);
    if (!group) { group = { userId: c.userId, name: c.name, rows: [] }; byPerson.push(group); }
    group.rows.push(c);
  }

  return (
    <RecapModal
      title="Ce qui a changé"
      subtitle={`Depuis l'envoi du ${sentAtLabel(lastSent.sentAt)}`}
      className="rc-changes-modal"
      onClose={onClose}
    >
      <div className="rc-changes">
        {byPerson.map((g) => (
          <section key={g.userId}>
            <h4>{g.name}</h4>
            <ul>
              {g.rows.map((c, i) => (
                <li key={i}>
                  <span className="rc-changes-field">{c.field}</span>
                  <span className="rc-changes-before">{c.before}</span>
                  <span className="rc-changes-arrow" aria-label="devient">→</span>
                  <strong>{c.after}</strong>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>Fermer</button>
        <button type="button" className="btn-primary" onClick={onResend}>Renvoyer une version corrigée</button>
      </div>
    </RecapModal>
  );
}
