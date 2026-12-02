import Decimal from 'decimal.js'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const configured = !!url && !!key
export const supabase = createClient(url || 'http://localhost', key || 'missing')
export const OWNER_EMAIL = (import.meta.env.VITE_OWNER_EMAIL as string | undefined) || 'owner@caviar-crm.app'

// ---------- типы ----------
export type Product = { id: string; name: string; category: 'red' | 'black'; species: string; jar_weight_g: number; comment: string | null }
export type Client = { id: string; name: string; contact: string | null; comment: string | null; is_regular: boolean }
export type ClientPrice = { id: string; client_id: string; product_id: string; price: number }
export type Purchase = { id: string; product_id: string; purchase_date: string; qty: number; price_eur: number; rate: number; unit_cost_uah: number; comment: string | null }
export type Batch = { id: string; purchase_id: string; product_id: string; qty_initial: number; qty_left: number; unit_cost_uah: number }
export type Sale = { id: string; client_id: string; sale_date: string; comment: string | null; extra_expenses: number }
export type SaleItem = { id: string; sale_id: string; product_id: string; qty: number; price: number }
export type ItemTotal = { id: string; sale_id: string; sale_date: string; client_id: string; product_id: string; qty: number; revenue: number; cogs: number }
export type Offer = { id: string; client_id: string; status: 'draft' | 'sent' | 'accepted' | 'rejected'; comment: string | null; sale_id: string | null; created_at: string }
export type OfferItem = { id: string; offer_id: string; product_id: string; qty: number; price: number }
export type Expense = { id: string; expense_date: string; amount: number; description: string }
export type StockRow = { product_id: string; qty: number; value: number }
export type Item = { product_id: string; qty: string; price: string; hint?: string }
export type Period = { from: string; to: string }

export const BACKUP_TABLES = ['products', 'clients', 'client_prices', 'purchases', 'batches', 'sales', 'sale_items', 'sale_allocations', 'offers', 'offer_items', 'expenses'] as const

// ---------- деньги (decimal.js, без float-ошибок) ----------
export { Decimal }
export const D = (v: Decimal.Value | null | undefined) => new Decimal(v ?? 0)
export const sum = (xs: Decimal.Value[]) => xs.reduce<Decimal>((a, x) => a.plus(x), new Decimal(0))
export function fmt(v: Decimal.Value, cur = '₴') {
  const [i, f] = D(v).toFixed(2).split('.')
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + ',' + f + '\u00a0' + cur
}
export const num = (v: string) => v.trim().replace(',', '.')
export const isNum = (v: string) => /^\d+(\.\d+)?$/.test(num(v))
export const isInt = (v: string) => /^\d+$/.test(v.trim())

// ---------- даты ----------
export const isoDate = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
export const today = () => isoDate(new Date())
export const inPeriod = (d: string, p: Period) => (!p.from || d >= p.from) && (!p.to || d <= p.to)
export const dmy = (d: string) => d.slice(0, 10).split('-').reverse().join('.')

// ---------- разное ----------
export const pname = (p?: Product) => (p ? `${p.name}, ${p.jar_weight_g} г` : '—')
export const catName = (c: string) => (c === 'red' ? 'Красная' : 'Чёрная')
export function groupBy<T>(xs: T[], f: (x: T) => string) {
  const m = new Map<string, T[]>()
  for (const x of xs) { const k = f(x); const a = m.get(k); if (a) a.push(x); else m.set(k, [x]) }
  return m
}
export function itemsPayload(items: Item[]): { data?: { product_id: string; qty: number; price: string }[]; error?: string } {
  if (!items.length) return { error: 'Добавьте хотя бы одну позицию' }
  const out: { product_id: string; qty: number; price: string }[] = []
  for (const it of items) {
    if (!it.product_id) return { error: 'Выберите товар в каждой позиции' }
    if (!isInt(it.qty) || Number(it.qty) <= 0) return { error: 'Количество банок — целое число больше нуля' }
    if (!isNum(it.price)) return { error: 'Укажите цену в каждой позиции' }
    out.push({ product_id: it.product_id, qty: Number(it.qty), price: D(num(it.price)).toFixed(2) })
  }
  return { data: out }
}

// ---------- уведомления ----------
export type Toast = { id: number; msg: string; type: 'ok' | 'err' }
const subs = new Set<(t: Toast) => void>()
let nid = 0
export const subscribe = (f: (t: Toast) => void) => { subs.add(f); return () => { subs.delete(f) } }
export const notify = (msg: string, type: 'ok' | 'err' = 'ok') => { const t = { id: ++nid, msg, type }; subs.forEach(f => f(t)) }

// ---------- Supabase-помощники ----------
export function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown>) {
  return must(await supabase.rpc(fn, args)) as T
}
/** Выполняет действие, показывает ошибку/успех. Возвращает true при успехе. */
export async function run(fn: () => PromiseLike<unknown>, ok?: string) {
  try { await fn(); if (ok) notify(ok); return true } catch (e) {
    let m = e instanceof Error ? e.message : String(e)
    if (!navigator.onLine) m = 'Нет соединения с интернетом'
    else if (/foreign key/i.test(m)) m = 'Запись используется в других данных — удалить нельзя'
    notify(m, 'err'); return false
  }
}
export async function fetchAll<T>(table: string, order = 'id'): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const data = must(await supabase.from(table).select('*').order(order).range(from, from + 999)) as unknown[] | null
    out.push(...((data ?? []) as T[]))
    if (!data || data.length < 1000) break
  }
  return out
}
