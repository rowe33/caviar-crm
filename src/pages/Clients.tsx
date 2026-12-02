import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, History, Star } from 'lucide-react'
import { supabase, must, run, D, sum, fmt, dmy, groupBy, isNum, num, pname } from '../lib'
import type { Client } from '../lib'
import { useData } from '../data'
import { Btn, Field, Input, Select, Textarea, Modal, Confirm, DataTable, PageHead, type Col } from '../ui'

export default function Clients() {
  const { clients, sales, items, saleSum, clientPrices, products, reload } = useData()
  const [edit, setEdit] = useState<Client | 'new' | null>(null)
  const [del, setDel] = useState<Client | null>(null)
  const [hist, setHist] = useState<Client | null>(null)
  const [f, setF] = useState({ name: '', contact: '', comment: '', regular: false })
  const [prices, setPrices] = useState<{ product_id: string; price: string }[]>([])
  const pm = useMemo(() => new Map(products.map(p => [p.id, p])), [products])

  const rows = useMemo(() => {
    const by = groupBy(sales, s => s.client_id)
    return clients.map(c => {
      const ss = by.get(c.id) ?? []
      const revenue = sum(ss.map(s => saleSum.get(s.id)?.revenue ?? 0))
      const profit = sum(ss.map(s => D(saleSum.get(s.id)?.revenue).minus(saleSum.get(s.id)?.cogs ?? 0).minus(s.extra_expenses)))
      return { ...c, orders: ss.length, revenue, profit }
    })
  }, [clients, sales, saleSum])

  function open(c: Client | 'new') {
    setF(c === 'new' ? { name: '', contact: '', comment: '', regular: false } : { name: c.name, contact: c.contact ?? '', comment: c.comment ?? '', regular: c.is_regular })
    setPrices(c === 'new' ? [] : clientPrices.filter(p => p.client_id === c.id).map(p => ({ product_id: p.product_id, price: String(p.price) })))
    setEdit(c)
  }
  async function save() {
    if (!f.name.trim()) return void run(async () => { throw new Error('Укажите имя клиента') })
    const valid = prices.filter(p => p.product_id)
    if (valid.some(p => !isNum(p.price))) return void run(async () => { throw new Error('Некорректная индивидуальная цена') })
    if (new Set(valid.map(p => p.product_id)).size !== valid.length) return void run(async () => { throw new Error('Один товар указан дважды в ценах') })
    const row = { name: f.name.trim(), contact: f.contact.trim() || null, comment: f.comment.trim() || null, is_regular: f.regular }
    const ok = await run(async () => {
      let id: string
      if (edit === 'new') id = (must(await supabase.from('clients').insert(row).select('id').single()) as { id: string }).id
      else { id = (edit as Client).id; must(await supabase.from('clients').update(row).eq('id', id)) }
      must(await supabase.from('client_prices').delete().eq('client_id', id))
      if (valid.length) must(await supabase.from('client_prices').insert(valid.map(p => ({ client_id: id, product_id: p.product_id, price: D(num(p.price)).toFixed(2) }))))
    }, 'Клиент сохранён')
    if (ok) { setEdit(null); reload() }
  }
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'n', head: 'Клиент', sort: r => r.name, cell: r => <span className="inline-flex items-center gap-1.5 font-medium">{r.is_regular && <Star size={14} className="fill-amber-300 text-amber-300" />}{r.name}</span> },
    { key: 'c', head: 'Контакты', cell: r => <span className="text-muted">{r.contact || '—'}</span> },
    { key: 'o', head: 'Заказов', sort: r => r.orders, right: true, cell: r => r.orders },
    { key: 'r', head: 'Сумма покупок', sort: r => r.revenue.toNumber(), right: true, cell: r => fmt(r.revenue) },
    { key: 'p', head: 'Прибыль', sort: r => r.profit.toNumber(), right: true, cell: r => <b className={r.profit.isNeg() ? 'text-red-300' : 'text-emerald-300'}>{fmt(r.profit)}</b> },
    { key: 'a', head: '', right: true, cell: r => <div className="flex justify-end gap-1"><Btn variant="ghost" aria-label="История покупок" className="!px-2" onClick={() => setHist(r)}><History size={16} /></Btn><Btn variant="ghost" aria-label="Изменить" className="!px-2" onClick={() => open(r)}><Pencil size={16} /></Btn><Btn variant="ghost" aria-label="Удалить" className="!px-2" onClick={() => setDel(r)}><Trash2 size={16} /></Btn></div> }
  ]
  const hs = hist ? sales.filter(s => s.client_id === hist.id).sort((a, b) => b.sale_date.localeCompare(a.sale_date)) : []
  return (
    <>
      <PageHead title="Клиенты"><Btn variant="primary" onClick={() => open('new')}><Plus size={16} />Клиент</Btn></PageHead>
      <DataTable rows={rows} cols={cols} searchText={r => `${r.name} ${r.contact ?? ''} ${r.comment ?? ''}`} initialSort={{ key: 'n' }}
        empty="Клиентов пока нет." emptyAction={<Btn variant="primary" onClick={() => open('new')}>Добавить клиента</Btn>} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Новый клиент' : 'Изменить клиента'} footer={<><Btn onClick={() => setEdit(null)}>Отмена</Btn><Btn variant="primary" onClick={save}>Сохранить</Btn></>}>
        <Field label="Имя или название"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Контактные данные"><Input value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} placeholder="Телефон, Telegram…" /></Field>
        <label className="flex h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#10a37f]" checked={f.regular} onChange={e => setF({ ...f, regular: e.target.checked })} />Постоянный клиент</label>
        <Field label="Комментарий"><Textarea value={f.comment} onChange={e => setF({ ...f, comment: e.target.value })} /></Field>
        <div className="space-y-2">
          <div className="text-xs text-muted">Индивидуальные цены (подставляются в продажу)</div>
          {prices.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_96px_auto] gap-2">
              <Select value={p.product_id} onChange={e => setPrices(prices.map((x, j) => j === i ? { ...x, product_id: e.target.value } : x))}><option value="">— товар —</option>{products.map(pr => <option key={pr.id} value={pr.id}>{pname(pr)}</option>)}</Select>
              <Input inputMode="decimal" placeholder="₴" value={p.price} onChange={e => setPrices(prices.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
              <Btn variant="ghost" aria-label="Убрать" className="!px-3" onClick={() => setPrices(prices.filter((_, j) => j !== i))}><Trash2 size={16} /></Btn>
            </div>
          ))}
          <Btn onClick={() => setPrices([...prices, { product_id: '', price: '' }])}><Plus size={16} />Цена</Btn>
        </div>
      </Modal>
      <Modal open={!!hist} onClose={() => setHist(null)} title={`История: ${hist?.name ?? ''}`}>
        {hs.length === 0 ? <p className="text-sm text-muted">Покупок пока нет.</p> : hs.map(s => (
          <div key={s.id} className="rounded-lg border border-line p-3 text-sm">
            <div className="flex justify-between"><span className="text-muted">{dmy(s.sale_date)}</span><b>{fmt(saleSum.get(s.id)?.revenue ?? 0)}</b></div>
            <div className="mt-1 text-muted">{items.filter(i => i.sale_id === s.id).map(i => `${pname(pm.get(i.product_id))} × ${i.qty} по ${fmt(i.price)}`).join('; ')}</div>
          </div>
        ))}
      </Modal>
      <Confirm open={!!del} text={`Удалить клиента «${del?.name ?? ''}»? Если у него есть продажи или офферы, удаление будет отклонено.`} onNo={() => setDel(null)}
        onYes={async () => { const ok = await run(async () => must(await supabase.from('clients').delete().eq('id', del!.id)), 'Клиент удалён'); setDel(null); if (ok) reload() }} />
    </>
  )
}
