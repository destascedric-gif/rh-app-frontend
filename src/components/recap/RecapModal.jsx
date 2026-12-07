import { useEffect, useRef } from 'react';

// Fenêtre des écrans du récap de paie : se ferme avec Échap ou la croix.
// Un clic à côté ne ferme pas (on ne perd pas une saisie par erreur).
export default function RecapModal({ title, subtitle, className = '', onClose, children }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.querySelector('[data-autofocus], input, textarea, select')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="modal-overlay">
      <div ref={ref} className={`modal modal-b rc-modal ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="rc-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="rc-modal-sub">{subtitle}</p>}
          </div>
          <button type="button" className="rc-modal-close" onClick={onClose} aria-label="Fermer">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                 strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
