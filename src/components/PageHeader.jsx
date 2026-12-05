import { useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import TopbarContext, { COMPACT_TOPBAR_QUERY } from '../context/TopbarContext';
import useMediaQuery from '../utils/useMediaQuery';

// Titre de la page et boutons d'action, affichés dans la barre du haut
// commune (Layout). Sur téléphone/tablette, les boutons restent en tête de
// page : la barre sombre n'a de place que pour le menu, le titre et la cloche.
// topbarActions : petits boutons à mettre dans la barre du haut même sur
// téléphone (ex. planning : filtre et « + », 11 nov. 2026), à côté de la
// cloche.
// titleAside : à côté du titre sur ordinateur (ex. onglets des magasins du
// planning, 5 déc. 2026) ; sur téléphone/tablette, en tête de page.
export default function PageHeader({ title, actions, topbarActions, titleAside }) {
  const { titleSlot, actionSlot } = useContext(TopbarContext);
  const compact = useMediaQuery(COMPACT_TOPBAR_QUERY);

  useEffect(() => { document.title = `${title} — Orgaly`; }, [title]);

  return (
    <>
      {titleSlot && createPortal(
        titleAside && !compact
          ? <div className="topbar-title-row"><h1 className="topbar-title">{title}</h1>{titleAside}</div>
          : <h1 className="topbar-title">{title}</h1>,
        titleSlot
      )}
      {titleAside && (compact || !titleSlot) && <div className="page-title-aside">{titleAside}</div>}
      {actions && (compact || !actionSlot
        ? <div className="page-actions">{actions}</div>
        : createPortal(actions, actionSlot))}
      {topbarActions && actionSlot && createPortal(topbarActions, actionSlot)}
    </>
  );
}
