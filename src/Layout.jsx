import { useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from './context/AuthContext'
import { getSettings } from './api/settings'
import {
  DashboardIcon, EmployeesIcon, LeavesIcon, ScheduleIcon, PayrollIcon, TimesheetIcon, SettingsIcon, BillingIcon,
  HelpIcon, LogoutIcon,
} from './components/NavIcons'
import { LegalLinks } from './pages/legal/LegalLayout'
import { EDITOR } from './legal/legalInfo'
import useTableCellLabels from './utils/useTableCellLabels'
import TopbarContext from './context/TopbarContext'
import NotificationBell from './components/NotificationBell'
import BrandMark from './components/BrandMark'
import { normalizePrimaryColor } from './utils/brandColor'

export default function Layout({ children }) {
  const navigate  = useNavigate()
  const location  = useLocation()
  const { user, token, logout, isAdmin, managedSite } = useAuth()
  // Menu mobile ouvert pour la page affichée : il se referme tout seul quand
  // on change de page (sans effet qui remet l'état à zéro après coup)
  const [menuPath, setMenuPath] = useState(null)
  const menuOpen = menuPath === location.pathname
  const setMenuOpen = (open) => setMenuPath(open ? location.pathname : null)
  const mainRef = useRef(null)
  // Emplacements de la barre du haut, remplis par les pages (PageHeader)
  const [titleSlot, setTitleSlot] = useState(null)
  const [actionSlot, setActionSlot] = useState(null)
  useTableCellLabels(mainRef)

  // Applique la couleur principale personnalisée par l'entreprise
  useEffect(() => {
    if (!token) return
    getSettings(token)
      .then((s) => {
        document.documentElement.style.setProperty('--primary', normalizePrimaryColor(s.primary_color))
      })
      .catch(() => {})
  }, [token])

  const handleLogout = () => { logout(); navigate('/login'); }

  const isActive = (path) => location.pathname.startsWith(path) ? 'nav-item active' : 'nav-item'

  const go = (path) => navigate(path)

  return (
    <TopbarContext.Provider value={{ titleSlot, actionSlot }}>
    <div className="app-layout">

      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}

      <div className={`sidebar${menuOpen ? ' open' : ''}`}>
        <div className="sidebar-logo sidebar-logo-row">
          <div className="sidebar-logo-mark">
            <BrandMark size={20} color="#FFFFFF" />
          </div>
          <div className="logo-name">Orgaly</div>
        </div>

        {isAdmin ? (
          <>
            <button className={isActive('/dashboard')} onClick={() => go('/dashboard')}><DashboardIcon /> Tableau de bord</button>
            <button className={isActive('/admin/schedule')} onClick={() => go('/admin/schedule')}><ScheduleIcon /> Planning</button>
            <button className={isActive('/admin/leaves')} onClick={() => go('/admin/leaves')}><LeavesIcon /> Congés et absences</button>
            {/* Pointages de toute l'équipe (refonte du 7 déc. 2026) */}
            <button className={isActive('/pointages')} onClick={() => go('/pointages')}><TimesheetIcon /> Pointages</button>
            {/* Récap de paie pour l'expert-comptable (6 déc. 2026, remplace la Paie) */}
            <button className={isActive('/admin/payroll')} onClick={() => go('/admin/payroll')}><PayrollIcon /> Récap de paie</button>
            <button className={isActive('/employees')} onClick={() => go('/employees')}><EmployeesIcon /> Équipe</button>
          </>
        ) : (
          <>
            <button className={isActive('/mon-espace')} onClick={() => go('/mon-espace')}><DashboardIcon /> Mon espace</button>
            <button className={isActive('/mon-planning')} onClick={() => go('/mon-planning')}><ScheduleIcon /> Mon planning</button>
            <button className={isActive('/mes-conges')} onClick={() => go('/mes-conges')}><LeavesIcon /> Mes congés</button>
            <button className={isActive('/mon-pointage')} onClick={() => go('/mon-pointage')}><TimesheetIcon /> Mon pointage</button>
            {/* Responsable d'un magasin : la partie « Magasin de … » (5 déc. 2026) */}
            {managedSite && (
              <>
                <div className="nav-section nav-section--site">
                  Magasin de {managedSite.name}
                </div>
                <button className={isActive('/dashboard')} onClick={() => go('/dashboard')}><DashboardIcon /> Demandes et journée</button>
                <button className={isActive('/admin/schedule')} onClick={() => go('/admin/schedule')}><ScheduleIcon /> Planning du magasin</button>
                <button className={isActive('/admin/leaves')} onClick={() => go('/admin/leaves')}><LeavesIcon /> Congés à valider</button>
                <button className={isActive('/pointages')} onClick={() => go('/pointages')}><TimesheetIcon /> Pointages</button>
              </>
            )}
          </>
        )}

        {/* Réglages et aide, séparés des pages de travail, en bas du menu */}
        <div className="nav-bottom">
          {isAdmin && (
            <>
              <button className={isActive('/abonnement')} onClick={() => go('/abonnement')}><BillingIcon /> Abonnement</button>
              <button className={isActive('/parametres')} onClick={() => go('/parametres')}><SettingsIcon /> Paramètres</button>
            </>
          )}
          {!isAdmin && (
            <button className={isActive('/mon-compte')} onClick={() => go('/mon-compte')}><SettingsIcon /> Mon compte</button>
          )}
          {/* Ouvre la messagerie de l'utilisateur vers l'adresse de contact d'Orgaly */}
          <a className="nav-item nav-item--help" href={`mailto:${EDITOR.email}?subject=${encodeURIComponent("Besoin d'aide sur Orgaly")}`}>
            <HelpIcon /> Besoin d'aide ?
          </a>
        </div>

        <div className="sidebar-bottom">
          <div className="user-chip">
            <div className="user-avatar">{user?.firstName?.[0]}{user?.lastName?.[0]}</div>
            <div className="user-chip-text">
              <div className="user-name">{user?.firstName} {user?.lastName}</div>
              <div className="user-role">{isAdmin ? 'Administrateur' : managedSite ? 'Responsable' : 'Employé'}</div>
            </div>
            <button className="logout-btn" onClick={handleLogout} aria-label="Se déconnecter" title="Se déconnecter"><LogoutIcon /></button>
          </div>
          <LegalLinks className="legal-links legal-links--sidebar" />
        </div>
      </div>

      <div className="main-content" ref={mainRef}>
        {/* Barre du haut commune : titre et boutons fournis par chaque page
            (PageHeader), cloche des demandes en attente. Sur téléphone, elle
            porte aussi le bouton du menu. */}
        <header className="topbar">
          <button
            className="mobile-menu-btn"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={menuOpen}
          >
            <span /><span /><span />
          </button>
          <div className="topbar-title-slot" ref={setTitleSlot} />
          <div className="topbar-right">
            <NotificationBell />
            <div className="topbar-actions" ref={setActionSlot} />
          </div>
        </header>
        {children}
      </div>
    </div>
    </TopbarContext.Provider>
  )
}
