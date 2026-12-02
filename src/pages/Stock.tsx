import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { supabase, must, run, D, fmt, dmy, catName, pname, isInt } from '../lib'
import type { Product } from '../lib'
import { useData } from '../data'
import { Btn, Field, Input, Select, Textarea, Modal, Confirm, DataTable, PageHead, Badge, type Col } from '../ui'

const SPECIES = ['Горбуша', 'Кета', 'Нерка', 'Форель', 'Кижуч', 'Осётр', 'Белуга', 'Севрюга']
const blank = { name: '', category: 'red', species: '', jar: '', comment: '' }

export default function Stock() {
  const { products, stock, purchases, reload } = useData()
  const [cat, setCat] = useState('all')
  const [edit, setEdit] = useState<Product | 'new' | null>(null)
  const [del, setDel] = useState<Product | null>(null)
  const [f, setF] = useState(blank)

  const rows = useMemo(() => {
    const st = new Map(stock.map(s => [s.product_id, s]))
    return products.filter(p => cat === 'all' || p.category === cat).map(p => {
      const last = purchases.filter(x => x.product_id === p.id).sort((a, b) => b.purchase_date.localeCompare(a.purchase_date))[0]
      return { id: p.id, p, qty: st.get(p.id)?.qty ?? 0, value: D(st.get(p.id)?.value), last }
    })
  }, [products, stock, purchases, cat])

  function open(p: Product | 'new') {
    setF(p === 'new' ? blank : { name: p.name, category: p.category, species: p.species, jar: String(p.jar_weight_g), comment: p.comment ?? '' })
    setEdit(p)
  }
  async function save() {
    if (!f.name.trim()) return run(async () => { throw new Error('Укажите название') })
    if (!isInt(f.jar) || Number(f.jar) <= 0) return run(async () => { throw new Error('Вес банки — целое число граммов') })
    const row = { name: f.name.trim(), category: f.category, species: f.species.trim(), jar_weight_g: Number(f.jar), comment: f.comment.trim() || null }
    const ok = await run(async () => must(edit === 'new' ? await supabase.from('products').insert(row) : await supabase.from('products').update(row).eq('id', (edit as Product).id)), 'Товар сохранён')
    if (ok) { setEdit(null); reload() }
  }
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'n', head: 'Название', sort: r => r.p.name, cell: r => <span className="font-medium">{r.p.name}</span> },
    { key: 'c', head: 'Категория', sort: r => r.p.category, cell: r => <Badge tone={r.p.category === 'red' ? 'red' : 'gray'}>{catName(r.p.category)}</Badge> },
    { key: 's', head: 'Вид', sort: r => r.p.species, cell: r => r.p.species || '—' },
    { key: 'w', head: 'Банка', sort: r => r.p.jar_weight_g, right: true, cell: r => `${r.p.jar_weight_g} г` },
    { key: 'q', head: 'На складе', sort: r => r.qty, right: true, cell: r => <b className={r.qty === 0 ? 'text-muted' : ''}>{r.qty}</b> },
    { key: 'e', head: 'Закупка, €', right: true, cell: r => r.last ? fmt(r.last.price_eur, '€') : '—' },
    { key: 'r', head: 'Курс', right: true, cell: r => r.last ? String(D(r.last.rate).toFixed(2)) : '—' },
    { key: 'u', head: 'Закупка, ₴', right: true, cell: r => r.last ? fmt(r.last.unit_cost_uah) : '—' },
    { key: 'd', head: 'Дата закупки', sort: r => r.last?.purchase_date ?? '', cell: r => r.last ? dmy(r.last.purchase_date) : '—' },
    { key: 'v', head: 'Стоимость остатка', sort: r => r.value.toNumber(), right: true, cell: r => fmt(r.value) },
    { key: 'a', head: '', right: true, cell: r => <div className="flex justify-end gap-1"><Btn variant="ghost" aria-label="Изменить" className="!px-2" onClick={() => open(r.p)}><Pencil size={16} /></Btn><Btn variant="ghost" aria-label="Удалить" className="!px-2" onClick={() => setDel(r.p)}><Trash2 size={16} /></Btn></div> }
  ]
  return (
    <>
      <PageHead title="Склад"><Btn variant="primary" onClick={() => open('new')}><Plus size={16} />Товар</Btn></PageHead>
      <p className="mb-3 text-xs text-muted">Остатки растут от закупок (раздел «Закупки») и списываются при продажах по FIFO. Колонки закупки показывают последнюю закупку товара.</p>
      <DataTable rows={rows} cols={cols} searchText={r => `${r.p.name} ${r.p.species} ${r.p.comment ?? ''}`} empty="Товаров пока нет. Добавьте первый товар, затем оформите закупку."
        emptyAction={<Btn variant="primary" onClick={() => open('new')}>Добавить товар</Btn>} initialSort={{ key: 'n' }}
        toolbar={<Select className="!w-40" value={cat} onChange={e => setCat(e.target.value)}><option value="all">Вся икра</option><option value="red">Красная</option><option value="black">Чёрная</option></Select>} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Новый товар' : 'Изменить товар'} footer={<><Btn onClick={() => setEdit(null)}>Отмена</Btn><Btn variant="primary" onClick={save}>Сохранить</Btn></>}>
        <Field label="Название"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Икра горбуши" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Категория"><Select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option value="red">Красная</option><option value="black">Чёрная</option></Select></Field>
          <Field label="Вес банки, г"><Input inputMode="numeric" value={f.jar} onChange={e => setF({ ...f, jar: e.target.value })} /></Field>
        </div>
        <Field label="Вид икры"><Input list="species" value={f.species} onChange={e => setF({ ...f, species: e.target.value })} /><datalist id="species">{SPECIES.map(s => <option key={s} value={s} />)}</datalist></Field>
        <Field label="Комментарий"><Textarea value={f.comment} onChange={e => setF({ ...f, comment: e.target.value })} /></Field>
      </Modal>
      <Confirm open={!!del} text={`Удалить товар «${pname(del ?? undefined)}»? Если он есть в закупках или продажах, удаление будет отклонено.`} onNo={() => setDel(null)}
        onYes={async () => { const ok = await run(async () => must(await supabase.from('products').delete().eq('id', del!.id)), 'Товар удалён'); if (ok) { setDel(null); reload() } else setDel(null) }} />
    </>
  )
}
