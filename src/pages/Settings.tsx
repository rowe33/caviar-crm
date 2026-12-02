import { useRef, useState } from 'react'
import { Download, Upload, LogOut, AlertTriangle } from 'lucide-react'
import { supabase, rpc, run, fetchAll, BACKUP_TABLES, isNum, today, notify } from '../lib'
import { useData } from '../data'
import { Btn, Card, Field, Input, Confirm, PageHead } from '../ui'

export default function SettingsPage() {
  const { settings, saveSetting, reload } = useData()
  const [rate, setRate] = useState(settings.eur_rate ?? '')
  const [key, setKey] = useState(settings.gemini_key ?? '')
  const [model, setModel] = useState(settings.gemini_model ?? 'gemini-2.5-flash')
  const [idle, setIdle] = useState(settings.idle_min ?? '15')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pending, setPending] = useState<unknown>(null)
  const file = useRef<HTMLInputElement>(null)

  async function changePw() {
    if (pw.length < 8) return void run(async () => { throw new Error('Пароль — минимум 8 символов') })
    if (pw !== pw2) return void run(async () => { throw new Error('Пароли не совпадают') })
    const ok = await run(async () => { const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw error }, 'Пароль изменён')
    if (ok) { setPw(''); setPw2('') }
  }
  async function exportAll() {
    await run(async () => {
      const out: Record<string, unknown> = { version: 1, exported_at: new Date().toISOString() }
      for (const t of BACKUP_TABLES) out[t] = await fetchAll(t)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }))
      a.download = `caviar-crm-backup-${today()}.json`; a.click(); URL.revokeObjectURL(a.href)
    }, 'Резервная копия скачана')
  }
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const fl = e.target.files?.[0]; e.target.value = ''
    if (!fl) return
    try {
      const j = JSON.parse(await fl.text())
      if (!j || typeof j !== 'object' || !Array.isArray(j.products) || !Array.isArray(j.sales)) throw new Error()
      setPending(j)
    } catch { notify('Файл не похож на резервную копию Икра CRM', 'err') }
  }
  const num = (s: string) => /^\d+$/.test(s) && Number(s) > 0

  return (
    <>
      <PageHead title="Настройки" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <h2 className="font-medium">Общие</h2>
          <Field label="Курс EUR/UAH по умолчанию (подставляется в новые закупки)"><Input inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} /></Field>
          <Field label="Автоблокировка после бездействия, минут"><Input inputMode="numeric" value={idle} onChange={e => setIdle(e.target.value)} /></Field>
          <Btn variant="primary" onClick={async () => {
            if (!isNum(rate) || !num(idle)) return void run(async () => { throw new Error('Проверьте курс и время блокировки') })
            await saveSetting('eur_rate', rate.replace(',', '.')); await saveSetting('idle_min', idle)
          }}>Сохранить</Btn>
        </Card>
        <Card className="space-y-3 p-4">
          <h2 className="font-medium">Gemini API</h2>
          <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200"><AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>Ключ хранится в вашей базе Supabase и используется прямо из браузера, поэтому он не конфиденциален: любой, у кого есть доступ к вашему устройству или сессии, может его увидеть. Создайте отдельный ключ в Google AI Studio и ограничьте его квотой.</span></div>
          <Field label="API-ключ"><Input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} /></Field>
          <Field label="Модель"><Input value={model} onChange={e => setModel(e.target.value)} /></Field>
          <Btn variant="primary" onClick={async () => { await saveSetting('gemini_key', key.trim()); await saveSetting('gemini_model', model.trim() || 'gemini-2.5-flash') }}>Сохранить</Btn>
        </Card>
        <Card className="space-y-3 p-4">
          <h2 className="font-medium">Сменить пароль</h2>
          <Field label="Новый пароль"><Input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /></Field>
          <Field label="Повторите пароль"><Input type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} /></Field>
          <Btn variant="primary" onClick={changePw}>Изменить пароль</Btn>
        </Card>
        <Card className="space-y-3 p-4">
          <h2 className="font-medium">Резервная копия</h2>
          <p className="text-sm text-muted">Экспорт сохраняет все данные в JSON (без пароля и ключа Gemini). Импорт полностью заменяет текущие данные содержимым файла.</p>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={exportAll}><Download size={16} />Экспорт</Btn>
            <Btn onClick={() => file.current?.click()}><Upload size={16} />Импорт</Btn>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={pick} />
          </div>
        </Card>
        <Card className="p-4 lg:col-span-2"><Btn onClick={() => supabase.auth.signOut()}><LogOut size={16} />Выйти</Btn></Card>
      </div>
      <Confirm open={!!pending} yes="Заменить данные" text="Все текущие данные (товары, закупки, продажи, клиенты, офферы, расходы) будут удалены и заменены данными из файла. Сначала скачайте экспорт текущих данных, если они нужны." onNo={() => setPending(null)}
        onYes={async () => { const ok = await run(() => rpc('import_backup', { p: pending }), 'Данные импортированы'); setPending(null); if (ok) reload() }} />
    </>
  )
}
