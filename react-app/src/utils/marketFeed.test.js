import { describe, it, expect } from 'vitest'
import { parseMarketFeed, freshRows, tickerItems, priceText, nseOpen, feedNote, MARKET_FEED_URL } from './marketFeed'

const T = Date.parse('2026-12-28T05:00:00Z')   // Monday 10:30 am India time
const HEAD = ['key', 'name', 'type', 'price', 'changePct', 'asOf']
const reply = (rows, head = HEAD) => '/*O_o*/\ngoogle.visualization.Query.setResponse(' + JSON.stringify({
  version: '0.6', status: 'ok',
  table: { cols: head.map((label, i) => ({ id: 'ABCDEF'[i], label, type: i < 3 ? 'string' : 'number' })), rows: rows.map((r) => ({ c: r.map((v) => (v == null ? null : { v })) })) },
}) + ');'

describe('market strip: reading the sheet', () => {
  it('reads the Market_Ticker tab from the public master sheet, and never more than 60 rows of six columns', () => {
    const u = new URL(MARKET_FEED_URL)
    expect(u.origin + u.pathname).toMatch(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+\/gviz\/tq$/)
    expect(Object.fromEntries(u.searchParams)).toEqual({ tqx: 'out:json', sheet: 'Market_Ticker', headers: '1', tq: 'select A,B,C,D,E,F limit 60' })
  })
  it('turns the reply into rows, in the sheet\'s order', () => {
    const rows = parseMarketFeed(reply([['NIFTY50', 'Nifty 50', 'index', 24812.35, 0.42, T], ['GOLD', 'Gold 24K', 'metal', 15232, null, T]]))
    expect(rows).toEqual([
      { key: 'NIFTY50', name: 'Nifty 50', type: 'index', price: 24812.35, changePct: 0.42, asOf: T },
      { key: 'GOLD', name: 'Gold 24K', type: 'metal', price: 15232, changePct: null, asOf: T },
    ])
  })
  it('leaves out a row with no price yet (an index Google never gave)', () => {
    const rows = parseMarketFeed(reply([['NIFTY50', 'Nifty 50', 'index', 24812.35, 0.42, T], ['MIDCAP', 'Midcap 150', 'index', null, null, null], ['X', 'Bad', 'index', 'n/a', 1, T]]))
    expect(rows.map((r) => r.key)).toEqual(['NIFTY50'])
  })
  it('takes the columns by their headings, whatever their order', () => {
    const rows = parseMarketFeed(reply([[T, 0.42, 24812.35, 'index', 'Nifty 50', 'NIFTY50']], [...HEAD].reverse()))
    expect(rows[0]).toMatchObject({ key: 'NIFTY50', price: 24812.35, changePct: 0.42, asOf: T })
  })
  it('gives nothing when the sheet answers with another tab (the named one is missing)', () => {
    expect(parseMarketFeed(reply([[41, 96, 30, T]], ['Families', 'Users', 'Active last 30 days', 'Updated']))).toEqual([])
  })
  it('gives nothing for an error page, an empty reply or broken text', () => {
    expect(parseMarketFeed('<html>Sorry, unable to open the file at this time.</html>')).toEqual([])
    expect(parseMarketFeed('')).toEqual([])
    expect(parseMarketFeed(undefined)).toEqual([])
    expect(parseMarketFeed('google.visualization.Query.setResponse({"status":"error","errors":[{"reason":"access_denied"}]});')).toEqual([])
  })
})

describe('market strip: which rows are fit to show', () => {
  const row = (key, asOf) => ({ key, name: key, type: 'index', price: 100, changePct: 0, asOf })
  it('shows rows read today', () => {
    expect(freshRows([row('A', T - 5 * 60000), row('B', T - 20 * 60000)], T).map((r) => r.key)).toEqual(['A', 'B'])
  })
  it('hides everything once nothing new has come for a day (the feed has stopped)', () => {
    expect(freshRows([row('A', T - 25 * 3600000), row('B', T - 30 * 3600000)], T)).toEqual([])
  })
  it('drops one row that stopped a day before the rest', () => {
    expect(freshRows([row('A', T - 60000), row('OLD', T - 26 * 3600000)], T).map((r) => r.key)).toEqual(['A'])
  })
  it('copes with nothing saved, or something that is not a list', () => {
    expect(freshRows(undefined, T)).toEqual([]); expect(freshRows(null, T)).toEqual([]); expect(freshRows({}, T)).toEqual([]); expect(freshRows([null, {}], T)).toEqual([])
  })
})

describe('market strip: what it writes', () => {
  it('an index as it is quoted, gold and silver a gram, Bitcoin in lakh', () => {
    expect(priceText({ type: 'index', price: 24812.35 })).toBe('24,812.35')
    expect(priceText({ type: 'index', price: 912.4 })).toBe('912.40')
    expect(priceText({ type: 'index', price: 81340 })).toBe('81,340.00')
    expect(priceText({ type: 'metal', price: 15232 })).toBe('₹15,232/g')
    expect(priceText({ type: 'metal', price: 184.96 })).toBe('₹184.96/g')
    expect(priceText({ type: 'crypto', price: 8413000 })).toBe('₹84.13 L')
  })
  it('up, down, unchanged, and no figure yet', () => {
    const items = tickerItems([
      { key: 'A', name: 'Nifty 50', type: 'index', price: 100, changePct: 0.42 },
      { key: 'B', name: 'Bank Nifty', type: 'index', price: 100, changePct: -0.18 },
      { key: 'C', name: 'Nifty Auto', type: 'index', price: 100, changePct: 0 },
      { key: 'D', name: 'Gold 24K', type: 'metal', price: 15232, changePct: null },
      { key: 'E', name: 'Tiny', type: 'index', price: 100, changePct: -0.004 },
    ])
    expect(items.map((i) => [i.change, i.dir])).toEqual([['0.42%', 'up'], ['0.18%', 'down'], ['0.00%', 'flat'], ['', ''], ['0.00%', 'flat']])
    expect(items[3]).toEqual({ key: 'D', name: 'Gold 24K', price: '₹15,232/g', change: '', dir: '' })
    expect(tickerItems(undefined)).toEqual([])
  })
  it('says the prices are delayed in NSE hours, and at their last close outside them', () => {
    expect(nseOpen(Date.parse('2026-12-28T03:45:00Z'))).toBe(true)     // Monday 9:15 am
    expect(nseOpen(Date.parse('2026-12-28T03:44:00Z'))).toBe(false)    // 9:14 am
    expect(nseOpen(Date.parse('2026-12-28T10:00:00Z'))).toBe(true)     // 3:30 pm
    expect(nseOpen(Date.parse('2026-12-28T10:01:00Z'))).toBe(false)    // 3:31 pm
    expect(nseOpen(Date.parse('2026-12-26T05:00:00Z'))).toBe(false)    // Saturday
    expect(nseOpen(Date.parse('2026-12-27T19:30:00Z'))).toBe(false)    // Monday 1:00 am
    expect(feedNote(T)).toBe('Prices delayed about 15 minutes')
    expect(feedNote(Date.parse('2026-12-26T05:00:00Z'))).toBe('Indexes at their last close')
  })
})
