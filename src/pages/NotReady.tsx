import { EmptyState, PageHeader } from '@/components/ui/Page'

export default function NotReady({ title, sub }: { title: string; sub: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState title="This page isn’t built yet" sub={sub} />
    </>
  )
}
