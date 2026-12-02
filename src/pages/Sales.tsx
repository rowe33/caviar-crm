import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { rpc, run, D, fmt, dmy, today, groupBy, itemsPayload, isNum, num } from '../lib'
import type { Item, Sale } from '../lib'
import { useData } from '../data'
import { Btn, Field, Input, Select, Textarea, Modal, Confirm, DataTable, PageHead, ItemsEditor, type Col } from '../ui'

export default function Sales() {
  const { sales, items, clients, products, clientPrices, saleSum, reload } = useData()
  const [edit, setEdit] = useState<Sale | 'new' | null>(null)
  const [del, setDel] = useState<Sale | null>(null)
  const [client, setClient] = useState('')
  const [date, setDate] = useState(today())
  const [comment, setComment] = useState('')
  const [extra, setExtra] = useState('')
  const [its, setIts] = useState<Item[]>([])

  const cm = useMemo(() => new Map(clients.map(c => [c.id, c.name])), [clients])
  const pm = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const byS = useMemo(() => groupBy(items, i => i.sale_id), [items])
  const rows = useMemo(() => sales.map(s => {
    const t = saleSum.get(s.id), revenue = D(t?.revenue), cogs = D(t?.cogs)
    return { ...s, id: s.id, client: cm.get(s.client_id) ?? '—', revenue, cogs, net: revenue.minus(cogs).minus(s.extra_expenses),
      summary: (byS.get(s.id) ?? []).map(i => `${pm.get(i.product_id)?.name ?? '?'} ${pm.get(i.product_id)?.jar_weight_g ?? ''}г × ${i.qty}`).join(', ') }
  }), [sales, saleSum, cm, pm, byS])

  function open(s: Sale | 'new') {
    if (s === 'new') { setClient(''); setDate(today()); setComment(''); setExtra(''); setIts([{ product_id: '', qty: '1', price: '' }]) }
    else { setClient(s.client_id); setDate(s.sale_date); setComment(s.comment ?? ''); setExtra(s.extra_expenses ? String(s.extra_expenses) : '')
      setIts((byS.get(s.id) ?? []).map(i => ({ product_id: i.product_id, qty: String(i.qty), price: String(i.price) }))) }
    setEdit(s)
  }
  const priceFor = (pid: string) => { const p = clientPrices.find(x => x.client_id === client && x.product_id === pid); return p ? String(p.price) : '' }
  async function save() {
    if (!client) return void run(async () => { throw new Error('Выберите клиента') })
    const pl = itemsPayload(its)
    if (pl.error) return void run(async () => { throw new Error(pl.error) })
    if (extra && !isNum(extra)) return void run(async () => { throw new Error('Некорректная сумма расходов') })
    const args = { p_client: client, p_date: date, p_comment: comment.trim() || null, p_extra: extra ? D(num(extra)).toFixed(2) : '0', p_items: pl.data }
    const ok = await run(() => edit === 'new' ? rpc('create_sale', args) : rpc('update_sale', { p_id: (edit as Sale).id, ...args }), 'Продажа сохранена, склад обновлён')
    if (ok) { setEdit(null); reload() }
  }
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'd', head: 'Дата', sort: r => r.sale_date, cell: r => dmy(r.sale_date) },
    { key: 'c', head: 'Клиент', sort: r => r.client, cell: r => <span className="font-medium">{r.client}</span> },
    { key: 'i', head: 'Товары', cell: r => <span className="block max-w-[280px] truncate text-muted" title={r.summary}>{r.summary}</span> },
    { key: 'r', head: 'Выручка', sort: r => r.revenue.toNumber(), right: true, cell: r => fmt(r.revenue) },
    { key: 'k', head: 'Себестоимость', sort: r => r.cogs.toNumber(), right: true, cell: r => fmt(r.cogs) },
    { key: 'x', head: 'Доп. расходы', right: true, cell: r => fmt(r.extra_expenses) },
    { key: 'n', head: 'Чистая прибыль', sort: r => r.net.toNumber(), right: true, cell: r => <b className={r.net.isNeg() ? 'text-red-300' : 'text-emerald-300'}>{fmt(r.net)}</b> },
    { key: 'a', head: '', right: true, cell: r => <div className="flex justify-end gap-1"><Btn variant="ghost" aria-label="Изменить" className="!px-2" onClick={() => open(r)}><Pencil size={16} /></Btn><Btn variant="ghost" aria-label="Удалить" className="!px-2" onClick={() => setDel(r)}><Trash2 size={16} /></Btn></div> }
  ]
  return (
    <>
      <PageHead title="Продажи"><Btn variant="primary" onClick={() => open('new')}><Plus size={16} />Продажа</Btn></PageHead>
      <DataTable rows={rows} cols={cols} searchText={r => `${r.client} ${r.summary} ${r.comment ?? ''}`} initialSort={{ key: 'd', desc: true }}
        empty="Продаж пока нет. Оформите первую — товар спишется со склада автоматически." emptyAction={<Btn variant="primary" onClick={() => open('new')}>Оформить продажу</Btn>} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Новая продажа' : 'Изменить продажу'} footer={<><Btn onClick={() => setEdit(null)}>Отмена</Btn><Btn variant="primary" onClick={save}>Сохранить</Btn></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Клиент"><Select value={client} onChange={e => setClient(e.target.value)}><option value="">— выберите —</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Дата"><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
        </div>
        <ItemsEditor items={its} onChange={setIts} showStock priceFor={priceFor} />
        <Field label="Доп. расходы по продаже, ₴ (доставка и т. п.)"><Input inputMode="decimal" value={extra} onChange={e => setExtra(e.target.value)} /></Field>
        <Field label="Комментарий"><Textarea value={comment} onChange={e => setComment(e.target.value)} /></Field>
      </Modal>
      <Confirm open={!!del} text={`Удалить продажу от ${del ? dmy(del.sale_date) : ''}? Товар вернётся на склад в исходные партии.`} onNo={() => setDel(null)}
        onYes={async () => { const ok = await run(() => rpc('delete_sale', { p_id: del!.id }), 'Продажа удалена, остатки возвращены'); setDel(null); if (ok) reload() }} />
    </>
  )
}
