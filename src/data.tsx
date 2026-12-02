import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase, fetchAll, must, notify, D, sum, groupBy, run, Decimal } from './lib'
import type { Product, Client, ClientPrice, Purchase, Batch, Sale, SaleItem, ItemTotal, Offer, OfferItem, Expense, StockRow } from './lib'

export type Status = 'loading' | 'synced' | 'offline' | 'error'
type Data = {
  products: Product[]; clients: Client[]; clientPrices: ClientPrice[]; purchases: Purchase[]; batches: Batch[]
  sales: Sale[]; items: SaleItem[]; itemTotals: ItemTotal[]; offers: Offer[]; offerItems: OfferItem[]
  expenses: Expense[]; stock: StockRow[]
}
type Ctx = Data & {
  settings: Record<string, string>; status: Status; ready: boolean
  reload: () => Promise<void>
  saleSum: Map<string, { revenue: Decimal; cogs: Decimal }>
  saveSetting: (k: string, v: string) => Promise<boolean>
}
const empty: Data = { products: [], clients: [], clientPrices: [], purchases: [], batches: [], sales: [], items: [], itemTotals: [], offers: [], offerItems: [], expenses: [], stock: [] }
const C = createContext<Ctx>(null as unknown as Ctx)
export const useData = () => useContext(C)

export function DataProvider({ children }: { children: ReactNode }) {
  const [d, setD] = useState<Data>(empty)
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<Status>('loading')
  const [ready, setReady] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [products, clients, clientPrices, purchases, batches, sales, items, itemTotals, offers, offerItems, expenses, stock, st] = await Promise.all([
        fetchAll<Product>('products'), fetchAll<Client>('clients'), fetchAll<ClientPrice>('client_prices'),
        fetchAll<Purchase>('purchases'), fetchAll<Batch>('batches'), fetchAll<Sale>('sales'),
        fetchAll<SaleItem>('sale_items'), fetchAll<ItemTotal>('sale_item_totals'), fetchAll<Offer>('offers'),
        fetchAll<OfferItem>('offer_items'), fetchAll<Expense>('expenses'), fetchAll<StockRow>('stock', 'product_id'),
        supabase.from('settings').select('*').then(r => must(r) as { key: string; value: string }[])
      ])
      setD({ products, clients, clientPrices, purchases, batches, sales, items, itemTotals, offers, offerItems, expenses, stock })
      setSettings(Object.fromEntries(st.map(r => [r.key, r.value])))
      setStatus('synced'); setReady(true)
    } catch (e) {
      if (!navigator.onLine) setStatus('offline')
      else { setStatus('error'); notify('Не удалось загрузить данные: ' + (e instanceof Error ? e.message : String(e)), 'err') }
      setReady(true)
    }
  }, [])

  useEffect(() => {
    reload()
    let t: number | undefined
    const ch = supabase.channel('crm').on('postgres_changes', { event: '*', schema: 'public' }, () => {
      window.clearTimeout(t); t = window.setTimeout(reload, 400)
    }).subscribe()
    const on = () => { setStatus('loading'); reload() }
    const off = () => setStatus('offline')
    window.addEventListener('online', on); window.addEventListener('offline', off)
    const vis = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearTimeout(t); supabase.removeChannel(ch)
      window.removeEventListener('online', on); window.removeEventListener('offline', off)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [reload])

  const saleSum = useMemo(() => {
    const m = new Map<string, { revenue: Decimal; cogs: Decimal }>()
    for (const [k, v] of groupBy(d.itemTotals, i => i.sale_id)) m.set(k, { revenue: sum(v.map(i => i.revenue)), cogs: sum(v.map(i => i.cogs)) })
    return m
  }, [d.itemTotals])

  const saveSetting = useCallback(async (k: string, v: string) => {
    const ok = await run(async () => must(await supabase.from('settings').upsert({ key: k, value: v })), 'Сохранено')
    if (ok) setSettings(s => ({ ...s, [k]: v }))
    return ok
  }, [])

  return <C.Provider value={{ ...d, settings, status, ready, reload, saleSum, saveSetting }}>{children}</C.Provider>
}

export { D }
