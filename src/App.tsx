import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LayoutDashboard, Package, ShoppingCart, Users, FileText, Truck, Wallet, Sparkles, Settings as Cog, Menu, X, Cloud, CloudOff, RefreshCw, AlertTriangle, Lock, type LucideIcon } from 'lucide-react'
import clsx from 'clsx'
import { supabase, configured, OWNER_EMAIL } from './lib'
import { DataProvider, useData } from './data'
import { Btn, Input, Toasts, Card } from './ui'
import Dashboard from './pages/Dashboard'
import Stock from './pages/Stock'
import Sales from './pages/Sales'
import Clients from './pages/Clients'
import Offers from './pages/Offers'
import Purchases from './pages/Purchases'
import Finance from './pages/Finance'
import Assistant from './pages/Assistant'
import SettingsPage from './pages/Settings'

const NAV: [string, string, LucideIcon][] = [
  ['dashboard', 'Дашборд', LayoutDashboard], ['stock', 'Склад', Package], ['sales', 'Продажи', ShoppingCart],
  ['clients', 'Клиенты', Users], ['offers', 'Офферы', FileText], ['purchases', 'Закупки', Truck],
  ['finance', 'Финансы', Wallet], ['assistant', 'AI-ввод', Sparkles], ['settings', 'Настройки', Cog]
]

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!configured) return <Center><Card className="max-w-md p-5 text-sm"><h1 className="mb-2 text-lg font-semibold">Supabase не настроен</h1><p className="text-muted">Задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY (см. README) и пересоберите проект.</p></Card></Center>
  if (session === undefined) return <Center><RefreshCw className="animate-spin text-muted" /></Center>
  if (!session) return <><Login /><Toasts /></>
  return <DataProvider><Shell /><Toasts /></DataProvider>
}

const Center = ({ children }: { children: React.ReactNode }) => <div className="flex min-h-screen items-center justify-center p-4">{children}</div>

function Login() {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email: OWNER_EMAIL, password: pw })
    if (error) setErr(!navigator.onLine ? 'Нет соединения с интернетом' : /invalid/i.test(error.message) ? 'Неверный пароль' : error.message)
    setBusy(false)
  }
  return (
    <Center>
      <form onSubmit={submit} className="w-full max-w-xs space-y-3">
        <div className="mb-2 flex items-center gap-2 text-lg font-semibold"><Lock size={20} className="text-accent" />Икра CRM</div>
        <Input type="password" autoFocus autoComplete="current-password" placeholder="Пароль" value={pw} onChange={e => setPw(e.target.value)} />
        {err && <p className="text-sm text-red-300">{err}</p>}
        <Btn type="submit" variant="primary" className="w-full" disabled={busy || !pw}>{busy ? 'Вход…' : 'Войти'}</Btn>
      </form>
    </Center>
  )
}

function SyncBadge() {
  const { status } = useData()
  const m = {
    loading: [RefreshCw, 'Синхронизация…', 'text-muted animate-spin'], synced: [Cloud, 'Синхронизировано', 'text-emerald-400'],
    offline: [CloudOff, 'Нет сети', 'text-amber-400'], error: [AlertTriangle, 'Ошибка', 'text-red-400']
  } as const
  const [Icon, label, cls] = m[status]
  return <div className="flex items-center gap-1.5 text-xs text-muted"><Icon size={14} className={cls} /><span className="hidden sm:inline">{label}</span></div>
}

function Shell() {
  const { settings, ready } = useData()
  const [page, setPage] = useState(() => location.hash.slice(1) || 'dashboard')
  const [open, setOpen] = useState(false)
  const last = useRef(Date.now())
  const idleMin = Number(settings.idle_min) || 15

  useEffect(() => {
    const f = () => setPage(location.hash.slice(1) || 'dashboard')
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f)
  }, [])
  // автоблокировка при бездействии
  useEffect(() => {
    const bump = () => { last.current = Date.now() }
    const ev = ['mousemove', 'keydown', 'touchstart', 'click', 'scroll']
    ev.forEach(e => window.addEventListener(e, bump, { passive: true }))
    const t = setInterval(() => { if (Date.now() - last.current > idleMin * 60000) supabase.auth.signOut() }, 15000)
    return () => { ev.forEach(e => window.removeEventListener(e, bump)); clearInterval(t) }
  }, [idleMin])

  const go = (p: string) => { location.hash = p; setPage(p); setOpen(false) }
  const nav = (
    <nav className="flex flex-col gap-1">
      {NAV.map(([id, label, Icon]) => (
        <button key={id} onClick={() => go(id)} className={clsx('flex h-11 items-center gap-3 rounded-lg px-3 text-sm lg:h-10', page === id ? 'bg-hover font-medium' : 'text-muted hover:bg-hover hover:text-ink')}><Icon size={18} />{label}</button>
      ))}
    </nav>
  )
  const title = NAV.find(n => n[0] === page)?.[1] ?? ''
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line p-3 lg:flex">
        <div className="mb-4 px-3 pt-2 font-semibold">Икра CRM</div>{nav}
        <Btn variant="ghost" className="mt-auto justify-start text-muted" onClick={() => supabase.auth.signOut()}><Lock size={16} />Выйти</Btn>
      </aside>
      {open && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)}>
        <aside className="flex h-full w-72 flex-col bg-bg p-3" onClick={e => e.stopPropagation()}>
          <div className="mb-3 flex items-center justify-between px-3 pt-2 font-semibold">Икра CRM<button aria-label="Закрыть" onClick={() => setOpen(false)}><X size={20} /></button></div>{nav}
          <Btn variant="ghost" className="mt-auto justify-start text-muted" onClick={() => supabase.auth.signOut()}><Lock size={16} />Выйти</Btn>
        </aside>
      </div>}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur">
          <button aria-label="Меню" className="-ml-2 rounded-md p-2 hover:bg-hover lg:hidden" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <span className="font-medium lg:hidden">{title}</span><div className="flex-1" /><SyncBadge />
        </header>
        <main className="mx-auto max-w-[1400px] p-4 lg:p-6">
          {!ready ? <div className="py-20 text-center text-muted">Загрузка…</div> :
            page === 'stock' ? <Stock /> : page === 'sales' ? <Sales /> : page === 'clients' ? <Clients /> :
            page === 'offers' ? <Offers /> : page === 'purchases' ? <Purchases /> : page === 'finance' ? <Finance /> :
            page === 'assistant' ? <Assistant /> : page === 'settings' ? <SettingsPage /> : <Dashboard />}
        </main>
      </div>
    </div>
  )
}
