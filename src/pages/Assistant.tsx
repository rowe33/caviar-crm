import { useMemo, useState } from 'react'
import { Sparkles, Loader2 } from 'lucide-react'
import { z } from 'zod'
import { supabase, must, rpc, run, notify, today, itemsPayload, isNum, num, D } from '../lib'
import type { Item } from '../lib'
import { useData } from '../data'
import { Btn, Card, Field, Input, Select, Textarea, ItemsEditor, PageHead, Badge } from '../ui'

const Parsed = z.object({
  type: z.enum(['sale', 'purchase', 'offer', 'unknown']),
  date: z.string().nullable().optional(),
  client: z.string().nullable().optional(),
  client_id: z.string().nullable().optional(),
  items: z.array(z.object({
    product: z.string().default(''), product_id: z.string().nullable().optional(),
    qty: z.number(), price: z.number().nullable().optional(), currency: z.string().nullable().optional()
  })).default([]),
  rate: z.number().nullable().optional(),
  comment: z.string().nullable().optional(),
  question: z.string().nullable().optional()
})
type Draft = { type: 'sale' | 'purchase' | 'offer'; date: string; client: string; newClient: string; items: Item[]; rate: string; comment: string; question: string }
const EXAMPLES = [
  'Продал Ивану 3 банки горбуши 500 г по 3400 грн и 2 банки кеты 400 г по 3500 грн',
  'Закупил 20 банок форели 250 г по 12 евро за штуку, курс 48.5',
  'Создай оффер для Сергея: 5 банок горбуши 500 г по 3300 гривен'
]
const TYPE_NAME = { sale: 'Продажа', purchase: 'Закупка', offer: 'Оффер' }

export default function Assistant() {
  const { products, clients, clientPrices, settings, reload } = useData()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [d, setD] = useState<Draft | null>(null)
  const cids = useMemo(() => new Set(clients.map(c => c.id)), [clients])
  const pids = useMemo(() => new Set(products.map(p => p.id)), [products])

  async function analyze() {
    const key = settings.gemini_key
    if (!key) return notify('Добавьте Gemini API-ключ в настройках', 'err')
    if (!text.trim()) return
    setBusy(true); setD(null)
    try {
      const catalog = products.map(p => `${p.id} | ${p.name} | ${p.species} | ${p.category === 'red' ? 'красная' : 'чёрная'} | ${p.jar_weight_g} г`).join('\n') || '(пусто)'
      const cl = clients.map(c => `${c.id} | ${c.name}`).join('\n') || '(пусто)'
      const prompt = `Ты разбираешь сообщения для CRM учёта продаж икры. Сегодня ${today()}.
Определи тип операции: "sale" (продал/продажа), "purchase" (закупил/закупка/поступление), "offer" (оффер/предложение), иначе "unknown".
Товары (id | название | вид | категория | вес банки):
${catalog}
Клиенты (id | имя):
${cl}
Верни ТОЛЬКО JSON без пояснений такого вида:
{"type":"sale|purchase|offer|unknown","date":"YYYY-MM-DD или null","client":"имя клиента из текста или null","client_id":"id из списка или null","items":[{"product":"как написано в тексте","product_id":"id из списка или null","qty":число,"price":число или null,"currency":"UAH|EUR|null"}],"rate":курс EUR/UAH числом или null,"comment":"строка или null","question":"уточняющий вопрос или null"}
Правила: id берись только из списков, иначе null. Для sale и offer цена в гривнах за банку, для purchase цена в евро за банку. Ничего не выдумывай: если данных не хватает, цена и количество неясны, товар или клиент неоднозначны, а также если валюта не подходит типу операции — задай вопрос в "question".
Текст: """${text.trim()}"""`
      const model = settings.gemini_model || 'gemini-2.5-flash'
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } })
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j?.error?.message || `Ошибка Gemini (${r.status})`)
      const raw: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
      const p = Parsed.parse(JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()))
      if (p.type === 'unknown') { notify(p.question || 'Не удалось определить тип операции. Уточните: продажа, закупка или оффер?', 'err'); return }
      const clientId = p.client_id && cids.has(p.client_id) ? p.client_id : ''
      setD({
        type: p.type, date: /^\d{4}-\d{2}-\d{2}$/.test(p.date ?? '') ? p.date! : today(),
        client: clientId || (p.client?.trim() ? '__new__' : ''), newClient: clientId ? '' : (p.client ?? '').trim(),
        items: p.items.map(i => {
          const pid = i.product_id && pids.has(i.product_id) ? i.product_id : ''
          const cp = clientPrices.find(x => x.client_id === clientId && x.product_id === pid)
          return { product_id: pid, qty: String(i.qty), price: i.price != null ? String(i.price) : cp ? String(cp.price) : '', hint: i.product }
        }),
        rate: p.rate ? String(p.rate) : p.type === 'purchase' ? settings.eur_rate ?? '' : '', comment: p.comment ?? '', question: p.question ?? ''
      })
    } catch (e) {
      notify(!navigator.onLine ? 'Нет соединения с интернетом' : e instanceof z.ZodError ? 'Модель вернула ответ в неожиданном формате. Попробуйте переформулировать.' : e instanceof SyntaxError ? 'Не удалось разобрать ответ модели. Попробуйте ещё раз.' : e instanceof Error ? e.message : String(e), 'err')
    } finally { setBusy(false) }
  }

  async function confirm() {
    if (!d) return
    const pl = itemsPayload(d.items)
    if (pl.error) return notify(pl.error, 'err')
    if (d.type !== 'purchase' && !d.client) return notify('Выберите клиента', 'err')
    if (d.client === '__new__' && !d.newClient.trim()) return notify('Укажите имя нового клиента', 'err')
    if (d.type === 'purchase' && (!isNum(d.rate) || Number(num(d.rate)) <= 0)) return notify('Укажите курс EUR/UAH', 'err')
    const ok = await run(async () => {
      let cid = d.client
      if (cid === '__new__') cid = (must(await supabase.from('clients').insert({ name: d.newClient.trim() }).select('id').single()) as { id: string }).id
      if (d.type === 'sale') await rpc('create_sale', { p_client: cid, p_date: d.date, p_comment: d.comment || null, p_extra: '0', p_items: pl.data })
      else if (d.type === 'offer') await rpc('save_offer', { p_id: null, p_client: cid, p_status: 'draft', p_comment: d.comment || null, p_items: pl.data })
      else await rpc('create_purchases', { p_date: d.date, p_rate: D(num(d.rate)).toString(), p_comment: d.comment || null, p_items: pl.data })
    }, `${TYPE_NAME[d.type]} сохранена`)
    if (ok) { setD(null); setText(''); reload() }
  }
  const priceFor = (pid: string) => d && d.type !== 'purchase' ? String(clientPrices.find(x => x.client_id === d.client && x.product_id === pid)?.price ?? '') : ''

  return (
    <>
      <PageHead title="AI-ввод" />
      <Card className="mb-4 space-y-3 p-4">
        <Textarea placeholder="Опишите операцию своими словами…" value={text} onChange={e => setText(e.target.value)} />
        <div className="flex flex-wrap gap-2">{EXAMPLES.map(x => <button key={x} onClick={() => setText(x)} className="rounded-lg border border-line px-3 py-1.5 text-left text-xs text-muted hover:bg-hover">{x}</button>)}</div>
        <Btn variant="primary" onClick={analyze} disabled={busy || !text.trim()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}Разобрать</Btn>
        {!settings.gemini_key && <p className="text-xs text-amber-300">Для работы нужен Gemini API-ключ — добавьте его в «Настройки».</p>}
      </Card>
      {d && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2"><h2 className="font-medium">Проверьте и подтвердите</h2><Badge tone="blue">{TYPE_NAME[d.type]}</Badge></div>
          {d.question && <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Нужно уточнение: {d.question}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Тип"><Select value={d.type} onChange={e => setD({ ...d, type: e.target.value as Draft['type'] })}><option value="sale">Продажа</option><option value="purchase">Закупка</option><option value="offer">Оффер</option></Select></Field>
            {d.type !== 'offer' && <Field label="Дата"><Input type="date" value={d.date} onChange={e => setD({ ...d, date: e.target.value })} /></Field>}
            {d.type !== 'purchase' && <Field label="Клиент"><Select value={d.client} onChange={e => setD({ ...d, client: e.target.value })}>
              <option value="">— выберите —</option>{d.newClient && <option value="__new__">+ Создать клиента «{d.newClient}»</option>}{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
            {d.client === '__new__' && <Field label="Имя нового клиента"><Input value={d.newClient} onChange={e => setD({ ...d, newClient: e.target.value })} /></Field>}
            {d.type === 'purchase' && <Field label="Курс EUR/UAH"><Input inputMode="decimal" value={d.rate} onChange={e => setD({ ...d, rate: e.target.value })} /></Field>}
          </div>
          <ItemsEditor items={d.items} onChange={items => setD({ ...d, items })} cur={d.type === 'purchase' ? '€' : '₴'} showStock={d.type === 'sale'} priceFor={priceFor} />
          <Field label="Комментарий"><Input value={d.comment} onChange={e => setD({ ...d, comment: e.target.value })} /></Field>
          <div className="flex gap-2"><Btn variant="primary" onClick={confirm}>Подтвердить и сохранить</Btn><Btn onClick={() => setD(null)}>Отмена</Btn></div>
          <p className="text-xs text-muted">Ничего не записано, пока вы не подтвердите. {d.type === 'sale' && 'Продажа спишет товар со склада.'}{d.type === 'purchase' && 'Закупка создаст новые партии и увеличит остатки.'}</p>
        </Card>
      )}
    </>
  )
}
