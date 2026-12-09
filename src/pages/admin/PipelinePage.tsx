import Cabecalho from '@/components/ui/Cabecalho'
import { useState, useMemo, useRef, useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Search, X, RefreshCw, CheckCircle2, XCircle,
  GraduationCap, CreditCard, Clock,
  Edit2, Trash2, AlertTriangle, Loader2, ChevronLeft, ChevronRight, Layers, CalendarDays,
} from 'lucide-react'
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin,
  useSensor, useSensors, useDraggable, useDroppable, type DragEndEvent,
} from '@dnd-kit/core'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'
import { contactKey } from '@/lib/contactKey'
import { useLeads, useProductsForFilter, useDeleteLead } from '@/hooks/useLeads'
import { useContactStagesBatch, useUpdateContactStage, type ContactStageRow } from '@/hooks/useContactStage'
import { STAGES, stageOf, type Stage, type StageDef } from '@/lib/stageConfig'
import { groupLeadsByContact, type ContactGroup, type StageLookup } from '@/lib/customer'
import {
  filterGroups, formatCardDate, limitToReveal, stageOfKey, datePreset, distinctValues,
  EMPTY_FILTERS, NONE_VALUE, type PipelineFilters,
} from '@/lib/pipeline'
import FiltrosAvancados, { type FilterField, type FilterOption } from '@/components/pipeline/FiltrosAvancados'
import type { Lead } from '@/lib/types'
import type { FormNode } from '@/components/form-builder/FormBuilder'
import Botao from '@/components/ui/Botao'
import Etiqueta from '@/components/ui/Etiqueta'
import { BG_CARD, BG_INPUT, BG_PAGE, BORDER, ERRO, LARANJA_ACAO, SOMBRA_FLUTUA } from '@/lib/theme'
import { TZ } from '@/lib/timezone'

// ── Helpers ───────────────────────────────────────────────────

function fmtDateShort(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))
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

function displayStudentName(lead: Lead): string {
  const nodes = (lead.product_form_nodes ?? []) as FormNode[]
  const answers = lead.answers ?? {}
  const node = nodes.find(n =>
    /aluno|estudante|student|filho|criança/i.test(n.title ?? '')
  )
  return node ? (answers[node.id] ?? '') : ''
}

const PRODUCT_COLORS = [
  { bg: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)',   text: 'var(--laranja-acao)', border: 'color-mix(in srgb, var(--laranja-acao) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--info) 10%, transparent)',  text: 'var(--info)', border: 'color-mix(in srgb, var(--info) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--cat-roxo) 10%, transparent)', text: 'var(--cat-roxo)', border: 'color-mix(in srgb, var(--cat-roxo) 25%, transparent)'},
  { bg: 'color-mix(in srgb, var(--ok) 10%, transparent)',  text: 'var(--ok)', border: 'color-mix(in srgb, var(--ok) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--atencao) 10%, transparent)',  text: 'var(--atencao)', border: 'color-mix(in srgb, var(--atencao) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--cat-rosa) 10%, transparent)', text: 'var(--cat-rosa)', border: 'color-mix(in srgb, var(--cat-rosa) 25%, transparent)'},
]

function productColor(name: string | null | undefined) {
  if (!name) return PRODUCT_COLORS[0]
  return PRODUCT_COLORS[name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % PRODUCT_COLORS.length]
}

// ── Payment badge ─────────────────────────────────────────────

function PaymentBadge({ status, paidAt }: {
  status?: 'none' | 'pending' | 'confirmed'
  paidAt?: string | null
}) {
  if (!status || status === 'none') return null
  if (status === 'confirmed') {
    return (
      <span
        title={paidAt ? `Pago em ${fmtDateShort(paidAt)}` : 'Pagamento confirmado'}
        className="inline-flex items-center gap-1 font-semibold rounded-md px-1.5 py-0.5 text-[13px]"
        style={{ background: 'color-mix(in srgb, var(--ok) 10%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 20%, transparent)' }}>
        <CreditCard className="w-2.5 h-2.5" />Pago
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold rounded-md px-1.5 py-0.5 text-[13px]"
      style={{ background: 'color-mix(in srgb, var(--atencao) 8%, transparent)', color: 'var(--atencao)', border: '1px solid color-mix(in srgb, var(--atencao) 20%, transparent)' }}>
      <Clock className="w-2.5 h-2.5" />Pend. pagamento
    </span>
  )
}

// ── Delete confirm ────────────────────────────────────────────

function DeleteConfirm({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const deleteMutation = useDeleteLead()

  async function confirm() {
    await deleteMutation.mutateAsync(lead.id)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
        onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl p-6 flex flex-col gap-4"
        style={{ background: 'var(--superficie)', border: `1px solid ${BORDER}`, zIndex: 1 }}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'color-mix(in srgb, var(--erro) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--erro) 20%, transparent)' }}>
            <AlertTriangle className="w-5 h-5 text-[var(--erro)]" />
          </div>
          <div>
            <p className="text-[14px] font-bold text-ink">Excluir lead?</p>
            <p className="text-[13px] text-ink-mute mt-0.5">Esta ação não pode ser desfeita.</p>
          </div>
        </div>
        <p className="text-[13px] text-ink-sub">
          O lead <strong className="text-ink">{displayName(lead) || lead.email || 'sem nome'}</strong> será permanentemente removido.
        </p>
        <div className="flex gap-3 mt-1">
          <button onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl text-[13px] font-medium text-ink-mute transition-all"
            style={{ background: BG_INPUT, border: `1px solid ${BORDER}` }}>
            Cancelar
          </button>
          <button onClick={confirm} disabled={deleteMutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-texto transition-all"
            style={{ background: 'var(--erro)' }}>
            {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Excluir
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Pipeline card ─────────────────────────────────────────────

/** Um cartão por PESSOA (OS-028): o estágio é da pessoa, não da inscrição. */
function CardBody({ group, stage, onMove, onEdit, onDelete, dragging }: {
  group:     ContactGroup
  stage:     string
  onMove?:   (to: Stage) => void
  onEdit?:   () => void
  onDelete?: () => void
  dragging?: boolean
}) {
  const lead        = group.primary
  const name        = displayName(lead)
  const studentName = displayStudentName(lead)
  const color       = productColor(lead.product_name)
  const extra       = group.leads.length - 1
  const lastTitle   = `Cadastro mais recente: ${formatCardDate(group.lastCreatedAt)} (${timeAgo(group.lastCreatedAt)})`

  return (
    <div
      className="rounded-xl p-3.5 flex flex-col gap-2.5 group transition-all"
      style={{
        background: BG_CARD,
        border: `1px solid ${dragging ? LARANJA_ACAO : BORDER}`,
        boxShadow: dragging ? SOMBRA_FLUTUA : undefined,
      }}
    >
      <div className="flex items-start gap-2.5">
        <div className="w-7 h-7 rounded-md flex items-center justify-center text-[13px] font-bold shrink-0 mt-0.5"
          style={{ background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)', color: 'var(--laranja-texto)' }}>
          {(name || lead.email || '?')[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink truncate leading-tight">
            {name || <span className="text-ink-mute font-normal">Sem nome</span>}
          </p>
          {studentName && (
            <p className="flex items-center gap-1 text-[13px] text-ink-mute truncate mt-0.5">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              {studentName}
            </p>
          )}
        </div>
        {(onEdit || onDelete) && (
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-all shrink-0">
            {onEdit && (
              <button aria-label="Abrir lead" onClick={e => { e.stopPropagation(); onEdit() }}
                onPointerDown={e => e.stopPropagation()}
                className="p-1.5 rounded text-ink-faint hover:text-[var(--info)] hover:bg-[color-mix(in_srgb,var(--info)_10%,transparent)] transition-colors">
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            )}
            {onDelete && (
              <button aria-label="Excluir lead" onClick={e => { e.stopPropagation(); onDelete() }}
                onPointerDown={e => e.stopPropagation()}
                className="p-1.5 rounded text-ink-faint hover:text-[var(--erro)] hover:bg-[color-mix(in_srgb,var(--erro)_10%,transparent)] transition-colors">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {lead.product_name && (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-semibold"
            style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}` }}>
            {lead.product_name}
          </span>
        )}
        {extra > 0 && (
          <Etiqueta variante="info" icone={Layers}>{group.leads.length} inscrições</Etiqueta>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[13px] font-medium"
          style={lead.qualified ? { color: 'var(--ok)' } : { color: ERRO }}>
          {lead.qualified
            ? <><CheckCircle2 className="w-3.5 h-3.5" />Qualificado</>
            : <><XCircle      className="w-3.5 h-3.5" />Desqualificado</>}
        </span>
        <span className="inline-flex items-center gap-1 text-[13px] text-ink-mute tabular-nums" title={lastTitle}
          data-cadastro>
          <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {formatCardDate(group.firstCreatedAt)}
        </span>
      </div>
      <PaymentBadge status={lead.payment_status} paidAt={lead.paid_at} />

      {lead.email && (
        <p className="text-[13px] text-ink-faint truncate">{lead.email}</p>
      )}

      {onMove && (
        <select
          aria-label={`Mudar o estágio de ${name || lead.email || 'lead'}`}
          value={stage}
          onChange={e => onMove(e.target.value as Stage)}
          onClick={e => e.stopPropagation()}
          onPointerDown={e => e.stopPropagation()}
          onKeyDown={e => e.stopPropagation()}
          className="w-full rounded-lg px-2.5 text-[13px] text-ink cursor-pointer"
          style={{ height: 42, background: BG_INPUT, border: `1px solid ${BORDER}` }}
        >
          {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      )}
    </div>
  )
}

function PipelineCard({ group, stage, onView, onEdit, onDelete, onMove }: {
  group:    ContactGroup
  stage:    string
  onView:   () => void
  onEdit:   () => void
  onDelete?: () => void
  onMove:   (to: Stage) => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: group.key })

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="cartão"
      aria-describedby={undefined}
      data-card-key={group.key}
      onClick={onView}
      onKeyDown={e => { if (e.target === e.currentTarget && e.key === 'Enter') onView() }}
      className="cursor-grab active:cursor-grabbing touch-manipulation rounded-xl outline-none focus-visible:ring-2"
      style={{ opacity: isDragging ? 0.35 : 1 }}
    >
      <CardBody group={group} stage={stage} onMove={onMove} onEdit={onEdit} onDelete={onDelete} />
    </div>
  )
}

// ── Pipeline view ─────────────────────────────────────────────

/** Cartões por coluna, e quantos cada "Carregar mais" acrescenta (OS-027). */
const COLUMN_PAGE  = 20
const COLUMN_WIDTH = 280
const COLUMN_GAP   = 16

function StageColumn({ stage, total, children, isEmpty }: {
  stage:    StageDef
  total:    number
  children: ReactNode
  isEmpty:  boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.value })
  return (
    <div className="flex flex-col gap-3 shrink-0 min-h-0" style={{ width: COLUMN_WIDTH }} data-stage={stage.value}>
      <div className="flex items-center gap-2 px-1 shrink-0">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: stage.color }} />
        <span className="text-[13px] font-semibold" style={{ color: stage.color }}>{stage.label}</span>
        {/* O número é o total da coluna, não o que está visível */}
        <span className="ml-auto text-[13px] text-ink-faint tabular-nums">{total}</span>
      </div>
      <div
        ref={setNodeRef}
        className="flex flex-col gap-2.5 flex-1 min-h-0 overflow-y-auto pr-1 rounded-xl transition-colors"
        style={isOver ? { background: stage.bg, outline: `2px dashed ${stage.color}`, outlineOffset: -2 } : undefined}
      >
        {isEmpty ? (
          <div className="rounded-xl py-8 flex items-center justify-center"
            style={{ border: `1px dashed rgba(var(--tint), 0.06)` }}>
            <p className="text-[13px] text-ink-faint">Nenhum lead</p>
          </div>
        ) : children}
      </div>
    </div>
  )
}

function PipelineView({ groups, stagesMap, resetKey, onView, onEdit, onDelete, onMove }: {
  groups:    ContactGroup[]
  stagesMap: StageLookup
  /** Muda quando a busca ou um filtro muda: cada coluna volta a mostrar 20. */
  resetKey:  string
  onView:    (lead: Lead) => void
  onEdit:    (lead: Lead) => void
  onDelete:  (lead: Lead) => void
  /** Move a pessoa para outro estágio. Devolve a promessa da gravação. */
  onMove:    (group: ContactGroup, to: Stage) => Promise<boolean>
}) {
  const columns = useMemo(() => {
    return STAGES.map(s => ({
      stage:  s,
      groups: groups.filter(g => stageOfKey(stagesMap, g.key) === s.value),
    }))
  }, [groups, stagesMap])

  // Quantos cartões cada coluna mostra. Fica por coluna e é ampliado quando um
  // cartão é movido para uma coluna longa, para ele não sumir atrás do "Carregar mais".
  const [shown, setShown] = useState<Record<string, number>>({})
  useEffect(() => { setShown({}) }, [resetKey])

  // Setas ‹ › só aparecem quando há mais quadro para aquele lado.
  const scroller = useRef<HTMLDivElement>(null)
  const [canLeft,  setCanLeft]  = useState(false)
  const [canRight, setCanRight] = useState(false)

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const update = () => {
      setCanLeft(el.scrollLeft > 4)
      setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => { el.removeEventListener('scroll', update); observer.disconnect() }
  }, [])

  function scrollByColumn(direction: -1 | 1) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.current?.scrollBy({
      left: direction * (COLUMN_WIDTH + COLUMN_GAP),
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
  }

  // Mover: arrastando ou pela lista no cartão. As duas vias passam por aqui.
  function move(group: ContactGroup, to: Stage) {
    if (stageOfKey(stagesMap, group.key) === to) return
    // Posição que o cartão terá na coluna de destino (a ordem é a de `groups`).
    let index = 0
    for (const g of groups) {
      if (g.key === group.key) break
      if (stageOfKey(stagesMap, g.key) === to) index++
    }
    setShown(prev => ({ ...prev, [to]: limitToReveal(prev[to] ?? COLUMN_PAGE, index) }))
    void onMove(group, to)
  }

  // Arrastar: só começa depois de 6px, para o clique no cartão continuar abrindo o lead.
  // Sem sensor de teclado de propósito: o arrasto do dnd-kit por teclado anda 25px
  // por seta e não alcança outra coluna. Quem usa teclado muda o estágio pela lista
  // do cartão, que é a segunda via de movimento.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const activeGroup = activeKey ? groups.find(g => g.key === activeKey) ?? null : null

  function onDragEnd(event: DragEndEvent) {
    setActiveKey(null)
    const to = event.over?.id
    const group = groups.find(g => g.key === event.active.id)
    if (!group || typeof to !== 'string' || !STAGES.some(s => s.value === to)) return
    move(group, to as Stage)
  }

  // O quadro ocupa a altura que a página lhe dá (flex-1 + min-h-0) e cada coluna
  // rola por dentro. Antes a altura era a da coluna mais alta e a página inteira
  // rolava: a barra horizontal ficava no fim da página, longe da vista.
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={e => setActiveKey(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveKey(null)}
    >
      <div className="relative flex-1 min-h-0">
        <div ref={scroller} className="flex overflow-x-auto h-full pb-2" style={{ gap: COLUMN_GAP }}>
          {columns.map(({ stage, groups: colGroups }) => {
            const limit   = shown[stage.value] ?? COLUMN_PAGE
            const visible = colGroups.slice(0, limit)
            const remaining = colGroups.length - visible.length
            return (
              <StageColumn key={stage.value} stage={stage} total={colGroups.length} isEmpty={colGroups.length === 0}>
                {visible.map(group => (
                  <PipelineCard
                    key={group.key}
                    group={group}
                    stage={stage.value}
                    onView={() => onView(group.primary)}
                    onEdit={() => onEdit(group.primary)}
                    onDelete={group.leads.length === 1 ? () => onDelete(group.primary) : undefined}
                    onMove={to => move(group, to)}
                  />
                ))}
                {remaining > 0 && (
                  <Botao
                    className="w-full shrink-0"
                    onClick={() => setShown(prev => ({ ...prev, [stage.value]: limit + COLUMN_PAGE }))}
                  >
                    Carregar mais · {remaining} {remaining === 1 ? 'restante' : 'restantes'}
                  </Botao>
                )}
              </StageColumn>
            )
          })}
        </div>

        {canLeft && (
          <Botao
            icone
            aria-label="Ver colunas anteriores"
            onClick={() => scrollByColumn(-1)}
            className="absolute left-1 top-1/2 -translate-y-1/2 z-10"
            style={{ boxShadow: SOMBRA_FLUTUA }}
          >
            <ChevronLeft className="w-5 h-5" />
          </Botao>
        )}
        {canRight && (
          <Botao
            icone
            aria-label="Ver próximas colunas"
            onClick={() => scrollByColumn(1)}
            className="absolute right-1 top-1/2 -translate-y-1/2 z-10"
            style={{ boxShadow: SOMBRA_FLUTUA }}
          >
            <ChevronRight className="w-5 h-5" />
          </Botao>
        )}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeGroup && (
          <div style={{ width: COLUMN_WIDTH - 8 }}>
            <CardBody group={activeGroup} stage={stageOfKey(stagesMap, activeGroup.key)} dragging />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

// ── Page ──────────────────────────────────────────────────────

export default function PipelinePage() {
  const navigate = useNavigate()
  const [search,     setSearch]     = useState('')
  const [filters,    setFilters]    = useState<PipelineFilters>(EMPTY_FILTERS)
  const [deleteLead, setDeleteLead] = useState<Lead | null>(null)
  const qc = useQueryClient()

  const { data: leads = [], isLoading, isFetching } = useLeads(filters.product || null)
  const { data: products = [] } = useProductsForFilter()

  // Um cartão por pessoa: o estágio é guardado por pessoa (OS-028).
  const allKeys = useMemo(() => leads.map(l => contactKey(l)), [leads])
  const { data: stagesMap = {}, isLoading: stagesLoading, error: stagesError } = useContactStagesBatch(allKeys)
  const updateStage = useUpdateContactStage()

  const groups = useMemo(() => groupLeadsByContact(leads), [leads])

  const filtered = useMemo(() => filterGroups(
    groups,
    stagesMap,
    { ...filters, search: search.toLowerCase().trim() },
    l => [displayName(l), displayStudentName(l), l.email ?? '', l.phone ?? ''],
  ), [groups, search, filters, stagesMap])

  // Campos do filtro avançado. Origem e campanha saem dos leads carregados; as
  // inscrições sem o dado ganham a opção "(sem …)".
  const fields = useMemo<FilterField[]>(() => {
    const withNone = (list: { value: string; count: number }[], pick: (l: Lead) => string | null | undefined, none: string) => {
      const options: FilterOption[] = list.map(o => ({ value: o.value, label: o.value, hint: String(o.count) }))
      const missing = leads.filter(l => !(pick(l) ?? '').trim()).length
      if (missing) options.push({ value: NONE_VALUE, label: none, hint: String(missing) })
      return options
    }
    const source   = (l: Lead) => l.utm_source
    const campaign = (l: Lead) => l.utm_campaign
    return [
      { key: 'product', label: 'Produto', kind: 'single', neutral: '',
        options: [{ value: '', label: 'Todos os produtos' }, ...products.map(p => ({ value: p.id, label: p.name }))] },
      { key: 'stages', label: 'Estágio do pipeline', kind: 'multi',
        options: STAGES.map(s => ({ value: s.value, label: s.label })) },
      { key: 'qualified', label: 'Qualificação', kind: 'single', neutral: 'all',
        options: [{ value: 'all', label: 'Todos' }, { value: 'qualified', label: 'Qualificados' }, { value: 'unqualified', label: 'Desqualificados' }] },
      { key: 'payment', label: 'Pagamento', kind: 'single', neutral: 'all',
        options: [{ value: 'all', label: 'Todos' }, { value: 'confirmed', label: 'Pago' }, { value: 'pending', label: 'Pendente' }, { value: 'none', label: 'Sem pagamento' }] },
      { key: 'date', label: 'Data de cadastro', kind: 'dateRange',
        presets: [
          { label: 'Hoje',           range: () => datePreset('today') },
          { label: 'Últimos 7 dias',  range: () => datePreset('7d') },
          { label: 'Últimos 30 dias', range: () => datePreset('30d') },
        ] },
      { key: 'sources', label: 'Origem', kind: 'multi', emptyHint: 'Nenhum lead carregado tem origem.',
        options: withNone(distinctValues(leads, source), source, '(sem origem)') },
      { key: 'campaigns', label: 'Campanha', kind: 'multi', emptyHint: 'Nenhum lead carregado tem campanha.',
        options: withNone(distinctValues(leads, campaign), campaign, '(sem campanha)') },
    ]
  }, [leads, products])

  /**
   * Move uma pessoa de estágio. Atualiza a tela na hora e desfaz se a gravação
   * falhar. Devolve se deu certo.
   */
  async function moveContact(group: ContactGroup, to: Stage): Promise<boolean> {
    const from = stagesMap[group.key]?.stage ?? null
    if ((from ?? 'novo') === to) return true

    const snapshot = qc.getQueriesData<Record<string, ContactStageRow>>({ queryKey: ['contact-stages-batch'] })
    qc.setQueriesData<Record<string, ContactStageRow>>({ queryKey: ['contact-stages-batch'] }, old => {
      if (!old) return old
      const prev = old[group.key]
      return { ...old, [group.key]: { contact_key: group.key, note: prev?.note ?? null, updated_at: new Date().toISOString(), stage: to } }
    })

    const name = displayName(group.primary) || group.primary.email || 'Lead'
    try {
      await updateStage.mutateAsync({ contactKey: group.key, stage: to, previousStage: from })
      if (to === 'fechado') toast.success(`${name} foi para Fechado e agora aparece na Central de Clientes`)
      else toast.success(`${name} foi para ${stageOf(to).label}`)
      return true
    } catch {
      for (const [key, data] of snapshot) qc.setQueryData(key, data)
      qc.invalidateQueries({ queryKey: ['contact-stages-batch'] })
      toast.error(`Não consegui mover ${name}. Ele voltou para ${stageOf(from).label}.`)
      return false
    }
  }

  function refresh() {
    qc.refetchQueries({ queryKey: ['leads'] })
    qc.refetchQueries({ queryKey: ['contact-stages-batch'] })
  }

  return (
    <>
      <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ background: BG_PAGE }}>
        <div className="w-full px-4 pt-6 pb-3 flex flex-col gap-6 flex-1 min-h-0">

          {/* Header */}
          <Cabecalho
            titulo="Pipeline"
            descricao={<>
              Leads por estágio de relacionamento
            </>}
            acoes={<>
            <Botao onClick={refresh}>
              <RefreshCw className={cn('w-4 h-4', isFetching && 'animate-spin')} />
              Atualizar
            </Botao>
            </>}
          />

          {/* Filtros: busca + filtro avançado (todos os demais filtros moram nele) */}
          <div className="flex flex-col gap-3 shrink-0">
            <div className="flex items-start gap-3 flex-wrap">
              <div className="flex items-center gap-2 px-3.5 rounded-xl flex-1 min-w-[200px]"
                style={{ height: 42, background: BG_CARD, border: `1px solid ${BORDER}` }}>
                <Search className="w-4 h-4 text-ink-faint shrink-0" aria-hidden="true" />
                <input value={search} onChange={e => setSearch(e.target.value)}
                  aria-label="Buscar leads"
                  placeholder="Buscar por nome, e-mail…"
                  className="flex-1 bg-transparent border-0 outline-none text-[13px] text-ink placeholder:text-ink-faint" />
                {search && (
                  <button onClick={() => setSearch('')} aria-label="Limpar busca"
                    className="text-ink-faint hover:text-ink-sub transition-colors p-1">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <FiltrosAvancados
                fields={fields}
                value={filters}
                onChange={setFilters}
                empty={EMPTY_FILTERS}
                extraActive={search ? 1 : 0}
                onClear={() => { setFilters(EMPTY_FILTERS); setSearch('') }}
              />
            </div>
          </div>

          {stagesError && (
            <div role="alert" className="shrink-0 flex items-center gap-2 rounded-xl px-4 py-3 text-[13px]"
              style={{ background: 'color-mix(in srgb, var(--erro) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--erro) 25%, transparent)', color: ERRO }}>
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              Não consegui carregar os estágios. Os cartões podem aparecer na coluna errada: use Atualizar.
            </div>
          )}

          {/* Content */}
          {isLoading || stagesLoading ? (
            <div className="rounded-2xl flex items-center justify-center py-20"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <div className="w-5 h-5 rounded-full border-2 border-[var(--laranja-acao)] border-t-transparent animate-spin" />
            </div>
          ) : (
            <PipelineView
              groups={filtered}
              stagesMap={stagesMap}
              resetKey={JSON.stringify([search, filters])}
              onView={lead => navigate(`/admin/leads/${lead.id}`)}
              onEdit={lead => navigate(`/admin/leads/${lead.id}`)}
              onDelete={lead => setDeleteLead(lead)}
              onMove={moveContact}
            />
          )}
        </div>
      </div>

      {deleteLead && <DeleteConfirm lead={deleteLead} onClose={() => setDeleteLead(null)} />}
    </>
  )
}
