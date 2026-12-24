import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { LaptopOnly } from '@/components/layout/LaptopOnly'
import { Loading } from '@/components/layout/Loading'
import Shell from '@/components/layout/Shell'
import { useApp } from '@/context/AppContext'
import Dashboard from '@/pages/Dashboard'

const Login = lazy(() => import('@/pages/Login'))
const ResetPassword = lazy(() => import('@/pages/ResetPassword'))
const Daily = lazy(() => import('@/pages/Daily'))
const Profile = lazy(() => import('@/pages/Profile'))
const Friends = lazy(() => import('@/pages/Friends'))
const Competitions = lazy(() => import('@/pages/Competitions'))
const MockInterview = lazy(() => import('@/pages/MockInterview'))
const MockExam = lazy(() => import('@/pages/MockExam'))
const BlueBook = lazy(() => import('@/pages/BlueBook'))
const BlueBookCompany = lazy(() => import('@/pages/BlueBookCompany'))
const StudyTrack = lazy(() => import('@/pages/StudyTrack'))
const Practice = lazy(() => import('@/pages/Practice'))
const PracticeProblem = lazy(() => import('@/pages/PracticeProblem'))
const PracticeSqlProblem = lazy(() => import('@/pages/PracticeSqlProblem'))
const QuestionBank = lazy(() => import('@/pages/QuestionBank'))
const Forum = lazy(() => import('@/pages/Forum'))
const ForumThread = lazy(() => import('@/pages/ForumThread'))
const Admin = lazy(() => import('@/pages/Admin'))
const NotFound = lazy(() => import('@/pages/NotFound'))

function RequireAuth() {
  const { signedIn, authLoading } = useApp()
  const { pathname } = useLocation()
  if (authLoading) return <Loading what="Loading your progress" />
  if (!signedIn) return <Navigate to="/login" replace state={{ from: pathname }} />
  return <Outlet />
}

function SignedOutOnly({ children }: { children: ReactNode }) {
  const { signedIn, authLoading } = useApp()
  if (authLoading) return <Loading />
  return signedIn ? <Navigate to="/" replace /> : children
}

export default function App() {
  return (
    <LaptopOnly>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<SignedOutOnly><Login /></SignedOutOnly>} />
          {/* The emailed link signs the student in, so this can't sit behind SignedOutOnly. */}
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route element={<RequireAuth />}>
            {/* The editor fills the window, so these two have no sidebar. */}
            <Route path="/practice/sql/:problemId" element={<PracticeSqlProblem />} />
            <Route path="/practice/:problemId" element={<PracticeProblem />} />
            <Route element={<Shell />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/daily" element={<Daily />} />
              <Route path="/practice" element={<Practice />} />
              <Route path="/questions" element={<QuestionBank />} />
              <Route path="/mock-exam" element={<MockExam />} />
              <Route path="/mock-interview" element={<MockInterview />} />
              <Route path="/study/:trackId" element={<StudyTrack />} />
              <Route path="/blue-book" element={<BlueBook />} />
              <Route path="/blue-book/:companyId" element={<BlueBookCompany />} />
              <Route path="/competitions" element={<Competitions />} />
              <Route path="/forum" element={<Forum />} />
              <Route path="/forum/:postId" element={<ForumThread />} />
              <Route path="/friends" element={<Friends />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </LaptopOnly>
  )
}
