// Family & accounts › Investment Accounts: one card per account at a platform or broker. Whose it is, the client ID,
// the linked bank, the registered mobile and email; a demat account's DP ID under "More details".
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import InvestmentAccountForm from '../../components/forms/InvestmentAccountForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Email, TabBar } from './AccountCard'
import { platformBadge, useEditLink, useEditor } from './accountKit'

// the account type's chip: [name, colour]
const TYPES = { 'Mutual Fund': ['Mutual fund', '#8b5cf6'], 'Demat + Trading': ['Demat + Trading', '#fbbf24'], Demat: ['Demat', '#fbbf24'],
  Trading: ['Trading', '#fb923c'], 'Direct AMC': ['Direct AMC', '#34d399'], Broker: ['Broker', '#f472b6'] }

export default function InvestmentAccountsPage({ list, member }) {
  const { addInvestmentAccount, updateInvestmentAccount, deleteInvestmentAccount } = useData()
  const { mv } = useMask()
  const ed = useEditor({ add: addInvestmentAccount, update: updateInvestmentAccount, remove: deleteInvestmentAccount, id: 'accountId', noun: 'investment account', short: 'Account' })
  const platforms = new Set((list || []).map((a) => a.platformBroker)).size
  useEditLink(list, 'accountId', ed.edit)   // ?edit=<id>: that account's form (from the Safety plan's documents)

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-investment">
      {!list ? <PageLoading title="Loading investment accounts" /> : list.length === 0 ? (
        <AccountsEmpty kind="investment" title={member ? `No investment accounts for ${mv(member.memberName, 'name')}` : 'No investment accounts yet'}
          text="Zerodha, Groww, Kuvera or your distributor: add where the family invests." addLabel="Add account" onAdd={ed.add} />
      ) : (<>
        <TabBar addLabel="Add account" onAdd={ed.add}><Count n={list.length} one="account" many="accounts" /> · <Count n={platforms} one="platform" many="platforms" /></TabBar>
        <div className="ac-grid">
          {list.map((a) => {
            const [type, colour] = TYPES[a.accountType] || [a.accountType, '#94a3b8']
            const demat = /demat/i.test(a.accountType || '') || !!a.dematDpId
            return (
              <AccountCard key={a.accountId} badge={platformBadge(a.platformBroker)} title={mv(a.accountName || a.platformBroker, 'name')} sub={a.platformBroker}
                chip={type ? { text: type, color: colour } : null} onEdit={() => ed.edit(a)}
                fields={[
                  !member && { label: 'Holder', value: mv(a.memberName, 'name') },
                  { label: 'Client ID', value: mv(a.accountClientId, 'clientId'), copy: a.accountClientId },
                  { label: 'Linked bank', value: mv(a.bankAccountName, 'name') },
                  { label: 'Registered mobile', value: mv(a.registeredPhone, 'mobile'), copy: a.registeredPhone },
                  { label: 'Registered email', value: a.registeredEmail ? <Email text={mv(a.registeredEmail, 'email')} /> : null, copy: a.registeredEmail, wide: true },
                ]}
                more={[demat && { label: 'Demat DP ID', value: mv(a.dematDpId, 'clientId'), copy: a.dematDpId }]} />
            )
          })}
        </div>
      </>)}
    </section>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Investment Account' : 'Add Investment Account'} wide>
      <InvestmentAccountForm key={ed.editing?.accountId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? ed.deactivate : undefined} onCancel={ed.close} />
    </Modal>
  </>)
}
