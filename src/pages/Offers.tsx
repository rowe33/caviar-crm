import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, ShoppingCart } from 'lucide-react'
import { supabase, must, rpc, run, D, sum, fmt, dmy, groupBy, itemsPayload } from '../lib'
import type { Item, Offer } from '../lib'
import { useData } from '../data'
import { Btn, Field, Select, Textarea, Modal, Confirm, DataTable, PageHead, ItemsEditor, Badge, type Col } from '../ui'

export const STATUS: Record<string, [string, 'gray' | 'blue' | 'green' | 'red']> = { draft: ['Черновик', 'gray'], sent: ['Отправлен', 'blue'], accepted: ['Принят', 'green'], rejected: ['Отклонён', 'red'] }

export default function Offers() {
  const { offers, offerItems, clients, products, clientPrices, reload } = useData()
  const [edit, setEdit] = useState<Offer | 'new' | null>(null)
  const [del, setDel] = useState<Offer | null>(null)
  const [conv, setConv] = useState<Offer | null>(null)
  const [status, setStatus] = useState('all')
  const [client, setClient] = useState('')
  const [st, setSt] = useState('draft')
  const [comment, setComment] = useState('')
  const [its, setIts] = useState<Item[]>([])
  const cm = useMemo(() => new Map(clients.map(c => [c.id, c.name])), [clients])
  const pm = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const byO = useMemo(() => groupBy(offerItems, i => i.offer_id), [offerItems])
  const rows = useMemo(() => offers.filter(o => status === 'all' || o.status === status).map(o => {
    const l = byO.get(o.id) ?? []
    return { ...o, client: cm.get(o.client_id) ?? '—', total: sum(l.map(i => D(i.price).times(i.qty))), summary: l.map(i => `${pm.get(i.product_id)?.name ?? '?'} ${pm.get(i.product_id)?.jar_weight_g ?? ''}г × ${i.qty}`).join(', ') }
  }), [offers, status, byO, cm, pm])

  function open(o: Offer | 'new') {
    if (o === 'new') { setClient(''); setSt('draft'); setComment(''); setIts([{ product_id: '', qty: '1', price: '' }]) }
    else { setClient(o.client_id); setSt(o.status); setComment(o.comment ?? ''); setIts((byO.get(o.id) ?? []).map(i => ({ product_id: i.product_id, qty: String(i.qty), price: String(i.price) }))) }
    setEdit(o)
  }
  const priceFor = (pid: string) => { const p = clientPrices.find(x => x.client_id === client && x.product_id === pid); return p ? String(p.price) : '' }
  async function save() {
    if (!client) return void run(async () => { throw new Error('Выберите клиента') })
    const pl = itemsPayload(its)
    if (pl.error) return void run(async () => { throw new Error(pl.error) })
    const ok = await run(() => rpc('save_offer', { p_id: edit === 'new' ? null : (edit as Offer).id, p_client: client, p_status: st, p_comment: comment.trim() || null, p_items: pl.data }), 'Оффер сохранён')
    if (ok) { setEdit(null); reload() }
  }
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'd', head: 'Создан', sort: r => r.created_at, cell: r => dmy(r.created_at) },
    { key: 'c', head: 'Клиент', sort: r => r.client, cell: r => <span className="font-medium">{r.client}</span> },
    { key: 'i', head: 'Товары', cell: r => <span className="block max-w-[260px] truncate text-muted" title={r.summary}>{r.summary}</span> },
    { key: 't', head: 'Сумма', sort: r => r.total.toNumber(), right: true, cell: r => <b>{fmt(r.total)}</b> },
    { key: 's', head: 'Статус', sort: r => r.status, cell: r => <Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge> },
    { key: 'a', head: '', right: true, cell: r => <div className="flex justify-end gap-1">
      {r.status === 'accepted' && !r.sale_id && <Btn className="!h-9 !px-3" onClick={() => setConv(r)}><ShoppingCart size={14} />В продажу</Btn>}
      {r.sale_id && <Badge tone="green">Продано</Badge>}
      <Btn variant="ghost" aria-label="Изменить" className="!px-2" onClick={() => open(r)}><Pencil size={16} /></Btn>
      <Btn variant="ghost" aria-label="Удалить" className="!px-2" onClick={() => setDel(r)}><Trash2 size={16} /></Btn></div> }
  ]
  return (
    <>
      <PageHead title="Офферы"><Btn variant="primary" onClick={() => open('new')}><Plus size={16} />Оффер</Btn></PageHead>
      <p className="mb-3 text-xs text-muted">Оффер не списывает товар со склада. Склад меняется только когда принятый оффер превращён в продажу.</p>
      <DataTable rows={rows} cols={cols} searchText={r => `${r.client} ${r.summary} ${r.comment ?? ''}`} initialSort={{ key: 'd', desc: true }}
        toolbar={<Select className="!w-40" value={status} onChange={e => setStatus(e.target.value)}><option value="all">Все статусы</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</Select>}
        empty="Офферов пока нет." emptyAction={<Btn variant="primary" onClick={() => open('new')}>Создать оффер</Btn>} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Новый оффер' : 'Изменить оффер'} footer={<><Btn onClick={() => setEdit(null)}>Отмена</Btn><Btn variant="primary" onClick={save}>Сохранить</Btn></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Клиент"><Select value={client} onChange={e => setClient(e.target.value)}><option value="">— выберите —</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Статус"><Select value={st} onChange={e => setSt(e.target.value)}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</Select></Field>
        </div>
        <ItemsEditor items={its} onChange={setIts} priceFor={priceFor} />
        <Field label="Комментарий"><Textarea value={comment} onChange={e => setComment(e.target.value)} /></Field>
      </Modal>
      <Confirm open={!!conv} yes="Оформить" text={`Оформить продажу по офферу для «${conv ? cm.get(conv.client_id) : ''}» на сегодняшнюю дату? Товар спишется со склада по цене из оффера.`} onNo={() => setConv(null)}
        onYes={async () => { const ok = await run(() => rpc('offer_to_sale', { p_offer: conv!.id }), 'Продажа оформлена, склад обновлён'); setConv(null); if (ok) reload() }} />
      <Confirm open={!!del} text="Удалить оффер? Уже оформленная по нему продажа останется." onNo={() => setDel(null)}
        onYes={async () => { const ok = await run(async () => must(await supabase.from('offers').delete().eq('id', del!.id)), 'Оффер удалён'); setDel(null); if (ok) reload() }} />
    </>
  )
}
