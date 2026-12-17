import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import type { MapSummary } from '@/features/editor'

export function MapCard({ map }: Readonly<{ map: MapSummary }>) {
  return (
    <Link
      to={`/maps/${encodeURIComponent(map.id)}`}
      className="group block rounded-control border border-line bg-surface p-6 hover:border-content"
    >
      <div className="mb-10 flex items-center justify-between font-mono text-eyebrow text-muted">
        <span>MIND MAP</span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </div>
      <h2 className="text-heading font-normal">{map.title}</h2>
      <p className="mt-3 text-body-sm text-muted">{map.description}</p>
      <p className="mt-8 text-eyebrow text-muted">Open canvas</p>
    </Link>
  )
}
