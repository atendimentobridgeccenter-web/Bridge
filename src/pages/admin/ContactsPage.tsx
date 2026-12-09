import Botao from '@/components/ui/Botao'
import Cabecalho from '@/components/ui/Cabecalho'
import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search, X, ChevronDown, RefreshCw,
  Mail, Phone, Package, Eye,
  CheckCircle2, XCircle, ArrowUpDown,
  GraduationCap, ChevronLeft, ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { contactKey } from '@/lib/contactKey'
import { supabase } from '@/lib/supabase'
import { useLeads, useProductsForFilter } from '@/hooks/useLeads'
import { useContactStagesBatch } from '@/hooks/useContactStage'
import type { ContactStageRow } from '@/hooks/useContactStage'
import { STAGES } from '@/lib/stageConfig'
import type { Stage } from '@/lib/stageConfig'
import StageSelector from '@/components/StageSelector'
import type { Lead } from '@/lib/types'
import { BG_CARD, BG_CARD2, BG_DROP, BG_PAGE, BORDER } from '@/lib/theme'
import { TZ } from '@/lib/timezone'

const CONTACTS_PER_PAGE = 50

// ── Helpers ───────────────────────────────────────────────────

function fmtDateShort(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ,
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(new Date(iso))
}

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60)  return 'agora'
  const m = Math.floor(s / 60)
  if (m < 60)  return `${m}m atrás`
  const h = Math.floor(m / 60)
  if (h < 24)  return `${h}h atrás`
  return `${Math.floor(h / 24)}d atrás`
}

function displayName(lead: Lead) {
  if (lead.name) return lead.name
  const a = lead.answers ?? {}
  return a['name'] ?? a['nome'] ?? a['full_name'] ?? ''
}

const PRODUCT_COLORS = [
  { bg: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)',  text: 'var(--laranja-acao)', border: 'color-mix(in srgb, var(--laranja-acao) 25%, transparent)'   },
  { bg: 'color-mix(in srgb, var(--info) 10%, transparent)', text: 'var(--info)', border: 'color-mix(in srgb, var(--info) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--cat-roxo) 10%, transparent)',text: 'var(--cat-roxo)', border: 'color-mix(in srgb, var(--cat-roxo) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--ok) 10%, transparent)', text: 'var(--ok)', border: 'color-mix(in srgb, var(--ok) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--atencao) 10%, transparent)', text: 'var(--atencao)', border: 'color-mix(in srgb, var(--atencao) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--cat-rosa) 10%, transparent)',text: 'var(--cat-rosa)', border: 'color-mix(in srgb, var(--cat-rosa) 25%, transparent)' },
]

function productColor(name: string | null | undefined) {
  if (!name) return PRODUCT_COLORS[0]
  return PRODUCT_COLORS[name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % PRODUCT_COLORS.length]
}

// ── Contact shape ─────────────────────────────────────────────

interface Contact {
  key:           string
  primaryLeadId: string       // ID do lead mais recente (para abrir perfil)
  name:          string
  email:         string | null
  phone:         string | null
  interactions:  number
  productNames:  string[]     // nomes únicos dos produtos
  productIds:    string[]
  lastSeen:      string
  firstSeen:     string
  qualifiedCount:number
  totalCount:    number
}

function buildContacts(leads: Lead[]): Contact[] {
  const map = new Map<string, Contact>()

  // Sort newest first so primaryLeadId = most recent
  const sorted = [...leads].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )

  for (const lead of sorted) {
    const key = contactKey(lead)
    const name = displayName(lead)

    if (!map.has(key)) {
      map.set(key, {
        key,
        primaryLeadId: lead.id,
        name:          name || '',
        email:         lead.email,
        phone:         lead.phone,
        interactions:  0,
        productNames:  [],
        productIds:    [],
        lastSeen:      lead.created_at,
        firstSeen:     lead.created_at,
        qualifiedCount:0,
        totalCount:    0,
      })
    }

    const c = map.get(key)!
    c.interactions++
    c.totalCount++
    if (lead.qualified) c.qualifiedCount++

    // Prefer non-empty name
    if (!c.name && name) c.name = name
    // Prefer email if we only had phone
    if (!c.email && lead.email) c.email = lead.email
    // Prefer phone if we only had email
    if (!c.phone && lead.phone) c.phone = lead.phone

    // Track unique products
    const pname = (lead as unknown as { product_name?: string | null }).product_name
    const pid   = lead.product_id
    if (pid && !c.productIds.includes(pid)) {
      c.productIds.push(pid)
      if (pname) c.productNames.push(pname)
    }

    // lastSeen = most recent (sorted desc, first entry per key is most recent)
    if (new Date(lead.created_at) > new Date(c.lastSeen)) c.lastSeen = lead.created_at
    if (new Date(lead.created_at) < new Date(c.firstSeen)) c.firstSeen = lead.created_at
  }

  return Array.from(map.values())
}

// ── Sort + filter dropdown ────────────────────────────────────

type SortKey = 'lastSeen' | 'firstSeen' | 'interactions' | 'name'

function SortDropdown({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  const [open, setOpen] = useState(false)
  const opts: { value: SortKey; label: string }[] = [
    { value: 'lastSeen',      label: 'Último contato' },
    { value: 'firstSeen',     label: 'Primeiro contato' },
    { value: 'interactions',  label: 'Mais interações' },
    { value: 'name',          label: 'Nome A→Z' },
  ]
  const current = opts.find(o => o.value === value)
  return (
    <div className="relative">
      <button onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] transition-all whitespace-nowrap"
        style={{ background: BG_CARD, border: `1px solid ${BORDER}`, color: 'var(--texto-sub)' }}>
        <ArrowUpDown className="w-3.5 h-3.5 text-ink-faint" />
        {current?.label}
        <ChevronDown className={cn('w-3.5 h-3.5 text-ink-faint transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1.5 rounded-xl z-50 py-1.5 min-w-[180px]"
          style={{ background: BG_DROP, border: `1px solid ${BORDER}`, boxShadow: '0 20px 48px rgba(0,0,0,0.55)' }}>
          {opts.map(o => (
            <button key={o.value} onClick={() => { onChange(o.value); setOpen(false) }}
              className={cn('w-full flex items-center px-4 py-2 text-[13px] text-left transition-colors',
                o.value === value ? 'text-[var(--laranja-texto)]' : 'text-ink-sub hover:text-ink hover:bg-tint/4')}>
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Contact table row ─────────────────────────────────────────

function ContactRow({
  contact, onView, currentStage, isStudent,
}: {
  contact:      Contact
  onView:       () => void
  currentStage: ContactStageRow | null | undefined
  isStudent:    boolean
}) {
  const initials = contact.name
    ? contact.name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
    : (contact.email?.[0] ?? contact.phone?.[0] ?? '?').toUpperCase()

  const isAlwaysQualified = contact.qualifiedCount === contact.totalCount
  const neverQualified    = contact.qualifiedCount === 0

  return (
    <tr
      className="group border-b transition-colors duration-100 cursor-pointer"
      style={{ borderColor: 'rgba(var(--tint), 0.04)' }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = BG_CARD2 }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}
      onClick={onView}
    >
      {/* Nome */}
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-bold shrink-0"
            style={{ background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)', color: 'var(--laranja-texto)' }}>
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink truncate">
              {contact.name || <span className="text-ink-mute font-normal">—</span>}
            </p>
            {isStudent && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[13px] font-semibold mt-0.5"
                style={{ background: 'color-mix(in srgb, var(--ok) 10%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 20%, transparent)' }}>
                <GraduationCap className="w-2.5 h-2.5" /> Aluno
              </span>
            )}
          </div>
        </div>
      </td>

      {/* Email */}
      <td className="px-5 py-3.5">
        <span className="flex items-center gap-1.5 text-[13px] text-ink-sub truncate max-w-[180px]">
          {contact.email
            ? <><Mail className="w-3 h-3 shrink-0 text-ink-faint" />{contact.email}</>
            : <span className="text-ink-faint">—</span>}
        </span>
      </td>

      {/* Telefone */}
      <td className="px-5 py-3.5">
        <span className="flex items-center gap-1.5 text-[13px] text-ink-sub">
          {contact.phone
            ? <><Phone className="w-3 h-3 shrink-0 text-ink-faint" />{contact.phone}</>
            : <span className="text-ink-faint">—</span>}
        </span>
      </td>

      {/* Produtos */}
      <td className="px-5 py-3.5">
        <div className="flex flex-wrap gap-1">
          {contact.productNames.length === 0
            ? <span className="text-[13px] text-ink-faint">—</span>
            : contact.productNames.slice(0, 2).map(name => {
                const c = productColor(name)
                return (
                  <span key={name}
                    className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-semibold whitespace-nowrap"
                    style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}>
                    {name}
                  </span>
                )
              })
          }
          {contact.productNames.length > 2 && (
            <span className="text-[13px] text-ink-faint self-center">
              +{contact.productNames.length - 2}
            </span>
          )}
        </div>
      </td>

      {/* Interações */}
      <td className="px-5 py-3.5 text-center">
        <span className="text-[13px] font-semibold text-ink">{contact.interactions}</span>
      </td>

      {/* Status */}
      <td className="px-5 py-3.5">
        {isAlwaysQualified ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[13px] font-medium"
            style={{ background: 'color-mix(in srgb, var(--ok) 8%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 15%, transparent)' }}>
            <CheckCircle2 className="w-2.5 h-2.5" /> Qualificado
          </span>
        ) : neverQualified ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[13px] font-medium"
            style={{ background: 'color-mix(in srgb, var(--erro) 6%, transparent)', color: 'var(--erro)', border: '1px solid color-mix(in srgb, var(--erro) 12%, transparent)' }}>
            <XCircle className="w-2.5 h-2.5" /> Desqualificado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[13px] font-medium"
            style={{ background: 'color-mix(in srgb, var(--atencao) 8%, transparent)', color: 'var(--atencao)', border: '1px solid color-mix(in srgb, var(--atencao) 15%, transparent)' }}>
            <CheckCircle2 className="w-2.5 h-2.5" /> Parcial
          </span>
        )}
      </td>

      {/* Estágio */}
      <td className="px-5 py-3.5">
        <StageSelector compact contactKey={contact.key} currentStage={currentStage} />
      </td>

      {/* Último contato */}
      <td className="px-5 py-3.5">
        <p className="text-[13px] text-ink-mute">{fmtDateShort(contact.lastSeen)}</p>
        <p className="text-[13px] text-ink-faint mt-0.5">{timeAgo(contact.lastSeen)}</p>
      </td>

      {/* Ação */}
      <td className="px-4 py-3.5" style={{ width: 56 }}>
        <button
          onClick={e => { e.stopPropagation(); onView() }}
          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg transition-all text-ink-mute hover:text-ink hover:bg-tint/6"
          title="Ver perfil"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  )
}

// ── Page ──────────────────────────────────────────────────────

// Student email/phone set for cross-reference
function useStudentContactSet() {
  return useQuery({
    queryKey: ['student-contacts'],
    staleTime: 120_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('students')
        .select('email, phone_responsible, phone_student')
      const set = new Set<string>()
      for (const s of (data ?? [])) {
        if (s.email)              set.add(s.email.toLowerCase())
        if (s.phone_responsible)  set.add(s.phone_responsible)
        if (s.phone_student)      set.add(s.phone_student)
      }
      return set
    },
  })
}

export default function ContactsPage() {
  const navigate = useNavigate()
  const [search,       setSearch]      = useState('')
  const [productId,    setProductId]   = useState('')
  const [sortBy,       setSortBy]      = useState<SortKey>('lastSeen')
  const [onlyQual,     setOnlyQual]    = useState(false)
  const [stageFilter,  setStageFilter] = useState<Stage | 'all'>('all')
  const [page,         setPage]        = useState(1)

  const { data: leads = [], isLoading, isFetching, refetch } = useLeads(productId || null)
  const { data: products = [] } = useProductsForFilter()
  const { data: studentSet }    = useStudentContactSet()

  const contacts = useMemo(() => buildContacts(leads), [leads])

  const contactKeys = useMemo(() => contacts.map(c => c.key), [contacts])
  const { data: stagesMap = {} } = useContactStagesBatch(contactKeys)

  const filtered = useMemo(() => {
    let list = contacts

    if (onlyQual) list = list.filter(c => c.qualifiedCount > 0)

    if (stageFilter !== 'all') {
      list = list.filter(c => (stagesMap[c.key]?.stage ?? 'novo') === stageFilter)
    }

    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(c =>
        c.name.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').includes(q)
      )
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'name')         return a.name.localeCompare(b.name, 'pt-BR')
      if (sortBy === 'interactions') return b.interactions - a.interactions
      if (sortBy === 'firstSeen')    return new Date(a.firstSeen).getTime() - new Date(b.firstSeen).getTime()
      return new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime()
    })
  }, [contacts, search, onlyQual, sortBy, stageFilter, stagesMap])

  // Paginate
  const totalPages = Math.max(1, Math.ceil(filtered.length / CONTACTS_PER_PAGE))
  const safePage   = Math.min(page, totalPages)
  const paginated  = filtered.slice((safePage - 1) * CONTACTS_PER_PAGE, safePage * CONTACTS_PER_PAGE)

  // Reset page on filter change
  useMemo(() => { setPage(1) }, [search, productId, stageFilter, onlyQual]) // eslint-disable-line react-hooks/exhaustive-deps

  const totalInteractions = leads.length
  const qualifiedContacts = contacts.filter(c => c.qualifiedCount > 0).length

  return (
    <div className="flex flex-col h-full overflow-hidden" style={{ background: BG_PAGE }}>
      {/* ── Header ── */}
      <div className="shrink-0 px-6 py-5" style={{ borderBottom: `1px solid ${BORDER}` }}>
        <Cabecalho
          titulo="Contatos"
          descricao={<>
            {contacts.length} contato{contacts.length !== 1 ? 's' : ''} únicos
            · {totalInteractions} interação{totalInteractions !== 1 ? 'ões' : ''} no total
          </>}
          acoes={<>
          {/* Stats chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3 py-1.5 rounded-lg text-[13px]"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <span className="text-ink-mute">Contatos: </span>
              <span className="font-semibold text-ink">{contacts.length}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg text-[13px]"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <span className="text-ink-mute">Qualificados: </span>
              <span className="font-semibold text-[var(--ok)]">{qualifiedContacts}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg text-[13px]"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <span className="text-ink-mute">Interações: </span>
              <span className="font-semibold text-[var(--info)]">{totalInteractions}</span>
            </div>
            <Botao icone aria-label="Atualizar" onClick={() => refetch()} title="Atualizar">
              <RefreshCw className={cn('w-4 h-4', isFetching && 'animate-spin')} />
            </Botao>
          </div>
          </>}
        />

        {/* Filters bar */}
        <div className="flex items-center gap-3 mt-4 flex-wrap">
          {/* Search */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl flex-1 min-w-[200px] max-w-[360px]"
            style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
            <Search className="w-3.5 h-3.5 text-ink-faint shrink-0" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nome, email, telefone…"
              className="flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-faint outline-none"
            />
            {search && (
              <button onClick={() => setSearch('')}>
                <X className="w-3.5 h-3.5 text-ink-faint hover:text-ink-sub" />
              </button>
            )}
          </div>

          {/* Product filter */}
          {products.length > 0 && (
            <div className="relative">
              <select
                value={productId}
                onChange={e => setProductId(e.target.value)}
                className="appearance-none px-3 pr-8 py-2 rounded-xl text-[13px] outline-none cursor-pointer transition-all"
                style={{
                  background: BG_CARD,
                  border: `1px solid ${productId ? 'color-mix(in srgb, var(--laranja-acao) 35%, transparent)' : BORDER}`,
                  color: productId ? 'var(--texto)' : 'var(--texto-mute)',
                }}>
                <option value="">Todos os produtos</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <Package className="w-3 h-3 text-ink-faint absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {/* Qualified toggle */}
          <button
            onClick={() => setOnlyQual(v => !v)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-all',
              onlyQual
                ? 'text-[var(--ok)]'
                : 'text-ink-mute hover:text-ink-sub',
            )}
            style={{
              background: onlyQual ? 'color-mix(in srgb, var(--ok) 8%, transparent)' : BG_CARD,
              border: `1px solid ${onlyQual ? 'color-mix(in srgb, var(--ok) 25%, transparent)' : BORDER}`,
            }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Só qualificados
          </button>

          {/* Sort */}
          <SortDropdown value={sortBy} onChange={setSortBy} />
        </div>

        {/* Stage filter tabs */}
        <div className="flex items-center gap-1 mt-3 flex-wrap">
          <button
            onClick={() => setStageFilter('all')}
            className={cn('px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all',
              stageFilter === 'all' ? 'text-ink' : 'text-ink-mute hover:text-ink-sub')}
            style={{
              background: stageFilter === 'all' ? 'rgba(var(--tint), 0.08)' : 'transparent',
              border: `1px solid ${stageFilter === 'all' ? 'rgba(var(--tint), 0.15)' : 'transparent'}`,
            }}
          >
            Todos
          </button>
          {STAGES.map(s => {
            const active = stageFilter === s.value
            return (
              <button
                key={s.value}
                onClick={() => setStageFilter(active ? 'all' : s.value as Stage)}
                className={cn('px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all')}
                style={{
                  background: active ? s.bg : 'transparent',
                  color:      active ? s.color : 'var(--texto-mute)',
                  border:     `1px solid ${active ? s.border : 'transparent'}`,
                }}
              >
                {s.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Table ── */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-48">
            <RefreshCw className="w-5 h-5 text-ink-faint animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 gap-2">
            <p className="text-[14px] text-ink-faint">
              {search || productId ? 'Nenhum contato encontrado.' : 'Sem contatos ainda.'}
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="sticky top-0 z-10" style={{ background: 'var(--campo)' }}>
              <tr style={{ borderBottom: '1px solid rgba(var(--tint), 0.05)' }}>
                {['Nome', 'E-mail', 'Telefone', 'Produtos', 'Interações', 'Status', 'Estágio', 'Último contato', ''].map((h, i) => (
                  <th key={i}
                    className="text-left px-5 py-3.5 text-[13px] font-semibold"
                    style={{ color: 'var(--texto-mute)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginated.map(contact => {
                const isStud = !!(
                  (contact.email && studentSet?.has(contact.email.toLowerCase())) ||
                  (contact.phone && studentSet?.has(contact.phone))
                )
                return (
                  <ContactRow
                    key={contact.key}
                    contact={contact}
                    currentStage={stagesMap[contact.key] ?? null}
                    isStudent={isStud}
                    onView={() => navigate(`/admin/leads/${contact.primaryLeadId}`)}
                  />
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Footer / Pagination ── */}
      {filtered.length > 0 && (
        <div className="shrink-0 px-5 py-2.5 flex items-center justify-between gap-4"
          style={{ borderTop: `1px solid ${BORDER}` }}>
          <p className="text-[13px] text-ink-faint">
            {(safePage - 1) * CONTACTS_PER_PAGE + 1}–{Math.min(safePage * CONTACTS_PER_PAGE, filtered.length)} de {filtered.length} contato{filtered.length !== 1 ? 's' : ''}
          </p>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-ink hover:bg-tint/6 disabled:opacity-25 disabled:pointer-events-none">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                .reduce<(number | '…')[]>((acc, p, idx, arr) => {
                  if (idx > 0 && (arr[idx - 1] as number) < p - 1) acc.push('…')
                  acc.push(p)
                  return acc
                }, [])
                .map((p, i) =>
                  p === '…'
                    ? <span key={`e${i}`} className="px-1 text-[13px] text-ink-faint">…</span>
                    : <button key={p}
                        onClick={() => setPage(p as number)}
                        className="w-7 h-7 rounded-lg text-[13px] font-medium transition-all"
                        style={safePage === p
                          ? { background: 'color-mix(in srgb, var(--laranja-acao) 20%, transparent)', color: 'var(--laranja-texto)' }
                          : { color: 'var(--texto-mute)' }}>
                        {p}
                      </button>
                )
              }
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-ink hover:bg-tint/6 disabled:opacity-25 disabled:pointer-events-none">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <p className="text-[13px] text-ink-mute">
            {isFetching ? 'Atualizando…' : `${leads.length} entradas`}
          </p>
        </div>
      )}
    </div>
  )
}
