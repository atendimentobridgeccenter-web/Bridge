import Botao from '@/components/ui/Botao'
import Cabecalho from '@/components/ui/Cabecalho'
import { useState, useMemo, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Search, X, RefreshCw, ChevronDown, Eye,
  Mail, Phone, MapPin, User, CheckCircle2,
  XCircle, Package, FileText,
  Download, Edit2, Trash2, Loader2, AlertTriangle,
  Save, ChevronLeft, ChevronRight,
  GraduationCap, CreditCard, Clock,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { contactKey } from '@/lib/contactKey'
import { customerKeySet } from '@/lib/customer'
import { useLeads, useProductsForFilter, useUpdateLead, useDeleteLead } from '@/hooks/useLeads'
import { useContactStagesBatch } from '@/hooks/useContactStage'
import { STAGES } from '@/lib/stageConfig'
import type { LeadPatch } from '@/hooks/useLeads'
import type { Lead } from '@/lib/types'
import type { FormNode } from '@/components/form-builder/FormBuilder'
import { BG_CARD, BG_CARD2, BG_DROP, BG_INPUT, BG_PAGE, BORDER } from '@/lib/theme'
import { TZ } from '@/lib/timezone'

const PAGE_SIZE = 25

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

function displaySchoolYear(lead: Lead): string {
  const nodes   = (lead.product_form_nodes ?? []) as FormNode[]
  const answers = lead.answers ?? {}
  // Preferência: campo explicitamente mapeado para a coluna "ano letivo" da
  // ficha do aluno (mapsTo), que é a fonte confiável. Só cai no regex sobre o
  // título (legado, formulários antigos sem mapsTo configurado) se nenhum nó
  // tiver esse mapeamento — e mesmo assim, de forma mais restrita, para não
  // confundir com perguntas de texto livre como "Nível de japonês".
  const mapped = nodes.find(n => n.mapsTo === 'school_year')
  if (mapped) return answers[mapped.id] ?? ''

  const fallback = nodes.find(n =>
    /ano.escolar|ano.letivo|série escolar|serie escolar|^série$|^serie$|^turma$|school.year/i.test(n.title ?? '')
  )
  return fallback ? (answers[fallback.id] ?? '') : ''
}

// ── Payment badge ─────────────────────────────────────────────

function PaymentBadge({ status, paidAt, size = 'md' }: {
  status?:  'none' | 'pending' | 'confirmed'
  paidAt?:  string | null
  size?:    'sm' | 'md'
}) {
  if (!status || status === 'none') return null

  const sm = size === 'sm'

  if (status === 'confirmed') {
    return (
      <span
        title={paidAt ? `Pago em ${fmtDateShort(paidAt)}` : 'Pagamento confirmado'}
        className={`inline-flex items-center gap-1 font-semibold rounded-md ${sm ? 'px-1.5 py-0.5 text-[13px]' : 'px-2.5 py-1 text-[13px]'}`}
        style={{ background: 'color-mix(in srgb, var(--ok) 10%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 20%, transparent)' }}>
        <CreditCard className={sm ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        Pago
      </span>
    )
  }

  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold rounded-md ${sm ? 'px-1.5 py-0.5 text-[13px]' : 'px-2.5 py-1 text-[13px]'}`}
      style={{ background: 'color-mix(in srgb, var(--atencao) 8%, transparent)', color: 'var(--atencao)', border: '1px solid color-mix(in srgb, var(--atencao) 20%, transparent)' }}>
      <Clock className={sm ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
      Pend. pagamento
    </span>
  )
}

const PRODUCT_COLORS = [
  { bg: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)',  text: 'var(--laranja-acao)', border: 'color-mix(in srgb, var(--laranja-acao) 25%, transparent)'  },
  { bg: 'color-mix(in srgb, var(--info) 10%, transparent)', text: 'var(--info)', border: 'color-mix(in srgb, var(--info) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--cat-roxo) 10%, transparent)',text: 'var(--cat-roxo)', border: 'color-mix(in srgb, var(--cat-roxo) 25%, transparent)'},
  { bg: 'color-mix(in srgb, var(--ok) 10%, transparent)', text: 'var(--ok)', border: 'color-mix(in srgb, var(--ok) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--atencao) 10%, transparent)', text: 'var(--atencao)', border: 'color-mix(in srgb, var(--atencao) 25%, transparent)' },
  { bg: 'color-mix(in srgb, var(--cat-rosa) 10%, transparent)',text: 'var(--cat-rosa)', border: 'color-mix(in srgb, var(--cat-rosa) 25%, transparent)'},
]

function productColor(name: string | null | undefined) {
  if (!name) return PRODUCT_COLORS[0]
  return PRODUCT_COLORS[name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % PRODUCT_COLORS.length]
}

// ── Select filter ─────────────────────────────────────────────

function SelectFilter({ value, onChange, placeholder, options }: {
  value: string; onChange: (v: string) => void
  placeholder: string; options: { value: string; label: string }[]
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function outside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [open])

  const selected = options.find(o => o.value === value)
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] transition-all whitespace-nowrap"
        style={{ background: BG_CARD, border: `1px solid ${open ? 'color-mix(in srgb, var(--laranja-acao) 40%, transparent)' : BORDER}`, color: selected ? 'var(--texto)' : 'var(--texto-mute)' }}>
        <Package className="w-3.5 h-3.5 shrink-0 text-ink-faint" />
        <span className="truncate max-w-[160px]">{selected?.label ?? placeholder}</span>
        {value
          ? <button onClick={e => { e.stopPropagation(); onChange('') }} className="ml-auto shrink-0 text-ink-faint hover:text-ink-sub transition-colors"><X className="w-3 h-3" /></button>
          : <ChevronDown className="w-3.5 h-3.5 ml-auto shrink-0 text-ink-faint" />}
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1.5 rounded-xl z-50 py-1.5 min-w-[200px]"
          style={{ background: BG_DROP, border: `1px solid ${BORDER}`, boxShadow: '0 20px 48px rgba(0,0,0,0.55)' }}>
          {options.map(opt => (
            <button key={opt.value} onClick={() => { onChange(opt.value); setOpen(false) }}
              className={cn('w-full flex items-center px-4 py-2 text-[13px] text-left transition-colors',
                opt.value === value ? 'text-[var(--laranja-texto)]' : 'text-ink-sub hover:text-ink hover:bg-tint/4')}>
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Edit Lead Drawer ──────────────────────────────────────────

function EditLeadDrawer({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const updateMutation = useUpdateLead()
  const [form, setForm] = useState<LeadPatch>({
    name:      lead.name      ?? '',
    email:     lead.email     ?? '',
    phone:     lead.phone     ?? '',
    cpf:       lead.cpf       ?? '',
    city:      lead.city      ?? '',
    state:     lead.state     ?? '',
    qualified: lead.qualified,
  })

  const inputCls = 'w-full px-3.5 py-2.5 rounded-xl text-[13px] text-ink placeholder:text-ink-faint outline-none transition-all'
  const inputStyle = { background: BG_INPUT, border: `1px solid ${BORDER}` }

  function onFocus(e: React.FocusEvent<HTMLInputElement>) {
    (e.target as HTMLInputElement).style.borderColor = 'color-mix(in srgb, var(--laranja-acao) 40%, transparent)'
  }
  function onBlur(e: React.FocusEvent<HTMLInputElement>) {
    (e.target as HTMLInputElement).style.borderColor = BORDER
  }

  async function save() {
    await updateMutation.mutateAsync({ id: lead.id, patch: form })
    onClose()
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const fields: { key: keyof LeadPatch; label: string; placeholder: string; icon: React.ElementType }[] = [
    { key: 'name',  label: 'Nome',     placeholder: 'Nome completo',     icon: User    },
    { key: 'email', label: 'E-mail',   placeholder: 'email@exemplo.com', icon: Mail    },
    { key: 'phone', label: 'Telefone', placeholder: '(11) 99999-9999',   icon: Phone   },
    { key: 'cpf',   label: 'CPF',      placeholder: '000.000.000-00',    icon: FileText},
    { key: 'city',  label: 'Cidade',   placeholder: 'São Paulo',         icon: MapPin  },
    { key: 'state', label: 'Estado',   placeholder: 'SP',                icon: MapPin  },
  ]

  return (
    <div className="fixed inset-0 z-50" style={{ pointerEvents: 'auto' }}>
      <div className="absolute inset-0 transition-opacity"
        style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
        onClick={onClose} />
      <div className="absolute top-0 right-0 h-full w-full max-w-[480px] flex flex-col"
        style={{ background: BG_CARD2, borderLeft: `1px solid ${BORDER}` }}>
        <div className="flex items-center justify-between px-6 py-5 shrink-0"
          style={{ borderBottom: `1px solid ${BORDER}` }}>
          <div>
            <p className="text-[15px] font-bold text-ink">Editar Lead</p>
            <p className="text-[13px] text-ink-mute mt-0.5">{displayName(lead) || lead.email || lead.id.slice(0, 8)}</p>
          </div>
          <button onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-mute hover:text-ink hover:bg-tint/6 transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          <div className="flex items-center justify-between px-4 py-3 rounded-xl"
            style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
            <div>
              <p className="text-[13px] font-medium text-ink">Status de Qualificação</p>
              <p className="text-[13px] text-ink-mute mt-0.5">Afeta relatórios e automações</p>
            </div>
            <button
              onClick={() => setForm(f => ({ ...f, qualified: !f.qualified }))}
              className="relative rounded-full transition-all duration-200 shrink-0"
              style={{ width: 40, height: 22, background: form.qualified ? 'var(--ok)' : 'rgba(var(--tint), 0.1)' }}>
              <span className="absolute top-0.5 left-0.5 rounded-full bg-superficie transition-transform duration-200"
                style={{ width: 18, height: 18, transform: form.qualified ? 'translateX(18px)' : 'none' }} />
            </button>
          </div>
          {fields.map(({ key, label, placeholder, icon: Icon }) => (
            <div key={key}>
              <label className="block text-[13px] font-semibold text-ink-mute mb-1.5">{label}</label>
              <div className="relative">
                <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-ink-faint pointer-events-none" />
                <input
                  className={inputCls} style={{ ...inputStyle, paddingLeft: '2.25rem' }}
                  value={(form[key] ?? '') as string}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  placeholder={placeholder}
                  onFocus={onFocus} onBlur={onBlur}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="px-6 py-4 flex gap-3 shrink-0" style={{ borderTop: `1px solid ${BORDER}` }}>
          <button onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl text-[13px] font-medium text-ink-mute transition-all"
            style={{ background: BG_INPUT, border: `1px solid ${BORDER}` }}>
            Cancelar
          </button>
          <button onClick={save} disabled={updateMutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-on-laranja transition-all"
            style={{ background: 'var(--laranja-acao)' }}>
            {updateMutation.isPending
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <Save className="w-4 h-4" />}
            Salvar
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Delete Confirm ────────────────────────────────────────────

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

// ── Table Row ─────────────────────────────────────────────────

function LeadRow({
  lead, onView, onEdit, onDelete,
}: {
  lead: Lead; onView: () => void; onEdit: () => void; onDelete: () => void
}) {
  const name        = displayName(lead)
  const studentName = displayStudentName(lead)
  const color       = productColor(lead.product_name)

  return (
    <tr className="group border-b transition-colors duration-100"
      style={{ borderColor: 'rgba(var(--tint), 0.05)' }}
      onMouseEnter={e => { (e.currentTarget as HTMLTableRowElement).style.background = 'var(--superficie)' }}
      onMouseLeave={e => { (e.currentTarget as HTMLTableRowElement).style.background = 'transparent' }}>

      {/* Nome responsável + aluno */}
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-bold shrink-0"
            style={{ background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)', color: 'var(--laranja-texto)' }}>
            {(name || lead.email || '?')[0]?.toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink truncate leading-tight">
              {name || <span className="text-ink-mute font-normal">—</span>}
            </p>
            {studentName && (
              <p className="flex items-center gap-1 text-[13px] text-ink-mute truncate mt-0.5">
                <GraduationCap className="w-3 h-3 shrink-0 text-ink-faint" />
                {studentName}
              </p>
            )}
          </div>
        </div>
      </td>

      {/* Ano Escolar */}
      <td className="px-5 py-3.5">
        <span
          className="text-[13px] text-ink-sub truncate block max-w-[140px]"
          title={displaySchoolYear(lead) || undefined}
        >
          {displaySchoolYear(lead) || '—'}
        </span>
      </td>

      {/* Email */}
      <td className="px-5 py-3.5">
        <span className="text-[13px] text-ink-sub truncate block max-w-[180px]">{lead.email ?? '—'}</span>
      </td>

      {/* Telefone */}
      <td className="px-5 py-3.5">
        <span className="text-[13px] text-ink-sub">{lead.phone ?? '—'}</span>
      </td>

      {/* Produto */}
      <td className="px-5 py-3.5">
        {lead.product_name ? (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[13px] font-semibold"
            style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}` }}>
            {lead.product_name}
          </span>
        ) : <span className="text-[13px] text-ink-faint">—</span>}
      </td>

      {/* Status */}
      <td className="px-5 py-3.5">
        <div className="flex flex-col gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[13px] font-medium"
            style={lead.qualified
              ? { background: 'color-mix(in srgb, var(--ok) 8%, transparent)', color: 'var(--ok)', border: '1px solid color-mix(in srgb, var(--ok) 15%, transparent)' }
              : { background: 'color-mix(in srgb, var(--erro) 6%, transparent)',  color: 'var(--erro)', border: '1px solid color-mix(in srgb, var(--erro) 12%, transparent)'  }}>
            {lead.qualified
              ? <><CheckCircle2 className="w-2.5 h-2.5" />Qualificado</>
              : <><XCircle      className="w-2.5 h-2.5" />Desqualificado</>}
          </span>
          <PaymentBadge status={lead.payment_status} paidAt={lead.paid_at} size="sm" />
        </div>
      </td>

      {/* Data */}
      <td className="px-5 py-3.5">
        <p className="text-[13px] text-ink-mute">{fmtDateShort(lead.created_at)}</p>
        <p className="text-[13px] text-ink-faint mt-0.5">{timeAgo(lead.created_at)}</p>
      </td>

      {/* Ações */}
      <td className="px-4 py-3.5" style={{ width: 100 }}>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all justify-end">
          <button onClick={onView}
            className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-ink hover:bg-tint/6"
            title="Ver detalhes">
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button onClick={onEdit}
            className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-[var(--info)] hover:bg-[color-mix(in_srgb,var(--info)_10%,transparent)]"
            title="Editar">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={onDelete}
            className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-[var(--erro)] hover:bg-[color-mix(in_srgb,var(--erro)_10%,transparent)]"
            title="Excluir">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  )
}

// ── Stat chip ─────────────────────────────────────────────────

function StatChip({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl"
      style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
      <span className="text-[18px] font-bold tabular-nums" style={{ color }}>{value}</span>
      <span className="text-[13px] text-ink-mute">{label}</span>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────

type QualFilter     = 'all' | 'qualified' | 'unqualified'
type PaymentFilter  = 'all' | 'confirmed' | 'pending' | 'none'

export default function LeadsPage() {
  const navigate = useNavigate()
  const [productId,      setProductId]      = useState('')
  const [search,         setSearch]         = useState('')
  const [stageFilter,    setStageFilter]    = useState<string>('all')
  const [qualFilter,     setQualFilter]     = useState<QualFilter>('all')
  const [paymentFilter,  setPaymentFilter]  = useState<PaymentFilter>('all')
  const [editLead,   setEditLead]   = useState<Lead | null>(null)
  const [deleteLead, setDeleteLead] = useState<Lead | null>(null)
  const [page,         setPage]         = useState(1)
  const qc = useQueryClient()

  const { data: leads = [], isLoading, isFetching, error } = useLeads(productId || null)
  const { data: products = [] } = useProductsForFilter()

  // Batch-fetch stages for ALL leads (not just filtered) to allow stage filtering
  const allKeys = useMemo(() => leads.map(l => contactKey(l)), [leads])
  const { data: stagesMap = {}, isLoading: stagesLoading, isError: stagesError } = useContactStagesBatch(allKeys)

  // Quem já fechou ou pagou é cliente e vive na Central de Clientes (OS-026).
  // A regra mora em src/lib/customer.ts, a mesma que a Central usa: por isso
  // uma inscrição nunca aparece nas duas telas.
  const customerKeys = useMemo(() => customerKeySet(leads, stagesMap), [leads, stagesMap])
  const crmLeads = useMemo(
    () => leads.filter(l => !customerKeys.has(contactKey(l))),
    [leads, customerKeys],
  )

  const filtered = useMemo(() => {
    let list = crmLeads

    // Stage filter
    if (stageFilter !== 'all') {
      list = list.filter(l => (stagesMap[contactKey(l)]?.stage ?? 'novo') === stageFilter)
    }

    // Qualified filter
    if (qualFilter === 'qualified')   list = list.filter(l => l.qualified)
    if (qualFilter === 'unqualified') list = list.filter(l => !l.qualified)

    // Payment filter
    if (paymentFilter !== 'all') {
      list = list.filter(l => (l.payment_status ?? 'none') === paymentFilter)
    }

    // Text search
    const q = search.toLowerCase().trim()
    if (q) {
      list = list.filter(l =>
        displayName(l).toLowerCase().includes(q) ||
        displayStudentName(l).toLowerCase().includes(q) ||
        (l.email ?? '').toLowerCase().includes(q) ||
        (l.phone ?? '').includes(q) ||
        (l.city  ?? '').toLowerCase().includes(q),
      )
    }

    return list
  }, [crmLeads, search, stageFilter, qualFilter, paymentFilter, stagesMap])

  // Pagination (list view only)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage   = Math.min(page, totalPages)
  const paginated  = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  // Reset to page 1 when filters change
  useMemo(() => { setPage(1) }, [search, productId, stageFilter, qualFilter, paymentFilter]) // eslint-disable-line react-hooks/exhaustive-deps

  const total       = filtered.length
  const qualified   = filtered.filter(l => l.qualified).length
  const unqualified = filtered.filter(l => !l.qualified).length
  const paidCount   = filtered.filter(l => l.payment_status === 'confirmed').length
  const todayCount  = filtered.filter(l => {
    const d = new Date(l.created_at), n = new Date()
    return d.getDate() === n.getDate() && d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear()
  }).length

  const productOptions = products.map(p => ({ value: p.id, label: p.name }))

  function refresh() {
    qc.refetchQueries({ queryKey: ['leads'] })
    qc.refetchQueries({ queryKey: ['contact-stages-batch'] })
  }

  // Sem os estágios não dá para separar lead de cliente: espera por eles, em
  // vez de mostrar por um instante quem já fechou como se ainda fosse lead.
  const loading = isLoading || stagesLoading

  function exportCSV() {
    const header = ['Nome', 'Aluno', 'Email', 'Telefone', 'Produto', 'Status', 'Pagamento', 'Data Pagamento', 'Cidade', 'Estado', 'Fonte (UTM)', 'Mídia', 'Campanha', 'Referrer', 'Data']
    const rows   = filtered.map(l => [
      displayName(l), displayStudentName(l), l.email ?? '', l.phone ?? '', l.product_name ?? '',
      l.qualified ? 'Qualificado' : 'Desqualificado',
      l.payment_status === 'confirmed' ? 'Pago' : l.payment_status === 'pending' ? 'Pendente' : '',
      l.paid_at ? fmtDateShort(l.paid_at) : '',
      l.city ?? '', l.state ?? '',
      l.utm_source ?? '', l.utm_medium ?? '', l.utm_campaign ?? '', l.referrer ?? '',
      fmtDateShort(l.created_at),
    ])
    const csv  = [header, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a'); a.href = url; a.download = 'leads.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="flex flex-col min-h-full" style={{ background: BG_PAGE }}>
        <div className="w-full px-4 py-6 flex flex-col gap-6">

          {/* Header */}
          <Cabecalho
            titulo="Leads CRM"
            descricao={<>
              Leads que ainda não fecharam. Quem fechou ou pagou está na Central de Clientes
            </>}
            acoes={<>
            <div className="flex items-center gap-2">
              <Botao onClick={exportCSV}>
                <Download className="w-4 h-4" /> Exportar CSV
              </Botao>
              <Botao onClick={refresh}>
                <RefreshCw className={cn('w-4 h-4', isFetching && 'animate-spin')} />
                Atualizar
              </Botao>
            </div>
            </>}
          />

          {/* Stats */}
          <div className="flex items-center gap-3 flex-wrap">
            <StatChip value={total}       label="total"           color="var(--texto)" />
            <StatChip value={qualified}   label="qualificados"    color="var(--ok)" />
            <StatChip value={unqualified} label="desqualificados" color="var(--erro)" />
            <StatChip value={paidCount}   label="pagamentos confirmados" color="var(--ok)" />
            <StatChip value={todayCount}  label="hoje"            color="var(--laranja-texto)" />
          </div>

          {/* Toolbar */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl flex-1 min-w-[200px]"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <Search className="w-4 h-4 text-ink-faint shrink-0" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nome, aluno, e-mail ou telefone…"
                className="flex-1 bg-transparent border-0 outline-none text-[13px] text-ink placeholder:text-ink-faint" />
              {search && (
                <button onClick={() => setSearch('')} className="text-ink-faint hover:text-ink-sub transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <SelectFilter value={productId} onChange={setProductId}
              placeholder="Todos os produtos" options={productOptions} />

            {/* Qualified filter */}
            <div className="flex items-center rounded-xl overflow-hidden shrink-0"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              {([
                { value: 'all',          label: 'Todos'           },
                { value: 'qualified',    label: 'Qualificados'    },
                { value: 'unqualified',  label: 'Desqualificados' },
              ] as { value: QualFilter; label: string }[]).map(opt => (
                <button key={opt.value}
                  onClick={() => setQualFilter(opt.value)}
                  className="px-3 py-2 text-[13px] font-medium transition-all"
                  style={qualFilter === opt.value
                    ? { background: 'color-mix(in srgb, var(--laranja-acao) 15%, transparent)', color: 'var(--laranja-texto)' }
                    : { color: 'var(--texto-mute)' }}>
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Payment filter */}
            <div className="flex items-center rounded-xl overflow-hidden shrink-0"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              {([
                { value: 'all',       label: 'Pagamento'  },
                { value: 'confirmed', label: 'Pago'       },
                { value: 'pending',   label: 'Pendente'   },
                { value: 'none',      label: 'Sem pagam.' },
              ] as { value: PaymentFilter; label: string }[]).map(opt => (
                <button key={opt.value}
                  onClick={() => setPaymentFilter(opt.value)}
                  className="px-3 py-2 text-[13px] font-medium transition-all"
                  style={paymentFilter === opt.value
                    ? { background: opt.value === 'confirmed' ? 'color-mix(in srgb, var(--ok) 15%, transparent)' : opt.value === 'pending' ? 'color-mix(in srgb, var(--atencao) 12%, transparent)' : 'color-mix(in srgb, var(--laranja-acao) 15%, transparent)', color: opt.value === 'confirmed' ? 'var(--ok)' : opt.value === 'pending' ? 'var(--atencao)' : 'var(--laranja-texto)' }
                    : { color: 'var(--texto-mute)' }}>
                  {opt.label}
                </button>
              ))}
            </div>

          </div>

          {/* Stage filter tabs */}
          <div className="flex items-center gap-1 flex-wrap -mt-2">
            <button
              onClick={() => setStageFilter('all')}
              className={cn('px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all',
                stageFilter === 'all' ? 'text-ink' : 'text-ink-mute hover:text-ink-sub')}
              style={{
                background: stageFilter === 'all' ? 'rgba(var(--tint), 0.08)' : 'transparent',
                border: `1px solid ${stageFilter === 'all' ? 'rgba(var(--tint), 0.15)' : 'transparent'}`,
              }}>
              Todos os estágios
            </button>
            {STAGES.filter(s => s.value !== 'fechado').map(s => {
              const active = stageFilter === s.value
              return (
                <button key={s.value}
                  onClick={() => setStageFilter(active ? 'all' : s.value)}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all"
                  style={{
                    background: active ? s.bg : 'transparent',
                    color:      active ? s.color : 'var(--texto-mute)',
                    border:     `1px solid ${active ? s.border : 'transparent'}`,
                  }}>
                  {s.label}
                </button>
              )
            })}
            {(stageFilter !== 'all' || qualFilter !== 'all' || paymentFilter !== 'all' || search || productId) && (
              <button
                onClick={() => { setStageFilter('all'); setQualFilter('all'); setPaymentFilter('all'); setSearch(''); setProductId('') }}
                className="px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all text-ink-faint hover:text-ink-sub flex items-center gap-1"
                style={{ border: '1px solid transparent' }}>
                <X className="w-3 h-3" /> Limpar filtros
              </button>
            )}
          </div>

          {/* Content */}
          {loading ? (
            <div className="rounded-2xl flex items-center justify-center py-20"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <div className="w-5 h-5 rounded-full border-2 border-[var(--laranja-acao)] border-t-transparent animate-spin" />
            </div>
          ) : error || stagesError ? (
            <div className="rounded-2xl flex flex-col items-center justify-center py-16 gap-3"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <p className="text-[13px] text-[var(--erro)]">
                {error
                  ? 'Erro ao carregar leads.'
                  : 'Erro ao carregar os estágios dos leads. Sem eles não dá para separar quem já fechou.'}
              </p>
              <button onClick={refresh} className="text-[13px] text-[var(--laranja-texto)] hover:underline">
                Tentar novamente
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl flex flex-col items-center justify-center py-20 gap-4"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{ background: 'rgba(var(--tint), 0.04)', border: `1px solid ${BORDER}` }}>
                <User className="w-5 h-5 text-ink-faint" />
              </div>
              <div className="text-center">
                <p className="text-[14px] font-medium text-ink-mute">
                  {search || productId ? 'Nenhum lead encontrado' : 'Nenhum lead ainda'}
                </p>
                {(search || productId) && (
                  <p className="text-[13px] text-ink-faint mt-1">
                    <button className="text-[var(--laranja-texto)] hover:underline"
                      onClick={() => { setSearch(''); setProductId('') }}>
                      Limpar filtros
                    </button>
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* ── List view ── */
            <div className="rounded-2xl overflow-hidden" style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(var(--tint), 0.05)' }}>
                      {['Nome / Aluno', 'Ano Escolar', 'E-mail', 'Telefone', 'Produto', 'Status', 'Data', ''].map((h, i) => (
                        <th key={i} className="text-left px-5 py-3.5 text-[13px] font-semibold"
                          style={{ color: 'var(--texto-mute)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map(lead => (
                      <LeadRow
                        key={lead.id}
                        lead={lead}
                        onView={() => navigate(`/admin/leads/${lead.id}`)}
                        onEdit={() => setEditLead(lead)}
                        onDelete={() => setDeleteLead(lead)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination footer */}
              <div className="px-5 py-3 flex items-center justify-between"
                style={{ borderTop: '1px solid rgba(var(--tint), 0.05)' }}>
                <p className="text-[13px] text-ink-faint">
                  {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} de {filtered.length} lead{filtered.length !== 1 ? 's' : ''}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-ink hover:bg-tint/6 disabled:opacity-25 disabled:pointer-events-none">
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                      .reduce<(number | '…')[]>((acc, p, idx, arr) => {
                        if (idx > 0 && (arr[idx - 1] as number) < p - 1) acc.push('…')
                        acc.push(p)
                        return acc
                      }, [])
                      .map((p, i) =>
                        p === '…'
                          ? <span key={`ellipsis-${i}`} className="px-1 text-[13px] text-ink-faint">…</span>
                          : <button
                              key={p}
                              onClick={() => setPage(p as number)}
                              className={cn('w-7 h-7 rounded-lg text-[13px] font-medium transition-all')}
                              style={safePage === p
                                ? { background: 'color-mix(in srgb, var(--laranja-acao) 20%, transparent)', color: 'var(--laranja-texto)' }
                                : { color: 'var(--texto-mute)' }}>
                              {p}
                            </button>
                      )
                    }
                  </div>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="p-1.5 rounded-lg transition-colors text-ink-mute hover:text-ink hover:bg-tint/6 disabled:opacity-25 disabled:pointer-events-none">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[13px] text-ink-mute">
                  {isFetching ? 'Atualizando…' : 'Dados em tempo real'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {editLead && <EditLeadDrawer lead={editLead} onClose={() => setEditLead(null)} />}
      {deleteLead && <DeleteConfirm lead={deleteLead} onClose={() => setDeleteLead(null)} />}
    </>
  )
}
