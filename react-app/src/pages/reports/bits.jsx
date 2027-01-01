import { CandlestickChart, CreditCard, PieChart, ShieldCheck } from 'lucide-react'
import { KIND_ICON } from '../../components/kindIcons'

const ICON = { ...KIND_ICON, mf: PieChart, stocks: CandlestickChart, cover: ShieldCheck }
/** the small coloured icon of a type of investment, or of a loan */
export const KindIcon = ({ k, c }) => { const I = String(k).startsWith('loan') ? CreditCard : ICON[k] || PieChart; return <i className="rp-ic" style={{ '--c': c }}><I size={14} /></i> }
