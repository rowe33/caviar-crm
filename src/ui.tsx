import { useEffect, useMemo, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import clsx from 'clsx'
import { X, Search, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Inbox, Plus, Trash2 } from 'lucide-react'
import { subscribe, isoDate, isNum, isInt, num, D, sum, fmt, pname } from './lib'
import type { Toast, Period, Item } from './lib'
import { useData } from './data'

// ---------- базовые элементы ----------
const variants = {
  default: 'border border-line bg-card hover:bg-hover',
  primary: 'bg-accent text-white hover:brightness-110',
  danger: 'border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20',
  ghost: 'hover:bg-hover'
}
export function Btn({ variant = 'default', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type="button" {...p} className={clsx('inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition disabled:opacity-50 sm:h-10', variants[variant], className)} />
}
const ic = 'w-full h-11 sm:h-10 rounded-lg bg-bg border border-line px-3 text-base sm:text-sm text-ink outline-none focus:border-accent placeholder:text-muted'
export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) { return <input {...p} className={clsx(ic, className)} /> }
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...p} className={clsx(ic, className)}>{children}</select> }
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...p} className={clsx(ic, 'h-auto min-h-[88px] py-2', className)} /> }
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <label className={clsx('block', className)}><span className="mb-1 block text-xs text-muted">{label}</span>{children}</label>
}
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('rounded-xl border border-line bg-card', className)}>{children}</div>
}
export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <Card className="p-3 sm:p-4"><div className="text-xs text-muted">{label}</div><div className="mt-1 truncate text-lg font-semibold sm:text-xl">{value}</div>{sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}</Card>
}
export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-muted"><Inbox size={28} /><p className="text-sm">{text}</p>{action}</div>
}
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">{title}</h1><div className="flex flex-wrap items-center gap-2">{children}</div></div>
}
export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'blue' | 'red' | 'amber' }) {
  const t = { gray: 'bg-hover text-muted', green: 'bg-emerald-500/15 text-emerald-300', blue: 'bg-sky-500/15 text-sky-300', red: 'bg-red-500/15 text-red-300', amber: 'bg-amber-500/15 text-amber-300' }
  return <span className={clsx('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs', t[tone])}>{children}</span>
}

// ---------- модальные окна ----------
export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-line bg-card sm:max-w-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3"><h2 className="font-semibold">{title}</h2><button aria-label="Закрыть" onClick={onClose} className="rounded-md p-2 hover:bg-hover"><X size={18} /></button></div>
        <div className="space-y-3 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  )
}
export function Confirm({ open, text, onYes, onNo, yes = 'Удалить' }: { open: boolean; text: string; onYes: () => void; onNo: () => void; yes?: string }) {
  return <Modal open={open} onClose={onNo} title="Подтвердите действие" footer={<><Btn onClick={onNo}>Отмена</Btn><Btn variant="danger" onClick={onYes}>{yes}</Btn></>}><p className="text-sm text-muted">{text}</p></Modal>
}
export function Toasts() {
  const [list, setList] = useState<Toast[]>([])
  useEffect(() => subscribe(t => { setList(l => [...l, t]); setTimeout(() => setList(l => l.filter(x => x.id !== t.id)), 5000) }), [])
  return <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
    {list.map(t => <div key={t.id} className={clsx('pointer-events-auto max-w-md rounded-lg border px-4 py-2.5 text-sm shadow-lg', t.type === 'ok' ? 'border-emerald-500/30 bg-card text-emerald-300' : 'border-red-500/40 bg-card text-red-300')}>{t.msg}</div>)}
  </div>
}

// ---------- таблица: поиск, сортировка, пагинация ----------
export type Col<T> = { key: string; head: string; cell: (r: T) => ReactNode; sort?: (r: T) => string | number; right?: boolean }
export function DataTable<T extends { id: string }>({ rows, cols, searchText, toolbar, empty = 'Пока нет записей', emptyAction, pageSize = 10, initialSort }: {
  rows: T[]; cols: Col<T>[]; searchText?: (r: T) => string; toolbar?: ReactNode; empty?: string; emptyAction?: ReactNode; pageSize?: number; initialSort?: { key: string; desc?: boolean }
}) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: string; desc?: boolean } | null>(initialSort ?? null)
  const [page, setPage] = useState(0)
  const view = useMemo(() => {
    let r = rows
    if (q && searchText) { const s = q.toLowerCase(); r = r.filter(x => searchText(x).toLowerCase().includes(s)) }
    const c = sort && cols.find(c => c.key === sort.key)
    if (sort && c?.sort) {
      const f = c.sort
      r = [...r].sort((a, b) => { const x = f(a), y = f(b); const v = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ru'); return sort.desc ? -v : v })
    }
    return r
  }, [rows, q, sort, cols, searchText])
  const pages = Math.max(1, Math.ceil(view.length / pageSize))
  const p = Math.min(page, pages - 1)
  const slice = view.slice(p * pageSize, (p + 1) * pageSize)
  const toggle = (k: string) => setSort(s => (s?.key === k ? { key: k, desc: !s.desc } : { key: k }))
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        {searchText && <div className="relative min-w-[160px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><Input className="pl-9" placeholder="Поиск" value={q} onChange={e => { setQ(e.target.value); setPage(0) }} /></div>}
        {toolbar}
      </div>
      {rows.length === 0 ? <Empty text={empty} action={emptyAction} /> : view.length === 0 ? <Empty text="Ничего не найдено" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-muted">
              {cols.map(c => <th key={c.key} className={clsx('whitespace-nowrap px-3 py-2 font-medium', c.right && 'text-right')}>
                {c.sort ? <button onClick={() => toggle(c.key)} className="inline-flex items-center gap-1 hover:text-ink">{c.head}{sort?.key === c.key && (sort.desc ? <ChevronDown size={12} /> : <ChevronUp size={12} />)}</button> : c.head}
              </th>)}
            </tr></thead>
            <tbody>{slice.map(r => <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-hover/50">
              {cols.map(c => <td key={c.key} className={clsx('px-3 py-2.5 align-middle', c.right && 'whitespace-nowrap text-right')}>{c.cell(r)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {view.length > pageSize && <div className="flex items-center justify-between border-t border-line p-2 text-xs text-muted">
        <span className="pl-2">{p * pageSize + 1}–{Math.min((p + 1) * pageSize, view.length)} из {view.length}</span>
        <div className="flex items-center gap-1">
          <button aria-label="Назад" disabled={p === 0} onClick={() => setPage(p - 1)} className="rounded-md p-2 hover:bg-hover disabled:opacity-30"><ChevronLeft size={16} /></button>
          <span>{p + 1} / {pages}</span>
          <button aria-label="Вперёд" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} className="rounded-md p-2 hover:bg-hover disabled:opacity-30"><ChevronRight size={16} /></button>
        </div>
      </div>}
    </Card>
  )
}

// ---------- период ----------
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const ago = (n: number) => isoDate(new Date(Date.now() - n * 864e5))
  const presets: [string, () => Period][] = [
    ['Всё', () => ({ from: '', to: '' })],
    ['7 дней', () => ({ from: ago(6), to: '' })],
    ['30 дней', () => ({ from: ago(29), to: '' })],
    ['Месяц', () => { const d = new Date(); return { from: isoDate(new Date(d.getFullYear(), d.getMonth(), 1)), to: '' } }],
    ['Год', () => ({ from: `${new Date().getFullYear()}-01-01`, to: '' })]
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      {presets.map(([l, f]) => { const v = f(); const on = v.from === value.from && v.to === value.to; return <button key={l} onClick={() => onChange(v)} className={clsx('h-9 rounded-lg border px-3 text-xs', on ? 'border-accent text-accent' : 'border-line text-muted hover:bg-hover')}>{l}</button> })}
      <Input type="date" className="!h-9 !w-36 !text-sm" value={value.from} onChange={e => onChange({ ...value, from: e.target.value })} aria-label="С даты" />
      <span className="text-muted">—</span>
      <Input type="date" className="!h-9 !w-36 !text-sm" value={value.to} onChange={e => onChange({ ...value, to: e.target.value })} aria-label="По дату" />
    </div>
  )
}

// ---------- редактор позиций (товар, банки, цена) ----------
export function ItemsEditor({ items, onChange, cur = '₴', showStock, priceFor }: { items: Item[]; onChange: (i: Item[]) => void; cur?: string; showStock?: boolean; priceFor?: (pid: string) => string }) {
  const { products, stock } = useData()
  const st = useMemo(() => new Map(stock.map(s => [s.product_id, s.qty])), [stock])
  const set = (i: number, patch: Partial<Item>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const total = sum(items.map(i => (isNum(i.price) && isInt(i.qty) ? D(num(i.price)).times(i.qty.trim()) : 0)))
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex gap-2">
            <Select value={it.product_id} onChange={e => { const pid = e.target.value; set(i, { product_id: pid, price: it.price || priceFor?.(pid) || '' }) }}>
              <option value="">— выберите товар —</option>
              {products.map(p => <option key={p.id} value={p.id}>{pname(p)}{showStock ? ` · ост. ${st.get(p.id) ?? 0}` : ''}</option>)}
            </Select>
            <Btn variant="ghost" aria-label="Убрать позицию" className="!px-3" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={16} /></Btn>
          </div>
          {it.hint && !it.product_id && <p className="text-xs text-amber-300">Распознано: «{it.hint}». Выберите товар из списка.</p>}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Банок"><Input inputMode="numeric" value={it.qty} onChange={e => set(i, { qty: e.target.value })} /></Field>
            <Field label={`Цена за банку, ${cur}`}><Input inputMode="decimal" value={it.price} onChange={e => set(i, { price: e.target.value })} /></Field>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <Btn onClick={() => onChange([...items, { product_id: '', qty: '1', price: '' }])}><Plus size={16} />Позиция</Btn>
        <span className="text-sm text-muted">Итого: <b className="text-ink">{fmt(total, cur)}</b></span>
      </div>
    </div>
  )
}
