import { PageState } from '@/shared/ui/PageState'
export function NotFoundPage() {
  return (
    <PageState
      error
      title="This page is off the map."
      message="The address does not match a page in this workspace."
    />
  )
}
