import Segmented from '../Segmented';
import Select from '../Select';
import useMediaQuery from '../../utils/useMediaQuery';

// Choix du magasin dans la fenêtre du créneau (demande de Cédric, 7 déc. 2026).
// Même règle que les onglets du planning (SiteTabs) : boutons pour 2 ou 3
// magasins aux noms courts ; liste déroulante à partir de 4 magasins (3 sur
// téléphone) ou dès qu'un nom dépasse 18 caractères.
// value null = chacun dans son magasin habituel (plusieurs salariés de
// magasins différents, rien choisi à la main).
const LONG_NAME = 18;

export default function SiteChoiceField({ sites, value, onChange }) {
  const phone = useMediaQuery('(max-width: 700px)');
  const asList = sites.length >= (phone ? 3 : 4) || sites.some((s) => s.name.length > LONG_NAME);

  return (
    <div className="field">
      <label>Magasin</label>
      {asList ? (
        <Select value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label="Magasin">
          {value === null && <option value="" disabled>Magasin habituel de chacun</option>}
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      ) : (
        <Segmented
          options={sites.map((s) => ({ value: s.id, label: s.name }))}
          value={value}
          onChange={onChange}
          label="Magasin"
        />
      )}
      {value === null && <span className="hint">Chacun dans son magasin habituel.</span>}
    </div>
  );
}
