// Laptop: the phone screens (Mutual Funds, Stocks) in a laptop page. The phone app bar is replaced by a row with Back,
// the title and the screen's own buttons; a screen's bottom button sits at the bottom of the page. Lists that are cards
// on a phone are tables on a laptop (each screen checks useIsPhone()).
import { ArrowLeft } from 'lucide-react'
import { usePhoneBar } from './native'

export default function LaptopFrame({ children }) {
  const bar = usePhoneBar()
  const head = bar && (bar.onBack || bar.title || bar.right)
  return (
    <div className="cf-phone cf-laptop mx-auto w-full max-w-[1240px]">
      {head && (
        <div className="mb-2 flex items-center gap-3">
          {bar.onBack && (
            <button type="button" onClick={bar.onBack} className="flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold text-slate-200 hover:bg-white/5" style={{ borderColor: '#2a3456' }}>
              <ArrowLeft size={15} />Back
            </button>
          )}
          <div className="min-w-0 flex-1">
            {bar.title && <div className="truncate text-[18px] font-bold text-slate-100">{bar.title}</div>}
            {bar.subtitle && <div className="truncate text-[12.5px]" style={{ color: '#a3adbf' }}>{bar.subtitle}</div>}
          </div>
          {bar.right}
        </div>
      )}
      {children}
      {bar?.footer && <div className="sticky bottom-0 z-10 mt-3 max-w-[480px] ml-auto py-3" style={{ background: 'linear-gradient(transparent, #0d1322 30%)' }}>{bar.footer}</div>}
    </div>
  )
}
