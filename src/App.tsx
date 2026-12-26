import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { AuthPage } from '@/components/account/AuthPage'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import { Loading } from '@/components/layout/Loading'
import Shell from '@/components/layout/Shell'
import { useApp } from '@/context/AppContext'
import { ChallengesProvider } from '@/context/ChallengesContext'
import Home from '@/pages/Home'
import Login from '@/pages/Login'
import ResetPassword from '@/pages/ResetPassword'

const Daily = lazy(() => import('@/pages/Daily'))
const Profile = lazy(() => import('@/pages/Profile'))
const Friends = lazy(() => import('@/pages/Friends'))
const FriendProfile = lazy(() => import('@/pages/FriendProfile'))
const Competitions = lazy(() => import('@/pages/Competitions'))
const MockInterview = lazy(() => import('@/pages/MockInterview'))
const MockExam = lazy(() => import('@/pages/MockExam'))
const Assistant = lazy(() => import('@/pages/Assistant'))
const BlueBook = lazy(() => import('@/pages/BlueBook'))
const BlueBookCompany = lazy(() => import('@/pages/BlueBookCompany'))
const Material = lazy(() => import('@/pages/Material'))
const StudyTrack = lazy(() => import('@/pages/StudyTrack'))
const Practice = lazy(() => import('@/pages/Practice'))
const PracticeCase = lazy(() => import('@/pages/PracticeCase'))
const PracticeProblem = lazy(() => import('@/pages/PracticeProblem'))
const PracticeSqlProblem = lazy(() => import('@/pages/PracticeSqlProblem'))
const QuestionBank = lazy(() => import('@/pages/QuestionBank'))
const Guide = lazy(() => import('@/pages/Guide'))
const Forum = lazy(() => import('@/pages/Forum'))
const ForumThread = lazy(() => import('@/pages/ForumThread'))
const Admin = lazy(() => import('@/pages/Admin'))
const Attempts = lazy(() => import('@/pages/Attempts'))
const Attempt = lazy(() => import('@/pages/Attempt'))
const NotFound = lazy(() => import('@/pages/NotFound'))

function RequireAuth() {
  const { signedIn, profile } = useApp()
  const { pathname, search, hash } = useLocation()
  if (!signedIn) return <Navigate to="/login" replace state={{ from: pathname + search + hash }} />
  return (
    <ChallengesProvider key={profile.id}>
      <Outlet />
    </ChallengesProvider>
  )
}

/** Keeps the account, and what is still being saved, when an editor page fails. `Shell` has its own. */
function EditorPage() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname}>
      <Outlet />
    </ErrorBoundary>
  )
}

function SignedOutOnly({ children }: { children: ReactNode }) {
  const { signedIn } = useApp()
  return signedIn ? <Navigate to="/" replace /> : children
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        {/* Not loaded on their own: the page would turn white for a moment between them. */}
        <Route element={<AuthPage />}>
          <Route path="/login" element={<SignedOutOnly><Login /></SignedOutOnly>} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Route>
        <Route element={<RequireAuth />}>
          {/* The editor fills the window, so these two have no sidebar and no bar of the frame. */}
          <Route element={<EditorPage />}>
            <Route path="/practice/sql/:problemId" element={<PracticeSqlProblem />} />
            <Route path="/practice/:problemId" element={<PracticeProblem />} />
          </Route>
          <Route element={<Shell />}>
            <Route path="/" element={<Home />} />
            <Route path="/daily" element={<Daily />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/practice/case/:caseId" element={<PracticeCase />} />
            <Route path="/questions" element={<QuestionBank />} />
            <Route path="/mock-exam" element={<MockExam />} />
            <Route path="/mock-interview" element={INTERVIEWS_OPEN ? <MockInterview /> : <Navigate to="/" replace />} />
            <Route path="/material" element={<Material />} />
            <Route path="/attempts" element={<Attempts />} />
            <Route path="/attempts/:id" element={<Attempt />} />
            <Route path="/study/:trackId" element={<StudyTrack />} />
            <Route path="/blue-book" element={<BlueBook />} />
            <Route path="/blue-book/:companyId" element={<BlueBookCompany />} />
            <Route path="/assistant" element={<Assistant />} />
            <Route path="/competitions" element={<Competitions />} />
            <Route path="/forum" element={<Forum />} />
            <Route path="/forum/:postId" element={<ForumThread />} />
            <Route path="/friends" element={<Friends />} />
            <Route path="/friends/:userId" element={<FriendProfile />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
