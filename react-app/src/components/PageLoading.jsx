import { BrandSpinner } from './BrandedLoading'

// Loading inside a page (a page opening, a section waiting for its data): the app's own loader, smaller.
export default function PageLoading({ title = 'Loading' }) {
  return (
    <div className="flex flex-col items-center justify-center py-28 gap-3 text-[var(--text-dim)]" role="status" aria-live="polite">
      <BrandSpinner size={72} />
      <span className="text-sm font-semibold text-[var(--text-primary)]">{title}…</span>
    </div>
  )
}
