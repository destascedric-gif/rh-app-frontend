// Boutons collés à choix unique (refonte du style, lot 2, 7 déc. 2026) :
// remplace une liste déroulante quand il n'y a que 2 à 4 choix courts
// (type de créneau, magasin, Créneau de travail / Réunion).
// options : [{ value, label, icon? }]
export default function Segmented({ options, value, onChange, label, className = '' }) {
  return (
    <div className={`seg${className ? ` ${className}` : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            className={`seg-btn${on ? ' seg-btn--on' : ''}`}
            onClick={() => { if (!on) onChange(o.value); }}
            title={typeof o.label === 'string' ? o.label : undefined}
          >
            {o.icon}
            <span className="seg-label">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
