import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search, X, RefreshCw, Users, GraduationCap, ChevronRight,
  Mail, Phone, CreditCard, Clock, Layers,
  ArrowUpRight,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { supabase } from '@/lib/supabase'
import { useLeads } from '@/hooks/useLeads'
import { useContactStagesBatch } from '@/hooks/useContactStage'
import { contactKey } from '@/lib/contactKey'
import { customerKeySet, groupLeadsByContact } from '@/lib/customer'
import type { ContactGroup } from '@/lib/customer'
import Etiqueta from '@/components/ui/Etiqueta'
import type { Lead } from '@/lib/types'
import { STAGES } from '@/lib/stageConfig'
import { TZ } from '@/lib/timezone'
import {
  BG_CARD, BG_PAGE, BORDER, INK_FAINT, INK_MUTE, INK_SUB,
  TEXTO, LARANJA, LARANJA_SUAVE, LARANJA_TEXTO, ERRO,
} from '@/lib/theme'

// ── Types ─────────────────────────────────────────────────────

type FichaTab  = 'all' | 'com' | 'sem'
type PayFilter = 'all' | 'confirmed' | 'pending' | 'none'

/** Só o que a Central precisa de um aluno: a que inscrição a ficha está ligada. */
interface StudentLink { id: string; lead_id: string; status: string }

// ── Helpers ───────────────────────────────────────────────────

function displayName(lead: Lead): string {
  if (lead.name) return lead.name
  const a = lead.answers ?? {}
  return a['name'] ?? a['nome'] ?? a['full_name'] ?? ''
}

function initials(name: string): string {
  const p = name.trim().split(/\s+/)
  return (p[0][0] + (p[1]?.[0] ?? '')).toUpperCase()
}

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60)  return 'agora'
  const m = Math.floor(s / 60)
  if (m < 60)  return `${m}m atrás`
  const h = Math.floor(m / 60)
  if (h < 24)  return `${h}h atrás`
  const d = Math.floor(h / 24)
  if (d < 30)  return `${d}d atrás`
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: 'short' }).format(new Date(iso))
}

const PAY_CONFIG = {
  confirmed: { label: 'Pago',      color: '#34D399', icon: CreditCard },
  pending:   { label: 'Pendente',  color: '#FCD34D', icon: Clock       },
  none:      { label: '',          color: '',        icon: null         },
}

// ── Data hooks ────────────────────────────────────────────────

/**
 * Fichas de aluno ligadas a uma inscrição (`students.lead_id`, desde a Fase 0).
 *
 * A versão anterior pedia as colunas `name` e `enrollment_date`, que não existem
 * em `students` (são `student_name` e `start_date`): o banco respondia 42703 e o
 * código ignorava o erro, então a lista vinha sempre vazia e a aba "Alunos" nunca
 * funcionou. Agora pede só o que usa e deixa o erro aparecer.
 */
function useStudentLinks() {
  return useQuery({
    queryKey: ['student-lead-links'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('id, lead_id, status')
        .not('lead_id', 'is', null)
        .limit(5000)
      if (error) throw error
      return (data ?? []) as StudentLink[]
    },
    staleTime: 60_000,
  })
}

// ── Person row component ──────────────────────────────────────

function PersonRow({
  group, stage, hasFicha,
}: {
  group: ContactGroup
  stage: string | null
  hasFicha: boolean
}) {
  // A linha mostra a inscrição mais recente; o perfil dela já reúne as outras.
  const lead = group.primary
  const name = displayName(lead) || lead.email || 'Anônimo'
  const ini  = initials(name)
  const stageInfo = STAGES.find(s => s.value === stage)
  const pay = lead.payment_status && lead.payment_status !== 'none' ? PAY_CONFIG[lead.payment_status] : null

  return (
    <Link
      to={`/admin/leads/${lead.id}`}
      className="group flex items-center gap-4 px-4 py-3 transition-all duration-150 hover:bg-white/[0.025]"
      style={{ borderBottom: `1px solid rgba(var(--tint), 0.04)` }}
    >
      {/* Avatar */}
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0"
        style={{ background: LARANJA_SUAVE, color: LARANJA_TEXTO }}
      >
        {ini}
      </div>

      {/* Main info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[13px] font-medium text-[#DADCE6] truncate">{name}</span>
          {group.leads.length > 1 && (
            <Etiqueta variante="info" icone={Layers}>{group.leads.length} inscrições</Etiqueta>
          )}
          {pay && (
            <span
              className="flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0"
              style={{ background: `${pay.color}18`, color: pay.color }}
            >
              {pay.icon && <pay.icon className="w-2.5 h-2.5" />}
              {pay.label}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px]" style={{ color: INK_MUTE }}>
          {lead.email && <span className="flex items-center gap-1 truncate"><Mail className="w-2.5 h-2.5 shrink-0" />{lead.email}</span>}
          {lead.phone && <span className="flex items-center gap-1 shrink-0"><Phone className="w-2.5 h-2.5" />{lead.phone}</span>}
          {lead.product_name && <span className="truncate">{lead.product_name}</span>}
        </div>
      </div>

      {/* Ficha de aluno + estágio. "Sem ficha" é a pendência da secretaria. */}
      <div className="shrink-0 flex flex-col items-end gap-1.5">
        {hasFicha
          ? <Etiqueta variante="ok" icone={GraduationCap}>Aluno</Etiqueta>
          : <Etiqueta variante="atencao" icone={Clock}>Sem ficha</Etiqueta>}
        {stageInfo && (
          <span className="text-[13px] font-medium" style={{ color: stageInfo.color }}>
            {stageInfo.label}
          </span>
        )}
      </div>

      {/* Cadastro */}
      <div className="shrink-0 text-right hidden sm:block" style={{ minWidth: 52 }}>
        <p className="text-[13px] tabular-nums" style={{ color: INK_MUTE }}>
          {timeAgo(lead.created_at)}
        </p>
      </div>

      <ChevronRight className="w-3.5 h-3.5 text-ink-ghost group-hover:text-ink-mute transition-colors shrink-0" />
    </Link>
  )
}

// ── Empty state ───────────────────────────────────────────────

function EmptyState({ query, semClientes }: { query: string; semClientes: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-center px-6">
      <Users className="w-10 h-10 text-ink-ghost" />
      <p className="text-[15px] text-ink-sub">
        {query
          ? `Nenhum resultado para "${query}"`
          : semClientes ? 'Nenhum cliente ainda' : 'Nenhum cliente nesta aba'}
      </p>
      {semClientes && !query && (
        <p className="text-[13px] text-ink-faint">Quando um lead fechar ou pagar, ele aparece aqui.</p>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────

export default function PessoasPage() {
  const [query,      setQuery]      = useState('')
  const [fichaTab,   setFichaTab]   = useState<FichaTab>('all')
  const [payFilter,  setPayFilter]  = useState<PayFilter>('all')

  const { data: leads = [], isLoading: leadsLoading, refetch: refetchLeads } = useLeads()
  const { data: links = [], isLoading: linksLoading, isError: linksError, refetch: refetchLinks } = useStudentLinks()

  // A chave sai de contactKey() (e-mail em minúsculas): é assim que o estágio é
  // gravado. A montagem à mão que existia aqui (`email ?? phone ?? id`) nunca
  // achava o estágio de quem tem letra maiúscula no e-mail.
  const allKeys = useMemo(() => leads.map(l => contactKey(l)), [leads])
  const {
    data: stagesData = {}, isLoading: stagesLoading, isError: stagesError, refetch: refetchStages,
  } = useContactStagesBatch(allKeys)

  // Cliente = fechou ou pagou (OS-026). É a mesma regra que tira essa pessoa do
  // Leads CRM (src/lib/customer.ts), então ela nunca aparece nas duas telas.
  // Uma linha por PESSOA: quem se inscreveu duas vezes não vira dois clientes.
  const customers = useMemo(() => {
    const keys = customerKeySet(leads, stagesData)
    return groupLeadsByContact(leads.filter(l => keys.has(contactKey(l))))
  }, [leads, stagesData])

  // A pessoa tem ficha quando alguma inscrição dela é a `lead_id` de um aluno.
  const keysWithFicha = useMemo(() => {
    const keyByLeadId = new Map(leads.map(l => [l.id, contactKey(l)] as const))
    const keys = new Set<string>()
    for (const link of links) {
      const key = keyByLeadId.get(link.lead_id)
      if (key) keys.add(key)
    }
    return keys
  }, [leads, links])

  // Filter + search
  const filtered = useMemo(() => {
    let list = customers

    if (fichaTab !== 'all') {
      list = list.filter(g => keysWithFicha.has(g.key) === (fichaTab === 'com'))
    }

    if (payFilter !== 'all') {
      list = list.filter(g => g.leads.some(l => (l.payment_status ?? 'none') === payFilter))
    }

    if (query.trim()) {
      const q = query.toLowerCase()
      list = list.filter(g => g.leads.some(l => (
        displayName(l).toLowerCase().includes(q) ||
        (l.email ?? '').toLowerCase().includes(q) ||
        (l.phone ?? '').includes(q) ||
        (l.product_name ?? '').toLowerCase().includes(q)
      )))
    }

    return list
  }, [customers, keysWithFicha, fichaTab, payFilter, query])

  const counts = useMemo(() => {
    const com = customers.filter(g => keysWithFicha.has(g.key)).length
    return { total: customers.length, com, sem: customers.length - com }
  }, [customers, keysWithFicha])

  const loading = leadsLoading || linksLoading || stagesLoading

  function refresh() { refetchLeads(); refetchLinks(); refetchStages() }

  const FICHA_TABS: { id: FichaTab; label: string; count: number }[] = [
    { id: 'all', label: 'Todos',              count: counts.total },
    { id: 'com', label: 'Com ficha de aluno', count: counts.com   },
    { id: 'sem', label: 'Sem ficha de aluno', count: counts.sem   },
  ]

  return (
    <div className="flex flex-col min-h-full" style={{ background: BG_PAGE }}>
      <div className="max-w-5xl w-full mx-auto px-6 py-8 flex flex-col gap-6">

        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[18px] font-bold text-[#DADCE6] tracking-tight">Central de Clientes</h1>
            <p className="text-[13px] mt-0.5" style={{ color: INK_MUTE }}>
              Quem fechou ou comprou. Quem ainda não fechou está no Leads CRM
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={refresh}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all cursor-pointer"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}`, color: INK_SUB }}
            >
              <RefreshCw className={cn('w-3 h-3', loading && 'animate-spin')} />
              Atualizar
            </button>
          </div>
        </div>

        {/* ── KPI row ── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'Clientes',           value: counts.total, icon: Users          },
            { label: 'Com ficha de aluno', value: counts.com,   icon: GraduationCap  },
            { label: 'Sem ficha de aluno', value: counts.sem,   icon: Clock          },
          ].map(item => (
            <div
              key={item.label}
              className="p-4 rounded-xl flex flex-col gap-2.5"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-ink-faint">{item.label}</span>
                <div
                  className="w-7 h-7 rounded-md flex items-center justify-center"
                  style={{ background: LARANJA_SUAVE }}
                >
                  <item.icon className="w-3.5 h-3.5" style={{ color: LARANJA_TEXTO }} />
                </div>
              </div>
              <p className="text-[24px] font-bold tabular-nums leading-none"
                style={{ color: loading ? INK_FAINT : TEXTO }}>
                {loading ? '—' : item.value}
              </p>
            </div>
          ))}
        </div>

        {/* ── Filters ── */}
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
        >
          {/* Search + refresh row */}
          <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: `1px solid rgba(var(--tint), 0.05)` }}>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: INK_MUTE }} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar por nome, email, telefone ou produto…"
                className="w-full pl-8 pr-8 py-1.5 rounded-lg text-[12.5px] outline-none transition-all"
                style={{
                  background: BG_PAGE,
                  border: '1px solid rgba(var(--tint), 0.06)',
                  color: '#DADCE6',
                }}
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3 h-3" style={{ color: INK_MUTE }} />
                </button>
              )}
            </div>

            {/* Payment filter */}
            <div className="flex items-center gap-1 shrink-0">
              {([ ['all','Todos'], ['confirmed','Pago'], ['pending','Pendente'] ] as const).map(([id, lbl]) => (
                <button
                  key={id}
                  onClick={() => setPayFilter(id)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer"
                  style={payFilter === id
                    ? { background: 'rgba(var(--tint), 0.08)', color: '#DADCE6' }
                    : { color: INK_MUTE }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Abas: por ficha de aluno. "Sem ficha" é a lista de ação da secretaria. */}
          <div className="flex items-center gap-0 px-4 py-0 overflow-x-auto" style={{ borderBottom: `1px solid rgba(var(--tint), 0.04)` }}>
            {FICHA_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setFichaTab(tab.id)}
                className="flex items-center gap-2 px-3 py-3 text-[13px] font-medium transition-all relative cursor-pointer whitespace-nowrap"
                style={{ color: fichaTab === tab.id ? LARANJA_TEXTO : INK_SUB }}
              >
                <span>{tab.label}</span>
                <span
                  className="text-[13px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                  style={{
                    background: fichaTab === tab.id ? LARANJA_SUAVE : 'rgba(var(--tint), 0.04)',
                    color:      fichaTab === tab.id ? LARANJA_TEXTO : INK_FAINT,
                  }}
                >
                  {loading ? '…' : tab.count}
                </span>
                {fichaTab === tab.id && (
                  <span
                    className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full"
                    style={{ background: LARANJA }}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Falha de leitura: melhor avisar do que mostrar uma lista incompleta como se fosse a certa */}
          {(stagesError || linksError) && (
            <p className="px-4 py-3 text-[13px]" style={{ color: ERRO, borderBottom: `1px solid ${BORDER}` }}>
              {stagesError
                ? 'Não foi possível carregar os estágios: sem eles a Central não sabe quem fechou.'
                : 'Não foi possível ler as fichas de aluno: as abas "Com ficha" e "Sem ficha" podem estar incompletas.'}
            </p>
          )}

          {/* Results */}
          {loading ? (
            <div className="flex flex-col">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-3"
                  style={{ borderBottom: '1px solid rgba(var(--tint), 0.03)' }}>
                  <div className="w-8 h-8 rounded-full animate-pulse" style={{ background: 'rgba(var(--tint), 0.04)' }} />
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="h-3 w-32 rounded animate-pulse" style={{ background: 'rgba(var(--tint), 0.05)' }} />
                    <div className="h-2 w-48 rounded animate-pulse" style={{ background: 'rgba(var(--tint), 0.03)' }} />
                  </div>
                  <div className="h-5 w-12 rounded-full animate-pulse" style={{ background: 'rgba(var(--tint), 0.04)' }} />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState query={query} semClientes={customers.length === 0} />
          ) : (
            <div>
              {/* Count bar */}
              <div className="px-4 py-2 flex items-center justify-between"
                style={{ borderBottom: '1px solid rgba(var(--tint), 0.03)' }}>
                <span className="text-[11px]" style={{ color: INK_FAINT }}>
                  {filtered.length} cliente{filtered.length !== 1 ? 's' : ''}
                </span>
              </div>
              {filtered.map(group => (
                <PersonRow
                  key={group.key}
                  group={group}
                  stage={stagesData[group.key]?.stage ?? null}
                  hasFicha={keysWithFicha.has(group.key)}
                />
              ))}
            </div>
          )}
        </div>

        {/* ── Quick links ── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { to: '/admin/leads',    label: 'Leads CRM',       sub: 'Kanban e pipeline completo',  color: '#60A5FA' },
            { to: '/admin/alunos',   label: 'Gerenciar Alunos', sub: 'Turmas, matrículas, status',  color: '#34D399' },
            { to: '/admin/acessos',  label: 'Acessos',          sub: 'Quem tem acesso a cada curso', color: '#9474FF' },
          ].map(item => (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="w-2 h-2 rounded-full shrink-0" style={{ background: item.color }} />
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-semibold text-[#DADCE6] truncate">{item.label}</p>
                <p className="text-[11px] mt-0.5" style={{ color: INK_MUTE }}>{item.sub}</p>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-ink-ghost group-hover:text-ink-mute transition-colors" />
            </Link>
          ))}
        </div>

      </div>
    </div>
  )
}
