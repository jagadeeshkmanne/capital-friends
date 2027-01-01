// The picture of a kind of spending, and the picker: one tap on a picture with its name.
import { Banknote, Clapperboard, CreditCard, Fuel, Gift, HandCoins, Handshake, HeartPulse, House, Landmark, PiggyBank, Plane, Receipt, RotateCcw, School, ShieldCheck, ShoppingBag, ShoppingCart, Shuffle, Tag, TrendingUp, Utensils, Wallet, Zap } from 'lucide-react'
import { catOf } from '../../../utils/spending'

const ICON = { groceries: ShoppingCart, eating: Utensils, home: House, bills: Zap, fuel: Fuel, shopping: ShoppingBag, kids: School, health: HeartPulse, trips: Plane, fun: Clapperboard, family: Gift, emi: Landmark, insurance: ShieldCheck, tax: Receipt, cash: Banknote, cardbill: CreditCard, other: Tag, salary: Wallet, interest: PiggyBank, refund: RotateCcw, income: HandCoins, invest: TrendingUp, self: Shuffle, card: CreditCard, lent: Handshake }
export function CatIcon({ k, big, small }) { const I = ICON[k] || Tag; return <i className={`sp-ic${big ? ' big' : small ? ' mini' : ''}`} style={{ '--c': catOf(k).color }}><I size={big ? 17 : small ? 12 : 15} /></i> }

const OUT = [['What it was for', ['groceries', 'eating', 'home', 'bills', 'fuel', 'shopping', 'kids', 'health', 'trips', 'fun', 'family', 'emi', 'insurance', 'tax', 'cash']], ['Not spending', ['invest', 'self', 'card', 'lent']]], IN = [['Where it came from', ['salary', 'interest', 'refund', 'income']], ['Not income', ['invest', 'self', 'lent']]]
const SAID = { invest: 'Investing', self: 'Own account', card: 'Card bill', lent: 'Lent, borrowed', fun: 'Fun', tax: 'Tax, charges', cash: 'Cash', bills: 'Bills', emi: 'Loan EMI', income: 'Other income', interest: 'Interest', refund: 'Refund' }
/** into: money came in */
export default function CatPicker({ value, onPick, into }) {
  return <div className="cp">{(into ? IN : OUT).map(([t, l]) => <div key={t} role="radiogroup" aria-label={t}><h4>{t}</h4><div className="cp-g">{l.map((k) => <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onPick(k)}><CatIcon k={k} /><span>{SAID[k] || catOf(k).name}</span></button>)}</div></div>)}</div>
}
