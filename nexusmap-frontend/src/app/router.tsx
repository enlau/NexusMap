import { createBrowserRouter, Navigate } from 'react-router'
import { MapsPage } from '@/routes/MapsPage'
import { NotFoundPage } from '@/routes/NotFoundPage'
import { PageState } from '@/shared/ui/PageState'
import { App } from './App'

export const router = createBrowserRouter([
  {
    Component: App,
    errorElement: (
      <PageState
        error
        title="This page could not open."
        message="Return to your maps and try again."
      />
    ),
    HydrateFallback: () => (
      <PageState
        title="Opening your workspace…"
        message="Making room for your ideas."
      />
    ),
    children: [
      { index: true, element: <Navigate to="/maps" replace /> },
      { path: 'maps', Component: MapsPage },
      {
        path: 'maps/:mapId',
        lazy: async () => ({
          Component: (await import('@/routes/MapEditorPage')).default,
        }),
      },
      { path: '*', Component: NotFoundPage },
    ],
  },
])
