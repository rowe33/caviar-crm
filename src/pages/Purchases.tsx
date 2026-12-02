import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { rpc, run, D, fmt, dmy, today, isNum, isInt, num, pname } from '../lib'
import type { Purchase } from '../lib'
import { useData } from '../data'
import { Btn, Field, Input, Select, Textarea, Modal, Confirm, DataTable, PageHead, type Col } from '../ui'

export default function Purchases() {
  const { purchases, products, batches, settings, reload } = useData()
  const [edit, setEdit] = useState<Purchase | 'new' | null>(null)
  const [del, setDel] = useState<Purchase | null>(null)
  const [f, setF] = useState({ product: '', date: today(), qty: '', eur: '', rate: '', comment: '' })
  const pm = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const bm = useMemo(() => new Map(batches.map(b => [b.purchase_id, b])), [batches])
  const rows = useMemo(() => purchases.map(p => ({ ...p, name: pname(pm.get(p.product_id)), total: D(p.unit_cost_uah).times(p.qty), left: bm.get(p.id)?.qty_left ?? 0 })), [purchases, pm, bm])

  function open(p: Purchase | 'new') {
    setF(p === 'new' ? { product: '', date: today(), qty: '', eur: '', rate: settings.eur_rate ?? '', comment: '' }
      : { product: p.product_id, date: p.purchase_date, qty: String(p.qty), eur: String(p.price_eur), rate: String(p.rate), comment: p.comment ?? '' })
    setEdit(p)
  }
  const unit = isNum(f.eur) && isNum(f.rate) ? D(num(f.eur)).times(num(f.rate)).toDecimalPlaces(2) : null
  async function save() {
    const err = !f.product ? 'Выберите товар' : !isInt(f.qty) || Number(f.qty) <= 0 ? 'Количество — целое число больше нуля' : !isNum(f.eur) ? 'Укажите цену в EUR' : !isNum(f.rate) || Number(num(f.rate)) <= 0 ? 'Укажите курс EUR/UAH' : ''
    if (err) return void run(async () => { throw new Error(err) })
    const a = { p_product: f.product, p_date: f.date, p_qty: Number(f.qty), p_eur: D(num(f.eur)).toFixed(2), p_rate: num(f.rate), p_comment: f.comment.trim() || null }
    const ok = await run(() => edit === 'new' ? rpc('create_purchase', a) : rpc('update_purchase', { p_id: (edit as Purchase).id, ...a }), 'Закупка сохранена, склад обновлён')
    if (ok) { setEdit(null); reload() }
  }
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'd', head: 'Дата', sort: r => r.purchase_date, cell: r => dmy(r.purchase_date) },
    { key: 'p', head: 'Товар', sort: r => r.name, cell: r => <span className="font-medium">{r.name}</span> },
    { key: 'q', head: 'Банок', sort: r => r.qty, right: true, cell: r => r.qty },
    { key: 'l', head: 'Осталось', right: true, cell: r => r.left },
    { key: 'e', head: '€ / банка', right: true, cell: r => fmt(r.price_eur, '€') },
    { key: 'r', head: 'Курс', right: true, cell: r => D(r.rate).toFixed(2) },
    { key: 'u', head: '₴ / банка', right: true, cell: r => fmt(r.unit_cost_uah) },
    { key: 't', head: 'Всего, ₴', sort: r => r.total.toNumber(), right: true, cell: r => <b>{fmt(r.total)}</b> },
    { key: 'a', head: '', right: true, cell: r => <div className="flex justify-end gap-1"><Btn variant="ghost" aria-label="Изменить" className="!px-2" onClick={() => open(r)}><Pencil size={16} /></Btn><Btn variant="ghost" aria-label="Удалить" className="!px-2" onClick={() => setDel(r)}><Trash2 size={16} /></Btn></div> }
  ]
  return (
    <>
      <PageHead title="Закупки"><Btn variant="primary" onClick={() => open('new')}><Plus size={16} />Закупка</Btn></PageHead>
      <p className="mb-3 text-xs text-muted">Каждая закупка — отдельная партия со своей себестоимостью; продажи списывают самые старые партии первыми (FIFO). Закупку, из которой уже продавали, изменить или удалить нельзя.</p>
      <DataTable rows={rows} cols={cols} searchText={r => `${r.name} ${r.comment ?? ''}`} initialSort={{ key: 'd', desc: true }}
        empty="Закупок пока нет. Добавьте поступление — оно создаст партию и увеличит остаток." emptyAction={<Btn variant="primary" onClick={() => open('new')}>Добавить закупку</Btn>} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Новая закупка' : 'Изменить закупку'} footer={<><Btn onClick={() => setEdit(null)}>Отмена</Btn><Btn variant="primary" onClick={save}>Сохранить</Btn></>}>
        <Field label="Товар"><Select value={f.product} onChange={e => setF({ ...f, product: e.target.value })}><option value="">— выберите —</option>{products.map(p => <option key={p.id} value={p.id}>{pname(p)}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Дата поступления"><Input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Количество банок"><Input inputMode="numeric" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></Field>
          <Field label="Цена за банку, €"><Input inputMode="decimal" value={f.eur} onChange={e => setF({ ...f, eur: e.target.value })} /></Field>
          <Field label="Курс EUR/UAH"><Input inputMode="decimal" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></Field>
        </div>
        <p className="text-sm text-muted">Себестоимость: <b className="text-ink">{unit ? fmt(unit) : '—'}</b> за банку{unit && isInt(f.qty) ? <>, всего <b className="text-ink">{fmt(unit.times(f.qty))}</b></> : null}</p>
        <Field label="Комментарий"><Textarea value={f.comment} onChange={e => setF({ ...f, comment: e.target.value })} /></Field>
      </Modal>
      <Confirm open={!!del} text="Удалить закупку? Партия исчезнет, остаток уменьшится." onNo={() => setDel(null)}
        onYes={async () => { const ok = await run(() => rpc('delete_purchase', { p_id: del!.id }), 'Закупка удалена'); setDel(null); if (ok) reload() }} />
    </>
  )
}
