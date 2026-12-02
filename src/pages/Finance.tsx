import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { supabase, must, run, D, sum, fmt, dmy, today, inPeriod, groupBy, isNum, num, pname } from '../lib'
import type { Period, Expense } from '../lib'
import { useData } from '../data'
import { Btn, Card, Field, Input, Select, Modal, Confirm, DataTable, PageHead, PeriodPicker, Stat, Empty, type Col } from '../ui'

export default function Finance() {
  const { itemTotals, sales, expenses, clients, products, stock, reload } = useData()
  const [period, setPeriod] = useState<Period>({ from: '', to: '' })
  const [client, setClient] = useState('')
  const [product, setProduct] = useState('')
  const [group, setGroup] = useState('product')
  const [add, setAdd] = useState(false)
  const [del, setDel] = useState<Expense | null>(null)
  const [f, setF] = useState({ date: today(), amount: '', description: '' })
  const pm = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const cm = useMemo(() => new Map(clients.map(c => [c.id, c.name])), [clients])

  const m = useMemo(() => {
    const its = itemTotals.filter(i => inPeriod(i.sale_date, period) && (!client || i.client_id === client) && (!product || i.product_id === product))
    const revenue = sum(its.map(i => i.revenue)), cogs = sum(its.map(i => i.cogs)), gross = revenue.minus(cogs)
    // доп. расходы по продажам нельзя честно разнести по товарам → при фильтре по товару не учитываем; общие расходы — только без фильтров
    const saleExtra = product ? D(0) : sum(sales.filter(s => inPeriod(s.sale_date, period) && (!client || s.client_id === client)).map(s => s.extra_expenses))
    const general = client || product ? D(0) : sum(expenses.filter(e => inPeriod(e.expense_date, period)).map(e => e.amount))
    const key = group === 'client' ? (i: (typeof its)[number]) => i.client_id : (i: (typeof its)[number]) => i.product_id
    const table = [...groupBy(its, key)].map(([id, v]) => { const r = sum(v.map(i => i.revenue)), c = sum(v.map(i => i.cogs)); return { id, name: group === 'client' ? cm.get(id) ?? '—' : pname(pm.get(id)), qty: sum(v.map(i => i.qty)).toNumber(), revenue: r, cogs: c, gross: r.minus(c) } })
    const chart = [...groupBy(its, i => i.sale_date.slice(0, 7))].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => { const r = sum(v.map(i => i.revenue)); return { month: d, Выручка: r.toNumber(), Прибыль: r.minus(sum(v.map(i => i.cogs))).toNumber() } })
    return { revenue, cogs, gross, saleExtra, general, net: gross.minus(saleExtra).minus(general), table, chart }
  }, [itemTotals, sales, expenses, period, client, product, group, pm, cm])

  async function saveExp() {
    if (!f.description.trim()) return void run(async () => { throw new Error('Опишите расход') })
    if (!isNum(f.amount)) return void run(async () => { throw new Error('Укажите сумму') })
    const ok = await run(async () => must(await supabase.from('expenses').insert({ expense_date: f.date, amount: D(num(f.amount)).toFixed(2), description: f.description.trim() })), 'Расход добавлен')
    if (ok) { setAdd(false); reload() }
  }
  const ecols: Col<Expense>[] = [
    { key: 'd', head: 'Дата', sort: r => r.expense_date, cell: r => dmy(r.expense_date) },
    { key: 't', head: 'Описание', cell: r => r.description },
    { key: 'a', head: 'Сумма', sort: r => Number(r.amount), right: true, cell: r => fmt(r.amount) },
    { key: 'x', head: '', right: true, cell: r => <Btn variant="ghost" aria-label="Удалить" className="!px-2" onClick={() => setDel(r)}><Trash2 size={16} /></Btn> }
  ]
  const gcols: Col<(typeof m.table)[number]>[] = [
    { key: 'n', head: group === 'client' ? 'Клиент' : 'Товар', sort: r => r.name, cell: r => <span className="font-medium">{r.name}</span> },
    { key: 'q', head: 'Банок', sort: r => r.qty, right: true, cell: r => r.qty },
    { key: 'r', head: 'Выручка', sort: r => r.revenue.toNumber(), right: true, cell: r => fmt(r.revenue) },
    { key: 'c', head: 'Себестоимость', right: true, cell: r => fmt(r.cogs) },
    { key: 'g', head: 'Валовая прибыль', sort: r => r.gross.toNumber(), right: true, cell: r => <b>{fmt(r.gross)}</b> }
  ]
  return (
    <>
      <PageHead title="Финансы" />
      <div className="mb-4 space-y-3">
        <PeriodPicker value={period} onChange={setPeriod} />
        <div className="grid grid-cols-2 gap-3 sm:max-w-lg">
          <Select value={client} onChange={e => setClient(e.target.value)}><option value="">Все клиенты</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select value={product} onChange={e => setProduct(e.target.value)}><option value="">Все товары</option>{products.map(p => <option key={p.id} value={p.id}>{pname(p)}</option>)}</Select>
        </div>
        {(client || product) && <p className="text-xs text-muted">{product ? 'При фильтре по товару доп. расходы и общие расходы не учитываются. ' : 'При фильтре по клиенту общие расходы (не из продаж) не учитываются.'}</p>}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Оборот" value={fmt(m.revenue)} /><Stat label="Себестоимость" value={fmt(m.cogs)} />
        <Stat label="Валовая прибыль" value={fmt(m.gross)} /><Stat label="Доп. расходы" value={fmt(m.saleExtra.plus(m.general))} />
        <Stat label="Чистая прибыль" value={fmt(m.net)} /><Stat label="Стоимость остатков" value={fmt(sum(stock.map(s => s.value)))} sub="на текущий момент" />
      </div>
      <Card className="mb-4 p-4">
        <h2 className="mb-3 text-sm font-medium">По месяцам</h2>
        {m.chart.length === 0 ? <Empty text="Нет данных за выбранный период" /> : <div className="h-56"><ResponsiveContainer width="100%" height="100%">
          <BarChart data={m.chart} margin={{ left: -10, right: 8, top: 4 }}><CartesianGrid stroke="#303030" vertical={false} /><XAxis dataKey="month" stroke="#9a9a9a" fontSize={12} /><YAxis stroke="#9a9a9a" fontSize={12} />
            <Tooltip contentStyle={{ background: '#212121', border: '1px solid #303030', borderRadius: 8 }} cursor={{ fill: '#2a2a2a' }} />
            <Bar dataKey="Выручка" fill="#10a37f" radius={[3, 3, 0, 0]} /><Bar dataKey="Прибыль" fill="#7aa2f7" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>}
      </Card>
      <div className="mb-6">
        <DataTable rows={m.table} cols={gcols} searchText={r => r.name} empty="Нет продаж за выбранный период" initialSort={{ key: 'g', desc: true }}
          toolbar={<Select className="!w-40" value={group} onChange={e => setGroup(e.target.value)}><option value="product">По товарам</option><option value="client">По клиентам</option></Select>} />
      </div>
      <PageHead title="Общие расходы"><Btn variant="primary" onClick={() => { setF({ date: today(), amount: '', description: '' }); setAdd(true) }}><Plus size={16} />Расход</Btn></PageHead>
      <DataTable rows={expenses.filter(e => inPeriod(e.expense_date, period))} cols={ecols} searchText={r => r.description} initialSort={{ key: 'd', desc: true }} empty="Расходов за период нет. Сюда можно записать аренду, рекламу и другие траты, не связанные с конкретной продажей." />
      <Modal open={add} onClose={() => setAdd(false)} title="Новый расход" footer={<><Btn onClick={() => setAdd(false)}>Отмена</Btn><Btn variant="primary" onClick={saveExp}>Сохранить</Btn></>}>
        <Field label="Описание"><Input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Дата"><Input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Сумма, ₴"><Input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
        </div>
      </Modal>
      <Confirm open={!!del} text={`Удалить расход «${del?.description ?? ''}»?`} onNo={() => setDel(null)}
        onYes={async () => { const ok = await run(async () => must(await supabase.from('expenses').delete().eq('id', del!.id)), 'Расход удалён'); setDel(null); if (ok) reload() }} />
    </>
  )
}
