import { useMemo, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { D, sum, fmt, dmy, inPeriod, groupBy, pname } from '../lib'
import type { Period } from '../lib'
import { useData } from '../data'
import { Card, Stat, PeriodPicker, PageHead, Empty } from '../ui'

export default function Dashboard() {
  const { itemTotals, sales, purchases, expenses, products, stock, saleSum } = useData()
  const [period, setPeriod] = useState<Period>({ from: '', to: '' })
  const pm = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const m = useMemo(() => {
    const its = itemTotals.filter(i => inPeriod(i.sale_date, period))
    const sl = sales.filter(s => inPeriod(s.sale_date, period))
    const revenue = sum(its.map(i => i.revenue)), cogs = sum(its.map(i => i.cogs)), gross = revenue.minus(cogs)
    const costs = sum(sl.map(s => s.extra_expenses)).plus(sum(expenses.filter(e => inPeriod(e.expense_date, period)).map(e => e.amount)))
    const chart = [...groupBy(its, i => i.sale_date)].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => {
      const r = sum(v.map(i => i.revenue)); return { date: dmy(d).slice(0, 5), Выручка: r.toNumber(), Прибыль: r.minus(sum(v.map(i => i.cogs))).toNumber() }
    })
    const popular = [...groupBy(its, i => i.product_id)].map(([id, v]) => ({ id, qty: sum(v.map(i => i.qty)).toNumber(), revenue: sum(v.map(i => i.revenue)) })).sort((a, b) => b.qty - a.qty).slice(0, 5)
    return { revenue, cogs, gross, net: gross.minus(costs), count: sl.length, jars: sum(its.map(i => i.qty)).toNumber(), chart, popular }
  }, [itemTotals, sales, expenses, period])
  const stockValue = sum(stock.map(s => s.value))
  const lastSales = [...sales].sort((a, b) => b.sale_date.localeCompare(a.sale_date) || b.id.localeCompare(a.id)).slice(0, 5)
  const lastPurch = [...purchases].sort((a, b) => b.purchase_date.localeCompare(a.purchase_date)).slice(0, 5)
  const inStock = stock.filter(s => s.qty > 0).sort((a, b) => b.qty - a.qty)
  const cm = useData().clients
  const cn = (id: string) => cm.find(c => c.id === id)?.name ?? '—'
  const List = ({ title, children, empty }: { title: string; children: React.ReactNode[]; empty: string }) => (
    <Card className="p-4"><h2 className="mb-3 text-sm font-medium">{title}</h2>{children.length ? <div className="divide-y divide-line/60 text-sm">{children}</div> : <Empty text={empty} />}</Card>
  )
  const Row = ({ a, b, c }: { a: string; b: string; c?: string }) => <div className="flex items-baseline justify-between gap-3 py-2"><div className="min-w-0"><div className="truncate">{a}</div>{c && <div className="text-xs text-muted">{c}</div>}</div><div className="whitespace-nowrap font-medium">{b}</div></div>
  return (
    <>
      <PageHead title="Дашборд" />
      <div className="mb-4"><PeriodPicker value={period} onChange={setPeriod} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Общий оборот" value={fmt(m.revenue)} /><Stat label="Валовая прибыль" value={fmt(m.gross)} />
        <Stat label="Чистая прибыль" value={fmt(m.net)} /><Stat label="Продаж" value={String(m.count)} />
        <Stat label="Продано банок" value={String(m.jars)} /><Stat label="Стоимость склада" value={fmt(stockValue)} />
      </div>
      <Card className="mb-4 p-4">
        <h2 className="mb-3 text-sm font-medium">Выручка и валовая прибыль</h2>
        {m.chart.length === 0 ? <Empty text="За выбранный период продаж нет" /> : (
          <div className="h-60"><ResponsiveContainer width="100%" height="100%">
            <LineChart data={m.chart} margin={{ left: -10, right: 8, top: 4 }}>
              <CartesianGrid stroke="#303030" vertical={false} /><XAxis dataKey="date" stroke="#9a9a9a" fontSize={12} /><YAxis stroke="#9a9a9a" fontSize={12} />
              <Tooltip contentStyle={{ background: '#212121', border: '1px solid #303030', borderRadius: 8 }} />
              <Line type="monotone" dataKey="Выручка" stroke="#10a37f" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="Прибыль" stroke="#7aa2f7" strokeWidth={2} dot={false} />
            </LineChart></ResponsiveContainer></div>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <List title="Последние продажи" empty="Продаж пока нет">{lastSales.map(s => <Row key={s.id} a={cn(s.client_id)} b={fmt(saleSum.get(s.id)?.revenue ?? 0)} c={dmy(s.sale_date)} />)}</List>
        <List title="Последние закупки" empty="Закупок пока нет">{lastPurch.map(p => <Row key={p.id} a={pname(pm.get(p.product_id))} b={`${p.qty} шт · ${fmt(D(p.unit_cost_uah).times(p.qty))}`} c={dmy(p.purchase_date)} />)}</List>
        <List title="Популярные товары" empty="Нет данных за период">{m.popular.map(p => <Row key={p.id} a={pname(pm.get(p.id))} b={`${p.qty} шт`} c={fmt(p.revenue)} />)}</List>
        <List title="Остатки на складе" empty="Склад пуст">{inStock.map(s => <Row key={s.product_id} a={pname(pm.get(s.product_id))} b={`${s.qty} шт`} c={fmt(s.value)} />)}</List>
      </div>
    </>
  )
}
