import Segmented from '../Segmented';

// En haut de la fenêtre « Nouveau créneau » : Créneau de travail / Réunion
// (refonte du style, lot 2 : le bouton « + Réunion » de la barre du planning
// est rangé ici, choix de Cédric du 7 déc. 2026).

const iconProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};

const ClockIcon = () => (
  <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);

const PeopleIcon = () => (
  <svg {...iconProps}>
    <circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" />
    <circle cx="17" cy="9" r="2.6" /><path d="M17 14.5c2.3.3 4 1.9 4.6 4.5" />
  </svg>
);

const KINDS = [
  // Sur téléphone, « de travail » est masqué (sinon « Créneau de tr… »)
  { value: 'shift',   label: <>Créneau<span className="kt-long"> de travail</span></>, icon: <ClockIcon /> },
  { value: 'meeting', label: 'Réunion',            icon: <PeopleIcon /> },
];

export default function KindToggle({ value, onChange }) {
  return <Segmented options={KINDS} value={value} onChange={onChange} label="Type d'ajout" className="kind-toggle" />;
}
