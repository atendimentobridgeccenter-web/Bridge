import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import AdminLayout from '@/components/layout/AdminLayout'
import ProfessorLayout from '@/components/layout/ProfessorLayout'

// ── Admin (within AdminLayout sidebar shell) ──────────────────
const AdminHome         = lazy(() => import('@/pages/admin/AdminHome'))
const Leads             = lazy(() => import('@/pages/admin/LeadsPage'))
const LeadProfile       = lazy(() => import('@/pages/admin/LeadProfilePage'))
const Contacts          = lazy(() => import('@/pages/admin/ContactsPage'))
const Products          = lazy(() => import('@/pages/admin/Products'))
const ProductBuilder    = lazy(() => import('@/pages/admin/ProductBuilder'))
const ProductConfigPage = lazy(() => import('@/pages/admin/ProductConfigPage'))
const SettingsPage      = lazy(() => import('@/pages/admin/SettingsPage'))
const StudentsPage      = lazy(() => import('@/pages/admin/StudentsPage'))
const AulasPage         = lazy(() => import('@/pages/admin/AulasPage'))
const ProfessoresPage   = lazy(() => import('@/pages/admin/ProfessoresPage'))
const MatriculasPage    = lazy(() => import('@/pages/admin/MatriculasPage'))
const StudentProfile    = lazy(() => import('@/pages/admin/StudentProfilePage'))
// Página de desenvolvimento do design system (OS-016). Fora do menu de
// propósito — não está em Sidebar.tsx.
const DesignPage         = lazy(() => import('@/pages/admin/DesignPage'))

// ── Portal do professor ───────────────────────────────────────
const ProfessorHome     = lazy(() => import('@/pages/professor/ProfessorHome'))
const ProfessorClass    = lazy(() => import('@/pages/professor/ProfessorClassPage'))
const ProfessorStudents = lazy(() => import('@/pages/professor/ProfessorStudentsPage'))
const PessoasPage       = lazy(() => import('@/pages/admin/PessoasPage'))
const FinanceiroPage    = lazy(() => import('@/pages/admin/FinanceiroPage'))
const AcessosPage       = lazy(() => import('@/pages/admin/AcessosPage'))
const CuponsPage        = lazy(() => import('@/pages/admin/CuponsPage'))
const PipelinePage      = lazy(() => import('@/pages/admin/PipelinePage'))

// ── Auth ──────────────────────────────────────────────────────
const Login         = lazy(() => import('@/pages/Login'))
const ResetPassword = lazy(() => import('@/pages/ResetPassword'))

// ── Public ────────────────────────────────────────────────────
const Apply               = lazy(() => import('@/pages/Apply'))
const Success             = lazy(() => import('@/pages/Success'))
const LandingPageRenderer = lazy(() => import('@/pages/LandingPage'))

// ── Members area ──────────────────────────────────────────────
const MyProducts    = lazy(() => import('@/pages/MyProducts'))
const ProductViewer = lazy(() => import('@/pages/ProductViewer'))

// ── Dev preview ───────────────────────────────────────────────
const PreviewQuizz  = lazy(() => import('@/pages/PreviewQuizz'))

function Spinner() {
  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
      <div className="w-7 h-7 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors closeButton />
      <Suspense fallback={<Spinner />}>
        <Routes>
          {/* ── Root redirect ── */}
          <Route path="/" element={<Navigate to="/admin" replace />} />

          {/* ── Auth ── */}
          <Route path="/login"          element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* ── Admin (with sidebar) ── */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index                          element={<AdminHome />} />
            <Route path="leads"                   element={<Leads />} />
            <Route path="leads/:id"               element={<LeadProfile />} />
            <Route path="alunos"                  element={<StudentsPage />} />
            <Route path="alunos/:id"              element={<StudentProfile />} />
            <Route path="aulas"                   element={<AulasPage />} />
            <Route path="professores"             element={<ProfessoresPage />} />
            <Route path="turmas"                  element={<Navigate to="/admin/aulas" replace />} />
            <Route path="matriculas"              element={<MatriculasPage />} />
            <Route path="contatos"                element={<Contacts />} />
            <Route path="pessoas"                 element={<PessoasPage />} />
            <Route path="financeiro"              element={<FinanceiroPage />} />
            <Route path="acessos"                 element={<AcessosPage />} />
            <Route path="cupons"                  element={<CuponsPage />} />
            <Route path="pipeline"               element={<PipelinePage />} />
            <Route path="products"                element={<Products />} />
            <Route path="products/:id"            element={<ProductConfigPage />} />
            <Route path="products/:id/edit"       element={<ProductBuilder />} />
            <Route path="settings"                element={<SettingsPage />} />
            <Route path="_design"                 element={<DesignPage />} />
          </Route>

          {/* ── Portal do professor ── */}
          <Route path="/professor" element={<ProfessorLayout />}>
            <Route index              element={<ProfessorHome />} />
            <Route path="turmas/:id"  element={<ProfessorClass />} />
            <Route path="alunos"      element={<ProfessorStudents />} />
          </Route>

          {/* ── Public form ── */}
          <Route path="/apply"                    element={<Apply />} />
          <Route path="/obrigado"                 element={<Success />} />

          {/* ── Members area ── */}
          <Route path="/my-products"              element={<MyProducts />} />
          <Route path="/view/:product_slug"       element={<ProductViewer />} />

          {/* ── Dev preview ── */}
          <Route path="/preview-quizz"            element={<PreviewQuizz />} />

          {/* ── Public landing pages — must be last ── */}
          <Route path="/:slug"                    element={<LandingPageRenderer />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
