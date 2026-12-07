import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './Layout'
import Login from './pages/Login'
import SetupAdmin from './pages/SetupAdmin'
import SetupCompany from './pages/SetupCompany'
import AcceptInvite from './pages/AcceptInvite'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import EmployeeList from './pages/EmployeeList'
import EmployeeDetail from './pages/EmployeeDetail'
import EmployeeForm from './pages/EmployeeForm'
import AdminLeaves from './pages/AdminLeaves'
import MyLeaves from './pages/MyLeaves'
import MySpace from './pages/MySpace'
import AdminSchedule from './pages/AdminSchedule'
import MySchedule from './pages/MySchedule'
import RecapPaie from './pages/RecapPaie'
import InviteEmployee from './pages/InviteEmployee'
import MyTimesheet from './pages/MyTimesheet'
import Pointages from './pages/Pointages'
import ClockScan from './pages/ClockScan'
import MyAccount from './pages/MyAccount'
import Settings from './pages/Settings'
import Billing from './pages/Billing'
import Landing from './pages/Landing'
import Tarifs from './pages/site/Tarifs'
import Contact from './pages/site/Contact'
import MentionsLegales from './pages/legal/MentionsLegales'
import Cgu from './pages/legal/Cgu'
import Cgv from './pages/legal/Cgv'
import Confidentialite from './pages/legal/Confidentialite'
import Dpa from './pages/legal/Dpa'
import NePasCompter from './pages/NePasCompter'
import Pilotage from './pages/pilotage/Pilotage'
import PilotageLayout from './pages/pilotage/PilotageLayout'
import PilEntreprises from './pages/pilotage/PilEntreprises'
import PilEntreprise from './pages/pilotage/PilEntreprise'
import PilFormules from './pages/pilotage/PilFormules'
import PilJournal from './pages/pilotage/PilJournal'
import PilSante from './pages/pilotage/PilSante'
import PilIA from './pages/pilotage/PilIA'
import PilVisites from './pages/pilotage/PilVisites'
import PilSecurite from './pages/pilotage/PilSecurite'
import VisitTracker from './components/VisitTracker'
import OwnerSetup from './pages/pilotage/OwnerSetup'

// managerOk : page ouverte aussi au responsable d'un magasin (5 déc. 2026),
// limitée par le serveur à son magasin
const PrivateRoute = ({ children, adminOnly = false, managerOk = false }) => {
  const { user, loading, managedSite } = useAuth()
  if (loading) return <div>Chargement…</div>
  if (!user) return <Navigate to="/login" />
  // Le propriétaire d'Orgaly n'a pas d'entreprise : seul le pilotage le concerne
  if (user.role === 'owner') return <Navigate to="/pilotage" />
  if (adminOnly && user.role !== 'admin') {
    if (managerOk && managedSite === undefined) return <div>Chargement…</div>
    if (!(managerOk && managedSite)) return <Navigate to="/mon-espace" />
  }
  return <Layout>{children}</Layout>
}

// Page de pilotage : propriétaire d'Orgaly uniquement (vérifié aussi par le serveur)
const OwnerRoute = ({ children }) => {
  const { user, loading } = useAuth()
  if (loading) return <div>Chargement…</div>
  if (!user) return <Navigate to="/login" />
  if (user.role !== 'owner') return <Navigate to="/" />
  return children
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <VisitTracker />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/tarifs" element={<Tarifs />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/setup/admin" element={<SetupAdmin />} />
          <Route path="/setup/company" element={<SetupCompany />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
          <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
          <Route path="/reinitialiser-mot-de-passe" element={<ResetPassword />} />
          {/* Documents légaux : publics, accessibles sans compte */}
          <Route path="/mentions-legales" element={<MentionsLegales />} />
          <Route path="/cgu" element={<Cgu />} />
          <Route path="/cgv" element={<Cgv />} />
          <Route path="/confidentialite" element={<Confidentialite />} />
          <Route path="/dpa" element={<Dpa />} />
          <Route path="/ne-pas-compter" element={<NePasCompter />} />
          {/* Pilotage : tableau de bord et pages de détail, menu commun */}
          <Route path="/pilotage" element={<OwnerRoute><PilotageLayout /></OwnerRoute>}>
            <Route index element={<Pilotage />} />
            <Route path="entreprises" element={<PilEntreprises />} />
            <Route path="entreprises/:id" element={<PilEntreprise />} />
            <Route path="formules" element={<PilFormules />} />
            <Route path="journal" element={<PilJournal />} />
            <Route path="sante" element={<PilSante />} />
            <Route path="ia" element={<PilIA />} />
            <Route path="visites" element={<PilVisites />} />
            <Route path="securite" element={<PilSecurite />} />
          </Route>
          <Route path="/proprietaire/activer" element={<OwnerSetup />} />
          <Route path="/dashboard" element={<PrivateRoute adminOnly managerOk><Dashboard /></PrivateRoute>} />
          <Route path="/employees" element={<PrivateRoute adminOnly><EmployeeList /></PrivateRoute>} />
          <Route path="/employees/:id" element={<PrivateRoute adminOnly><EmployeeDetail /></PrivateRoute>} />
          <Route path="/employees/:id/edit" element={<PrivateRoute adminOnly><EmployeeForm /></PrivateRoute>} />
          <Route path="/invite" element={<PrivateRoute adminOnly><InviteEmployee /></PrivateRoute>} />
          <Route path="/admin/leaves" element={<PrivateRoute adminOnly managerOk><AdminLeaves /></PrivateRoute>} />
          <Route path="/admin/schedule" element={<PrivateRoute adminOnly managerOk><AdminSchedule /></PrivateRoute>} />
          {/* Pointages de l'équipe (refonte du 7 déc. 2026) : gérant et responsable */}
          <Route path="/pointages" element={<PrivateRoute adminOnly managerOk><Pointages /></PrivateRoute>} />
          <Route path="/admin/payroll" element={<PrivateRoute adminOnly><RecapPaie /></PrivateRoute>} />
          <Route path="/parametres" element={<PrivateRoute adminOnly><Settings /></PrivateRoute>} />
          <Route path="/abonnement" element={<PrivateRoute adminOnly><Billing /></PrivateRoute>} />
          <Route path="/mon-espace" element={<PrivateRoute><MySpace /></PrivateRoute>} />
          <Route path="/mes-conges" element={<PrivateRoute><MyLeaves /></PrivateRoute>} />
          <Route path="/mon-planning" element={<PrivateRoute><MySchedule /></PrivateRoute>} />
          <Route path="/mon-pointage" element={<PrivateRoute><MyTimesheet /></PrivateRoute>} />
          {/* QR code imprimé du magasin (6 déc. 2026) : page à part, sans menu */}
          <Route path="/pointer/:code" element={<ClockScan />} />
          <Route path="/mon-compte" element={<PrivateRoute><MyAccount /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App