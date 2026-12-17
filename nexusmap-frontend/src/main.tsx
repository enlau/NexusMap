import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { Providers } from '@/app/providers'
import { router } from '@/app/router'
import { config } from '@/app/config'
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary'
import '@/styles/app.css'

// Validate public configuration at startup without enabling production requests.
void config
const root = document.getElementById('root')
if (!root) throw new Error('The application root is missing.')
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </ErrorBoundary>
  </StrictMode>,
)
