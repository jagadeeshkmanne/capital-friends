// Stocks: the family's stock portfolios with their data and windows (buy, sell, import, edit). The screens are in
// ./stocks: the same design as Mutual Funds on a laptop and a phone.
import { useState, useMemo } from 'react'
import { useFamily } from '../../context/FamilyContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import StockPortfolioForm from '../../components/forms/StockPortfolioForm'
import BuyStockForm from '../../components/forms/BuyStockForm'
import ImportStocksForm from '../../components/forms/ImportStocksForm'
import ImportDematForm from '../../components/forms/ImportDematForm'
import SellStockForm from '../../components/forms/SellStockForm'
import EditStockTxnForm from '../../components/forms/EditStockTxnForm'
import PageLoading from '../../components/PageLoading'
import * as api from '../../services/api'
import { useStockHighs } from '../../utils/stockHighs'
import { useIsPhone } from '../../components/native'
import LaptopFrame from '../../components/LaptopFrame'
import Stocks from './stocks'

const stockOf = (h) => (h ? { symbol: h.symbol, companyName: h.companyName, exchange: h.exchange } : undefined)

export default function StocksPage() {
  const { selectedMember } = useFamily()
  const {
    stockPortfolios, stockHoldings, stockTransactions,
    activeInvestmentAccounts, activeMembers,
    addStockPortfolio, updateStockPortfolio, deleteStockPortfolio,
    buyStock, importStocks, sellStock, editStockTransaction, deleteStockTransaction,
    refreshStocks,
  } = useData()

  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const { mv } = useMask()
  const isPhone = useIsPhone()
  const [modal, setModal] = useState(null)

  // Filter portfolios by member + enrich ownerName
  const portfolios = useMemo(() => {
    if (!stockPortfolios) return []
    const active = stockPortfolios.filter((p) => p.status !== 'Inactive').map((p) => {
      const member = p.ownerId ? activeMembers.find((m) => m.memberId === p.ownerId) : null
      return { ...p, ownerName: member?.memberName || p.ownerName || '' }
    })
    return selectedMember === 'all' ? active : active.filter((p) => p.ownerId === selectedMember)
  }, [stockPortfolios, selectedMember, activeMembers])

  // each portfolio with its holdings, its transactions and the account it is in
  const portfolioData = useMemo(() => {
    if (!stockHoldings) return []
    return portfolios.map((p) => {
      const account = activeInvestmentAccounts.find((a) => a.accountId === p.investmentAccountId)
      return {
        ...p,
        holdings: stockHoldings.filter((h) => h.portfolioId === p.portfolioId),
        txns: (stockTransactions || []).filter((t) => t.portfolioId === p.portfolioId),
        platform: account?.platformBroker || p.investmentAccountName || '—',
        clientId: account?.accountClientId || '—',
      }
    })
  }, [portfolios, stockHoldings, stockTransactions, activeInvestmentAccounts])
  const highs = useStockHighs(stockHoldings)

  // Loading state — after all hooks
  if (stockPortfolios === null || stockHoldings === null) return <PageLoading title="Loading stocks" cards={5} />

  // Handlers
  async function handleSavePortfolio(data) {
    showBlockUI('Saving...')
    try {
      if (modal?.editPortfolio) await updateStockPortfolio(modal.editPortfolio.portfolioId, data)
      else await addStockPortfolio(data)
      showToast(modal?.editPortfolio ? 'Portfolio updated' : 'Portfolio created')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to save portfolio', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDeletePortfolio() {
    if (modal?.editPortfolio && await confirm('Deactivate this portfolio?', { title: 'Deactivate Portfolio', confirmLabel: 'Deactivate' })) {
      showBlockUI('Deactivating...')
      try {
        await deleteStockPortfolio(modal.editPortfolio.portfolioId)
        showToast('Portfolio deactivated')
        setModal(null)
      } catch (err) {
        showToast(err.message || 'Failed to deactivate portfolio', 'error')
      } finally {
        hideBlockUI()
      }
    }
  }

  async function handleBuy(data) {
    showBlockUI('Recording purchase...')
    try {
      await buyStock(data)
      showToast('Stock purchase recorded')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to record purchase', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleSell(data) {
    showBlockUI('Recording sale...')
    try {
      await sellStock(data)
      showToast('Stock sale recorded')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to record sale', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDeleteTransaction(transactionId) {
    if (!await confirm('Delete this transaction? This will recalculate your holdings.', { title: 'Delete Transaction', confirmLabel: 'Delete' })) return
    showBlockUI('Deleting...')
    try {
      await deleteStockTransaction(transactionId)
      showToast('Transaction deleted')
    } catch (err) {
      showToast(err.message || 'Failed to delete transaction', 'error')
    } finally {
      hideBlockUI()
    }
  }

  // Testing clean-up: every stock portfolio, transaction and holding of this family (cannot be undone)
  async function handleDeleteAll() {
    const n = (stockPortfolios || []).length
    if (!await confirm(`This permanently deletes ALL stock data of your family: ${n} portfolio${n === 1 ? '' : 's'}, every stock holding and transaction, and links from goals to stock portfolios. Mutual funds and everything else stay. This cannot be undone.`, { title: 'Delete all stocks?', confirmLabel: 'Delete everything' })) return
    if (!await confirm('Really delete all stocks? There is no undo.', { title: 'Last check', confirmLabel: 'Yes, delete all stocks' })) return
    showBlockUI('Deleting all stocks...')
    try {
      await api.deleteAllStocks()
      await refreshStocks()
      showToast('All stocks deleted')
    } catch (err) {
      showToast(err.message || 'Failed to delete stocks', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleEditTransaction(data) {
    showBlockUI('Updating...')
    try {
      await editStockTransaction(data)
      showToast('Transaction updated')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to update transaction', 'error')
    } finally {
      hideBlockUI()
    }
  }

  const modals = (<>
      {/* Modals */}
      <Modal open={modal === 'addPortfolio' || !!modal?.editPortfolio} onClose={() => setModal(null)} title={modal?.editPortfolio ? 'Edit Portfolio' : 'New Stock Portfolio'}>
        <StockPortfolioForm
          initial={modal?.editPortfolio || undefined}
          onSave={handleSavePortfolio}
          onDelete={modal?.editPortfolio ? handleDeletePortfolio : undefined}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal?.buy} onClose={() => setModal(null)} title="Buy Stock" wide>
        <BuyStockForm
          portfolioId={typeof modal?.buy === 'string' ? modal.buy : undefined}
          initialData={stockOf(modal?.stock)}
          onSave={handleBuy}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal && typeof modal === 'object' && 'importFile' in modal} onClose={() => setModal(null)} title="Import Stocks from Excel / CSV" wide>
        {modal && typeof modal === 'object' && 'importFile' in modal && (
          <ImportStocksForm
            portfolioId={modal.importFile || undefined}
            onImport={(data) => importStocks(data)}
            onCancel={() => setModal(null)}
          />
        )}
      </Modal>

      <Modal open={!!modal?.importDemat} onClose={() => setModal(null)} title="Import shares from a CDSL / NSDL statement" wide>
        {modal?.importDemat && <ImportDematForm onCancel={() => setModal(null)} />}
      </Modal>

      <Modal open={!!modal?.sell} onClose={() => setModal(null)} title="Sell Stock" wide>
        <SellStockForm
          portfolioId={typeof modal?.sell === 'string' ? modal.sell : undefined}
          initialData={stockOf(modal?.stock)}
          onSave={handleSell}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal?.editTxn} onClose={() => setModal(null)} title="Edit Transaction">
        {modal?.editTxn && (
          <EditStockTxnForm
            txn={modal.editTxn}
            onSave={handleEditTransaction}
            onCancel={() => setModal(null)}
          />
        )}
      </Modal>

  </>)
  const Frame = isPhone ? 'div' : LaptopFrame   // the frame gives a laptop the title and Back row the phone has in its app bar
  return (<>
    <Frame><Stocks portfolioData={portfolioData} highs={highs} mv={mv} setModal={setModal} onDeleteTxn={handleDeleteTransaction}
      onDeleteAll={(stockPortfolios || []).length ? handleDeleteAll : undefined} /></Frame>
    {modals}
  </>)
}
