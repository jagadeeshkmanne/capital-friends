// Family & accounts › Bank Accounts: one card per account. Account number and IFSC to copy, the branch and whose it is.
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import BankAccountForm from '../../components/forms/BankAccountForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, TabBar } from './AccountCard'
import { bankBadge, useEditor } from './accountKit'

export default function BankAccountsPage({ list, member }) {
  const { addBankAccount, updateBankAccount, deleteBankAccount } = useData()
  const { mv } = useMask()
  const ed = useEditor({ add: addBankAccount, update: updateBankAccount, remove: deleteBankAccount, id: 'accountId', noun: 'bank account', short: 'Account' })
  const banks = new Set((list || []).map((a) => a.bankName)).size

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-bank">
      {!list ? <PageLoading title="Loading bank accounts" /> : list.length === 0 ? (
        <AccountsEmpty kind="bank" title={member ? `No bank accounts for ${mv(member.memberName, 'name')}` : 'No bank accounts yet'}
          text="Add the family's accounts, so everyone knows which bank to call." addLabel="Add bank account" onAdd={ed.add} />
      ) : (<>
        <TabBar addLabel="Add account" onAdd={ed.add}><Count n={list.length} one="account" many="accounts" /> · <Count n={banks} one="bank" many="banks" /></TabBar>
        <div className="ac-grid">
          {list.map((a) => (
            <AccountCard key={a.accountId} badge={bankBadge(a.bankName)} title={mv(a.accountName || a.bankName, 'name')} sub={a.bankName} onEdit={() => ed.edit(a)}
              chip={a.accountType ? { text: String(a.accountType).replace(/ Account$/, ''), color: '#38bdf8' } : null}
              fields={[
                { label: 'Account no.', value: mv(a.accountNumber, 'account'), copy: a.accountNumber },
                { label: 'IFSC', value: a.ifscCode && String(a.ifscCode).toUpperCase(), copy: a.ifscCode && String(a.ifscCode).toUpperCase() },
                { label: 'Branch', value: a.branchName },
                !member && { label: 'Holder', value: mv(a.memberName, 'name') },
              ]} />
          ))}
        </div>
      </>)}
    </section>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Bank Account' : 'Add Bank Account'}>
      <BankAccountForm key={ed.editing?.accountId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? ed.deactivate : undefined} onCancel={ed.close} />
    </Modal>
  </>)
}
