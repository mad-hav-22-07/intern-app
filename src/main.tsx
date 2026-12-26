import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppProvider } from '@/context/AppContext'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import { watchKeyboard } from '@/lib/keyboard'
import { watchTheme } from '@/lib/theme'
import App from './App'
import './index.css'

// `useBlocker`, which asks before a paper is left, only works in this kind of router. Pages are in `App.tsx`.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <ErrorBoundary>
        <AppProvider>
          <App />
        </AppProvider>
      </ErrorBoundary>
    ),
  },
])

watchTheme()
watchKeyboard()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* With transitions the URL updates late, and search boxes kept in it drop letters typed quickly. */}
    <RouterProvider router={router} useTransitions={false} />
  </StrictMode>,
)
