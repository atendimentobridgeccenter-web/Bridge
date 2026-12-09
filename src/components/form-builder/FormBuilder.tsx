import { alfa } from '@/lib/alfa'
import { useState, useCallback, useRef } from 'react'
import {
  Trash2, Plus, ArrowRight, GripVertical,
  MousePointerClick, Zap,
  Sparkles, CheckCircle, CreditCard,
  XCircle, FileText, ImageIcon, X,
  InstagramIcon, LinkedinIcon, Globe, MessageCircle, Send, Music2, PlayCircle,
  Landmark, Upload, Banknote, LayoutList, Workflow, Clock, AlertTriangle, GraduationCap,
} from 'lucide-react'
import { FormCanvas, type CanvasPositions } from './FormCanvas'
import { cn } from '@/lib/cn'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { useBuilderStore } from '@/stores/useBuilderStore'
import StripePricePicker from '@/components/StripePricePicker'
import { uid, TYPE_META, SCREEN_TYPES, isNodeAfterPayment, type TypeMeta } from './formConstants'
import AssessmentEditor from './AssessmentEditor'
export type { TypeMeta }

// ── Types ─────────────────────────────────────────────────────

export type NodeType =
  | 'welcome'   // Tela de boas-vindas (intro)
  | 'name'      // Nome completo (dado pessoal)
  | 'text'      // Texto Curto
  | 'email'     // E-mail
  | 'phone'     // Telefone
  | 'cpf'       // CPF
  | 'number'    // Número
  | 'date'      // Data
  | 'city'      // Cidade
  | 'state'     // Estado
  | 'radio'     // Múltipla Escolha
  | 'select'    // Lista Suspensa
  | 'textarea'  // Texto Longo
  | 'confirm'        // Confirmação / aceite (checkbox)
  | 'thankyou'       // Tela de encerramento
  | 'bank-deposit'      // Tela com dados bancários para depósito
  | 'receipt-upload'   // Tela de upload de comprovante
  | 'payment-done'     // Tela de confirmação de pagamento em dinheiro
  | 'stripe-checkout'  // Tela de checkout do Stripe (cartão de crédito)
  | 'assessment'       // Avaliação de nivelamento (OS-011) — não é uma pergunta de tela

export interface LogicJump {
  id:           string
  ifOption:     string
  jumpToNodeId: string  // node id | '__end__' | '__disqualify__'
}

export interface OptionPrice {
  priceId:  string
  label:    string
  amount:   number
  currency: string
}

export interface SocialLink {
  platform: string
  url:      string
}

export interface BankInfo {
  amount?:            string   // kept for backward compat (single amount)
  enrollmentAmount?:  string   // valor da matrícula (número, ex: "1200.00")
  monthlyAmount?:     string   // valor da mensalidade (número, ex: "250.00")
  currency?:          string   // BRL | JPY | USD (default BRL)
  pixKey?:            string
  pixKeyType?:        string
  beneficiaryName?:   string
  bankName?:          string
  agency?:            string
  account?:           string
  accountType?:       string
  imageUrl?:          string   // imagem ilustrativa (ex: QR code, comprovante bancário)
}

// ── Assessment (avaliação de nivelamento) types ────────────────
// Fonte: docs/operacao/specs/avaliacao-nivelamento.md (OS-010/011/012/013).
// O nível calculado aqui é só para exibição ao aluno — o servidor recalcula
// a partir de AssessmentConfig.bands e das respostas `{nodeId}.q.*` (OS-010).

export type JlptLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1'

export interface AssessmentOption {
  id:     string
  label:  string
  points: number   // >= 0
}

export interface AssessmentQuestion {
  id:      string
  title:   string
  options: AssessmentOption[]
  /** Texto simples mostrado ao aluno ANTES do enunciado (OS-025). */
  instruction?:     string
  /** Ausente = desligada. Desligar esconde do aluno e mantém o texto guardado. */
  showInstruction?: boolean
}

export interface AssessmentBand {
  minScore: number   // faixa vale de minScore até o próximo minScore - 1
  level:    JlptLevel
}

export interface AssessmentConfig {
  questions:    AssessmentQuestion[]   // >= 1
  bands:        AssessmentBand[]       // >= 1, ordenadas por minScore crescente, a primeira com minScore = 0
  showResult:   boolean                // padrão true
  resultTitle?: string                 // ex.: "Parabéns, você concluiu!"
  levelText?:   string                 // frase com {nivel}; ausente = "Seu nível é {nivel}"
}

export interface FormNode {
  id:            string
  title:         string
  description?:  string       // subtítulo — usado em welcome / thankyou / confirm (label do checkbox)
  type:          NodeType
  required?:     boolean      // se true, impede avançar sem responder
  allowOther?:   boolean      // habilita opção "Outra" em radio/select
  logoUrl?:      string       // URL da imagem/logo na tela de boas-vindas
  socialLinks?:  SocialLink[] // links de redes sociais na tela de encerramento
  // Coluna da ficha do aluno que esta resposta preenche quando o pagamento é
  // confirmado. Lida pelo gatilho create_student_draft_from_lead, que só aceita
  // os destinos da sua lista branca — pôr aqui 'status' ou 'class_id' não tem
  // efeito, de propósito.
  mapsTo?:       string
  bankInfo?:              BankInfo  // dados bancários para nó bank-deposit
  payLaterLabel?:         string    // quando preenchido, exibe botão "pagar depois" no bank-deposit
  stripeCheckoutPriceId?: string    // preço Stripe específico para nó stripe-checkout
  assessment?:            AssessmentConfig  // configuração do bloco de avaliação (nó assessment)
  pdfUrl?:       string       // URL do PDF de termos (nó confirm) — requer abertura antes do aceite
  options:       string[]
  logicJumps:    LogicJump[]
  optionPrices?: Record<string, OptionPrice>
  buttonLabel?:  string       // texto do botão CTA na tela welcome
}

/**
 * Campos da ficha do aluno que uma resposta pode preencher.
 *
 * Esta lista espelha a lista branca do gatilho
 * create_student_draft_from_lead (migration 029). Ausentes de propósito:
 * turma, mensalidade, forma de pagamento e status — decisões da equipe na
 * revisão da matrícula, não do formulário. Mudar aqui sem mudar lá não libera
 * nada: quem decide é o banco.
 */
export const STUDENT_FIELD_TARGETS = [
  { value: 'student_name',      label: 'Nome do aluno' },
  { value: 'responsible_name',  label: 'Nome do responsável' },
  { value: 'birth_date',        label: 'Data de nascimento' },
  { value: 'phone_responsible', label: 'Telefone do responsável' },
  { value: 'phone_student',     label: 'Telefone do aluno' },
  { value: 'email',             label: 'E-mail' },
  { value: 'address',           label: 'Endereço' },
  { value: 'deposit_name',      label: 'Nome exibido no depósito' },
  { value: 'school_year',       label: 'Ano letivo' },
  { value: 'pocket_id',         label: 'Pocket ID' },
  { value: 'subject',           label: 'Matéria (jlpt / refesco / ingles)' },
  { value: 'jlpt_level',        label: 'Nível JLPT (N5–N1)' },
  { value: 'notes',             label: 'Observações' },
] as const

// ── Helpers ───────────────────────────────────────────────────

function blankNode(): FormNode {
  return { id: uid(), title: '', type: 'text', required: true, options: [], logicJumps: [] }
}

// ── QuestionCard (sidebar) ────────────────────────────────────

function QuestionCard({
  node, index, active, onClick, onDelete,
  onDragStart, onDragOver, onDrop, onDragEnd, isDragOver,
}: {
  node:        FormNode
  index:       number
  active:      boolean
  onClick:     () => void
  onDelete:    () => void
  onDragStart: () => void
  onDragOver:  (e: React.DragEvent) => void
  onDrop:      () => void
  onDragEnd:   () => void
  isDragOver:  boolean
}) {
  const { icon: Icon, label, color } = TYPE_META[node.type]
  const isScreen = SCREEN_TYPES.includes(node.type)

  return (
    <div
      draggable
      onClick={onClick}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'group relative flex items-start gap-3 px-4 py-3 cursor-pointer transition-all duration-100',
        active ? 'bg-tint/5' : 'hover:bg-tint/3',
      )}
      style={{
        borderLeft: active ? `2px solid ${color}` : isDragOver ? '2px solid color-mix(in srgb, var(--laranja-acao) 60%, transparent)' : '2px solid transparent',
        background: isDragOver ? 'color-mix(in srgb, var(--laranja-acao) 5%, transparent)' : undefined,
        opacity: 1,
      }}
    >
      <GripVertical className="w-3.5 h-3.5 text-ink-mute mt-0.5 shrink-0 cursor-grab active:cursor-grabbing" />

      <div
        className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5"
        style={{ background: `${alfa(color, 9)}` }}
      >
        <Icon className="w-3 h-3" style={{ color }} />
      </div>

      <div className="flex-1 min-w-0">
        <p className={cn(
          'text-[13px] font-semibold leading-tight truncate',
          active ? 'text-ink' : 'text-ink-sub',
        )}>
          {node.title || <span className="italic text-ink-faint">Sem título</span>}
        </p>
        <p className="text-[13px] mt-0.5" style={{ color: `color-mix(in srgb, ${color} 55%, var(--texto))` }}>{label}</p>
      </div>

      {isScreen ? (
        <span className="text-[13px] font-bold px-1.5 py-0.5 rounded shrink-0"
          style={{ background: `${alfa(color, 9)}`, color: `color-mix(in srgb, ${color} 55%, var(--texto))` }}>
          {node.type === 'welcome' ? 'INTRO' : node.type === 'thankyou' ? 'FIM' : node.type === 'bank-deposit' ? 'DEP' : node.type === 'receipt-upload' ? 'COMP' : node.type === 'stripe-checkout' ? 'PAG' : 'DIN'}
        </span>
      ) : (
        <div className="flex items-center gap-1 shrink-0 mt-0.5">
          <span className="text-[13px] font-mono text-ink-faint">
            {String(index + 1).padStart(2, '0')}
          </span>
          {node.required && (
            <span className="text-[13px] font-bold leading-none" style={{ color: 'var(--erro)' }}>*</span>
          )}
        </div>
      )}

      <button
        onClick={e => { e.stopPropagation(); onDelete() }}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded opacity-0 group-hover:opacity-100
                   text-ink-faint hover:text-[var(--erro)] transition-all"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  )
}

// ── Options editor ────────────────────────────────────────────

function OptionsEditor({ options, onChange }: { options: string[]; onChange: (o: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function add() {
    const val = draft.trim()
    if (!val || options.includes(val)) return
    onChange([...options, val])
    setDraft('')
    inputRef.current?.focus()
  }

  return (
    <div className="flex flex-col gap-2">
      {options.map((opt, i) => (
        <div key={`${opt}-${i}`} className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full shrink-0 border" style={{ borderColor: 'rgba(var(--tint), 0.2)' }} />
          <input
            value={opt}
            onChange={e => onChange(options.map((o, j) => j === i ? e.target.value : o))}
            className="flex-1 px-2.5 py-1.5 rounded-md text-[13px] text-ink placeholder:text-ink-faint outline-none"
            style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.07)' }}
          />
          <button onClick={() => onChange(options.filter((_, j) => j !== i))}
            className="p-1 rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <div className="w-3 h-3 rounded-full shrink-0 border border-dashed" style={{ borderColor: 'color-mix(in srgb, var(--laranja-acao) 40%, transparent)' }} />
        <input
          ref={inputRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') add() }}
          placeholder="Nova opção… (Enter para adicionar)"
          className="flex-1 px-2.5 py-1.5 rounded-md text-[13px] text-ink placeholder:text-ink-faint outline-none bg-transparent"
          style={{ border: '1px dashed rgba(var(--tint), 0.08)' }}
        />
        <button onClick={add}
          className="p-1 rounded transition-colors shrink-0 text-[var(--laranja-texto)] hover:text-ink"
          style={{ background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)' }}>
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  )
}

// ── Logic jump row ────────────────────────────────────────────

function LogicJumpRow({
  jump, options, nodes, nodeId, onChange, onDelete,
}: {
  jump:     LogicJump
  options:  string[]
  nodes:    FormNode[]
  nodeId:   string
  onChange: (j: LogicJump) => void
  onDelete: () => void
}) {
  const targets    = nodes.filter(n => n.id !== nodeId)
  const hasOptions = options.length > 0
  const selCls     = 'px-2.5 py-1.5 rounded-md text-[13px] outline-none appearance-none cursor-pointer'
  const selSty     = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)', color: 'var(--texto)' }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-[13px] font-semibold text-ink-mute shrink-0">SE</span>

      {hasOptions ? (
        <select value={jump.ifOption} onChange={e => onChange({ ...jump, ifOption: e.target.value })}
          className={selCls} style={selSty}>
          <option value="">escolher opção…</option>
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input
          value={jump.ifOption}
          onChange={e => onChange({ ...jump, ifOption: e.target.value })}
          placeholder="resposta contém…"
          className="px-2.5 py-1.5 rounded-md text-[13px] text-ink outline-none placeholder:text-ink-faint"
          style={selSty}
        />
      )}

      <ArrowRight className="w-3.5 h-3.5 text-[var(--laranja-texto)] shrink-0" />
      <span className="text-[13px] font-semibold text-ink-mute shrink-0">ir para</span>
      <select value={jump.jumpToNodeId} onChange={e => onChange({ ...jump, jumpToNodeId: e.target.value })}
        className={selCls} style={selSty}>
        <option value="">escolher pergunta…</option>
        {targets.map(n => (
          <option key={n.id} value={n.id}>
            {String(nodes.indexOf(n) + 1).padStart(2, '0')} — {n.title || 'Sem título'}
          </option>
        ))}
        <option value="__end__">⏹ Finalizar formulário</option>
        <option value="__disqualify__">🚫 Desqualificar lead</option>
      </select>
      <button onClick={onDelete}
        className="p-1 rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0 ml-auto">
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  )
}

// ── Social platform config ────────────────────────────────────

const SOCIAL_PLATFORMS = [
  { id: 'instagram', label: 'Instagram',  Icon: InstagramIcon, placeholder: 'https://instagram.com/seu_perfil' },
  { id: 'whatsapp',  label: 'WhatsApp',   Icon: MessageCircle, placeholder: 'https://wa.me/5511999999999' },
  { id: 'linkedin',  label: 'LinkedIn',   Icon: LinkedinIcon,  placeholder: 'https://linkedin.com/in/seu_perfil' },
  { id: 'youtube',   label: 'YouTube',    Icon: PlayCircle,    placeholder: 'https://youtube.com/@canal' },
  { id: 'tiktok',    label: 'TikTok',     Icon: Music2,        placeholder: 'https://tiktok.com/@perfil' },
  { id: 'telegram',  label: 'Telegram',   Icon: Send,          placeholder: 'https://t.me/perfil' },
  { id: 'website',   label: 'Website',    Icon: Globe,         placeholder: 'https://meusite.com.br' },
]

// ── BankDepositEditor ─────────────────────────────────────────

function BankDepositEditor({ node, nodes, onUpdate }: { node: FormNode; nodes: FormNode[]; onUpdate: (n: FormNode) => void }) {
  const labelCls = 'text-[13px] font-semibold text-ink-mute'
  const inputCls = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'
  const inputSty = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }
  const focusSty = 'color-mix(in srgb, var(--info) 45%, transparent)'
  const blurSty  = 'rgba(var(--tint), 0.08)'

  const [uploadingImg, setUploadingImg] = useState(false)
  const imgFileRef = useRef<HTMLInputElement>(null)

  function setInfo(patch: Partial<BankInfo>) {
    onUpdate({ ...node, bankInfo: { ...node.bankInfo, ...patch } })
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) { toast.error('Imagem muito grande. Máximo 5 MB.'); return }
    setUploadingImg(true)
    try {
      const ext  = file.name.split('.').pop()
      const path = `bank-images/${node.id}.${ext}`
      const { error } = await supabase.storage.from('form-assets').upload(path, file, { upsert: true, contentType: file.type })
      if (error) throw error
      const { data: { publicUrl } } = supabase.storage.from('form-assets').getPublicUrl(path)
      setInfo({ imageUrl: publicUrl })
      toast.success('Imagem enviada!')
    } catch {
      toast.error('Erro ao enviar imagem.')
    } finally {
      setUploadingImg(false)
    }
  }

  const bi = node.bankInfo ?? {}

  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      <div className="flex items-center gap-2 px-4 py-3 rounded-xl"
        style={{ background: 'color-mix(in srgb, var(--info) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--info) 20%, transparent)' }}>
        <Landmark className="w-4 h-4 shrink-0 text-[var(--info)]" />
        <p className="text-[13px] leading-relaxed text-[color-mix(in_srgb,var(--info)_80%,transparent)]">
          Exibe os dados bancários para o lead realizar a transferência.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Título da Tela</label>
        <input value={node.title} onChange={e => onUpdate({ ...node, title: e.target.value })}
          placeholder="Ex: Realize o pagamento" className={inputCls} style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Instrução / Descrição</label>
        <textarea value={node.description ?? ''} onChange={e => onUpdate({ ...node, description: e.target.value })}
          placeholder="Ex: Realize o depósito e envie o comprovante na próxima etapa."
          rows={3}
          className="w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none resize-none transition-colors"
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className={labelCls}>Valores</label>
          <select
            value={bi.currency ?? 'BRL'}
            onChange={e => setInfo({ currency: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg text-[13px] outline-none appearance-none"
            style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)', color: 'var(--texto)' }}
          >
            <option value="BRL">BRL — Real</option>
            <option value="JPY">JPY — Yen</option>
            <option value="USD">USD — Dólar</option>
          </select>
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[13px] text-ink-faint">Matrícula</label>
            <input value={bi.enrollmentAmount ?? ''} onChange={e => setInfo({ enrollmentAmount: e.target.value })}
              placeholder="Ex: 1200.00" className={inputCls} style={inputSty}
              onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
              onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
          </div>
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[13px] text-ink-faint">Mensalidade</label>
            <input value={bi.monthlyAmount ?? ''} onChange={e => setInfo({ monthlyAmount: e.target.value })}
              placeholder="Ex: 250.00" className={inputCls} style={inputSty}
              onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
              onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
          </div>
        </div>
        <p className="text-[13px] text-ink-faint">Use apenas números (ex: 1200.00). A moeda é definida pelo campo acima.</p>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Nome do Beneficiário / 受取人名</label>
        <input value={bi.beneficiaryName ?? ''} onChange={e => setInfo({ beneficiaryName: e.target.value })}
          placeholder="Ex: Bridge Cultural Center" className={inputCls} style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />
      <p className={labelCls}>Dados para Transferência Bancária</p>

      <div className="flex flex-col gap-3">
        <div className="flex gap-3">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[13px] text-ink-faint">Banco</label>
            <input value={bi.bankName ?? ''} onChange={e => setInfo({ bankName: e.target.value })}
              placeholder="Ex: Nubank" className={inputCls} style={inputSty}
              onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
              onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
          </div>
          <div className="flex flex-col gap-1.5" style={{ width: 100 }}>
            <label className="text-[13px] text-ink-faint">Agência</label>
            <input value={bi.agency ?? ''} onChange={e => setInfo({ agency: e.target.value })}
              placeholder="0001" className={inputCls} style={inputSty}
              onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
              onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[13px] text-ink-faint">Conta</label>
            <input value={bi.account ?? ''} onChange={e => setInfo({ account: e.target.value })}
              placeholder="12345-6" className={inputCls} style={inputSty}
              onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
              onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
          </div>
          <div className="flex flex-col gap-1.5" style={{ width: 120 }}>
            <label className="text-[13px] text-ink-faint">Tipo</label>
            <select value={bi.accountType ?? ''} onChange={e => setInfo({ accountType: e.target.value })}
              className="px-2.5 py-2 rounded-lg text-[13px] outline-none appearance-none w-full"
              style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)', color: 'var(--texto)' }}>
              <option value="">Tipo…</option>
              <option value="Corrente">Corrente</option>
              <option value="Poupança">Poupança</option>
            </select>
          </div>
        </div>
      </div>

      {/* Imagem ilustrativa (ex: QR code, dados do banco) */}
      <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />
      <div className="flex flex-col gap-3">
        <label className={labelCls}>Imagem dos Dados Bancários</label>
        <p className="text-[13px] -mt-1" style={{ color: 'var(--texto-mute)' }}>
          Opcional. Use para mostrar um QR code ou print com os dados da conta.
        </p>
        {bi.imageUrl ? (
          <div className="relative rounded-xl overflow-hidden"
            style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }}>
            <img src={bi.imageUrl} alt="Dados bancários" className="w-full object-contain max-h-48" />
            <div className="absolute top-2 right-2 flex gap-1.5">
              <button
                onClick={() => imgFileRef.current?.click()}
                className="px-2.5 py-1 rounded-lg text-[13px] font-semibold transition-all"
                style={{ background: 'rgba(var(--tint), 0.1)', color: 'var(--texto)' }}>
                Trocar
              </button>
              <button
                onClick={() => setInfo({ imageUrl: undefined })}
                className="p-1.5 rounded-lg transition-all"
                style={{ background: 'color-mix(in srgb, var(--erro) 10%, transparent)', color: 'var(--erro)' }}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => imgFileRef.current?.click()}
            disabled={uploadingImg}
            className="w-full flex flex-col items-center justify-center gap-2 rounded-xl py-6 transition-all"
            style={{ background: 'var(--campo)', border: '1px dashed rgba(var(--tint), 0.12)',
              color: uploadingImg ? 'rgba(var(--tint), 0.2)' : 'var(--texto-mute)' }}>
            <ImageIcon className="w-5 h-5" />
            <span className="text-[13px]">
              {uploadingImg ? 'Enviando…' : 'Clique para enviar imagem'}
            </span>
            <span className="text-[13px]" style={{ color: 'var(--texto-mute)' }}>
              PNG, JPG, WebP · máx. 5 MB
            </span>
          </button>
        )}
        <input ref={imgFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden" onChange={handleImageUpload} />
      </div>

      {/* Botão "Pagar depois" */}
      <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-ink-mute" />
          <span className={labelCls}>Opção "Pagar Depois"</span>
        </div>
        <p className="text-[13px] -mt-1" style={{ color: 'var(--texto-mute)' }}>
          Quando preenchido, exibe um segundo botão que permite prosseguir sem pagar agora.
        </p>
        <input
          value={node.payLaterLabel ?? ''}
          onChange={e => onUpdate({ ...node, payLaterLabel: e.target.value || undefined })}
          placeholder="Ex: Prefiro pagar depois"
          className={inputCls} style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }}
        />
        {node.payLaterLabel && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-ink-mute">→ Se clicar em &quot;{node.payLaterLabel}&quot;, ir para</span>
            <select
              value={node.logicJumps.find(j => j.ifOption === 'pay-later')?.jumpToNodeId ?? ''}
              onChange={e => {
                const dest = e.target.value
                const others = node.logicJumps.filter(j => j.ifOption !== 'pay-later')
                const payLaterJumps = dest ? [{ id: uid(), ifOption: 'pay-later', jumpToNodeId: dest }] : []
                onUpdate({ ...node, logicJumps: [...others, ...payLaterJumps] })
              }}
              className="px-2.5 py-1.5 rounded-md text-[13px] outline-none appearance-none cursor-pointer w-full"
              style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)', color: 'var(--texto)' }}
            >
              <option value="">Próxima tela (padrão)</option>
              {nodes.filter(n => n.id !== node.id).map(n => (
                <option key={n.id} value={n.id}>
                  {String(nodes.indexOf(n) + 1).padStart(2, '0')} — {n.title || 'Sem título'}
                </option>
              ))}
              <option value="__end__">⏹ Finalizar formulário</option>
            </select>
          </div>
        )}
      </div>

      <ScreenLogicSection node={node} nodes={nodes} onUpdate={onUpdate} actionLabel='após "Já realizei o pagamento"' />
    </div>
  )
}

// ── PaymentDoneEditor ─────────────────────────────────────────

function PaymentDoneEditor({ node, nodes, onUpdate }: { node: FormNode; nodes: FormNode[]; onUpdate: (n: FormNode) => void }) {
  const labelCls = 'text-[13px] font-semibold text-ink-mute'
  const inputCls = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'
  const inputSty = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }
  const focusSty = 'color-mix(in srgb, var(--ok) 45%, transparent)'
  const blurSty  = 'rgba(var(--tint), 0.08)'

  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      <div className="flex items-center gap-2 px-4 py-3 rounded-xl"
        style={{ background: 'color-mix(in srgb, var(--ok) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--ok) 20%, transparent)' }}>
        <Banknote className="w-4 h-4 shrink-0 text-[var(--ok)]" />
        <p className="text-[13px] leading-relaxed text-[color-mix(in_srgb,var(--ok)_80%,transparent)]">
          Tela de confirmação para pagamento em dinheiro. Exibe uma mensagem e finaliza o formulário.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Título da Tela</label>
        <input value={node.title} onChange={e => onUpdate({ ...node, title: e.target.value })}
          placeholder="Ex: Pagamento em dinheiro confirmado" className={inputCls} style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Mensagem / Instrução</label>
        <textarea value={node.description ?? ''} onChange={e => onUpdate({ ...node, description: e.target.value })}
          placeholder="Ex: Compareça ao local com o valor exato no dia da matrícula."
          rows={4}
          className="w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none resize-none transition-colors"
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <ScreenLogicSection node={node} nodes={nodes} onUpdate={onUpdate} actionLabel="após concluir" />
    </div>
  )
}

// ── StripeCheckoutEditor ──────────────────────────────────────

function StripeCheckoutEditor({ node, onUpdate, allowedPriceIds }: { node: FormNode; onUpdate: (n: FormNode) => void; allowedPriceIds?: string[] }) {
  const labelCls = 'text-[13px] font-semibold text-ink-mute'
  const inputCls = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'
  const inputSty = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }
  const focusSty = 'color-mix(in srgb, var(--cat-roxo) 45%, transparent)'
  const blurSty  = 'rgba(var(--tint), 0.08)'

  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      <div className="flex items-center gap-2 px-4 py-3 rounded-xl"
        style={{ background: 'color-mix(in srgb, var(--cat-roxo) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--cat-roxo) 20%, transparent)' }}>
        <CreditCard className="w-4 h-4 shrink-0" style={{ color: 'color-mix(in srgb, var(--cat-roxo) 70%, var(--texto))' }} />
        <p className="text-[13px] leading-relaxed" style={{ color: 'color-mix(in srgb, var(--cat-roxo) 80%, transparent)' }}>
          Exibe o resumo do pedido e redireciona automaticamente para o checkout do Stripe.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Título da Tela</label>
        <input value={node.title} onChange={e => onUpdate({ ...node, title: e.target.value })}
          placeholder="Ex: Pagamento com Cartão" className={inputCls} style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Descrição</label>
        <textarea value={node.description ?? ''} onChange={e => onUpdate({ ...node, description: e.target.value })}
          placeholder="Ex: Você será redirecionado para o ambiente seguro de pagamento."
          rows={2}
          className="w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none resize-none transition-colors"
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Preço Stripe (opcional)</label>
        <p className="text-[13px] text-ink-faint -mt-1">
          Substitui o preço padrão do produto apenas neste caminho do formulário.
        </p>
        <StripePricePicker
          value={node.stripeCheckoutPriceId ?? ''}
          onChange={(priceId) => onUpdate({ ...node, stripeCheckoutPriceId: priceId })}
          placeholder="Usar preço padrão do produto"
          allowedPriceIds={allowedPriceIds}
        />
        {node.stripeCheckoutPriceId && (
          <button
            onClick={() => onUpdate({ ...node, stripeCheckoutPriceId: undefined })}
            className="text-[13px] text-ink-mute hover:text-[var(--erro)] transition-colors text-left"
          >
            × Remover override de preço
          </button>
        )}
      </div>
    </div>
  )
}

// ── ScreenLogicSection (shared by all screen-type editors) ───

function ScreenLogicSection({ node, nodes, onUpdate, actionLabel }: {
  node:        FormNode
  nodes:       FormNode[]
  onUpdate:    (n: FormNode) => void
  actionLabel: string
}) {
  const targets = nodes.filter(n => n.id !== node.id)
  const jump    = node.logicJumps[0]
  const selSty  = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)', color: 'var(--texto)' }
  const selCls  = 'px-2.5 py-1.5 rounded-md text-[13px] outline-none appearance-none cursor-pointer flex-1'

  function setDest(dest: string) {
    const updated: LogicJump = { id: jump?.id ?? uid(), ifOption: '', jumpToNodeId: dest }
    onUpdate({ ...node, logicJumps: dest ? [updated] : [] })
  }

  return (
    <div className="flex flex-col gap-3">
      <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />
      <div className="flex items-center gap-2">
        <Zap className="w-3.5 h-3.5 text-[var(--laranja-texto)]" />
        <span className="text-[13px] font-semibold text-ink-mute">
          Redirecionar {actionLabel}
        </span>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[13px] font-semibold text-ink-mute shrink-0">→ ir para</span>
        <select value={jump?.jumpToNodeId ?? ''} onChange={e => setDest(e.target.value)}
          className={selCls} style={selSty}>
          <option value="">Próxima tela (padrão)</option>
          {targets.map(n => (
            <option key={n.id} value={n.id}>
              {String(nodes.indexOf(n) + 1).padStart(2, '0')} — {n.title || 'Sem título'}
            </option>
          ))}
          <option value="__end__">⏹ Finalizar formulário</option>
        </select>
        {jump?.jumpToNodeId && (
          <button onClick={() => setDest('')}
            className="p-1 rounded text-ink-faint hover:text-[var(--erro)] transition-colors shrink-0">
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  )
}

// ── ReceiptUploadEditor ───────────────────────────────────────

function ReceiptUploadEditor({ node, nodes, onUpdate }: {
  node:     FormNode
  nodes:    FormNode[]
  onUpdate: (n: FormNode) => void
}) {
  const labelCls = 'text-[13px] font-semibold text-ink-mute'
  const inputCls = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'
  const inputSty = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }
  const focusSty = 'color-mix(in srgb, var(--cat-roxo) 45%, transparent)'
  const blurSty  = 'rgba(var(--tint), 0.08)'
  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      <div className="flex items-center gap-2 px-4 py-3 rounded-xl"
        style={{ background: 'color-mix(in srgb, var(--cat-roxo) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--cat-roxo) 20%, transparent)' }}>
        <Upload className="w-4 h-4 shrink-0 text-[color-mix(in_srgb,var(--cat-roxo)_70%,var(--texto))]" />
        <p className="text-[13px] leading-relaxed text-[color-mix(in_srgb,color-mix(in_srgb,var(--cat-roxo)_70%,var(--texto))_80%,transparent)]">
          O lead faz o upload do comprovante de pagamento. O arquivo é salvo e vinculado ao lead.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Título da Tela</label>
        <input value={node.title} onChange={e => onUpdate({ ...node, title: e.target.value })}
          placeholder="Ex: Envie o comprovante" className={inputCls} style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Instrução</label>
        <textarea value={node.description ?? ''} onChange={e => onUpdate({ ...node, description: e.target.value })}
          placeholder="Ex: Envie a foto ou PDF do comprovante de depósito."
          rows={3}
          className="w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none resize-none transition-colors"
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }} />
      </div>

      <ScreenLogicSection node={node} nodes={nodes} onUpdate={onUpdate} actionLabel="após envio" />
    </div>
  )
}

// ── ScreenEditor (welcome / thankyou) ─────────────────────────

function ScreenEditor({ node, onUpdate }: { node: FormNode; onUpdate: (n: FormNode) => void }) {
  const { color } = TYPE_META[node.type]
  const isWelcome = node.type === 'welcome'
  const labelCls  = 'text-[13px] font-semibold text-ink-mute'
  const inputCls  = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'
  const inputSty  = { background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }
  const focusSty  = 'color-mix(in srgb, var(--laranja-acao) 45%, transparent)'
  const blurSty   = 'rgba(var(--tint), 0.08)'

  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 3 * 1024 * 1024) { toast.error('Imagem muito grande. Máximo 3 MB.'); return }
    setUploading(true)
    try {
      const ext  = file.name.split('.').pop()
      const path = `logos/${node.id}.${ext}`
      const { error } = await supabase.storage.from('form-assets').upload(path, file, { upsert: true, contentType: file.type })
      if (error) throw error
      const { data: { publicUrl } } = supabase.storage.from('form-assets').getPublicUrl(path)
      onUpdate({ ...node, logoUrl: publicUrl })
      toast.success('Logo enviada!')
    } catch {
      toast.error('Erro ao enviar imagem.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      {/* Header hint */}
      <div className="flex items-center gap-2 px-4 py-3 rounded-xl"
        style={{ background: `${alfa(color, 3)}`, border: `1px solid ${alfa(color, 13)}` }}>
        {isWelcome
          ? <Sparkles className="w-4 h-4 shrink-0" style={{ color }} />
          : <CheckCircle className="w-4 h-4 shrink-0" style={{ color }} />}
        <p className="text-[13px] leading-relaxed" style={{ color: `color-mix(in srgb, ${color} 55%, var(--texto))` }}>
          {isWelcome
            ? 'Tela exibida antes das perguntas. Use para contextualizar o formulário.'
            : 'Tela exibida após o término do formulário. Personalize a mensagem de encerramento.'}
        </p>
      </div>

      {/* Logo / Imagem (só welcome) */}
      {isWelcome && (
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Logo / Imagem</label>

          {node.logoUrl ? (
            <div className="relative w-full flex items-center justify-center rounded-xl overflow-hidden"
              style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)', minHeight: 120 }}>
              <img src={node.logoUrl} alt="Logo" className="max-h-28 max-w-full object-contain p-3" />
              <div className="absolute top-2 right-2 flex gap-1.5">
                <button
                  onClick={() => fileRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg text-[13px] font-semibold transition-all"
                  style={{ background: 'rgba(var(--tint), 0.08)', color: 'var(--texto-sub)' }}>
                  Trocar
                </button>
                <button
                  onClick={() => onUpdate({ ...node, logoUrl: undefined })}
                  className="p-1.5 rounded-lg transition-all"
                  style={{ background: 'color-mix(in srgb, var(--erro) 10%, transparent)', color: 'var(--erro)' }}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="w-full flex flex-col items-center justify-center gap-2 rounded-xl py-7 transition-all"
              style={{ background: 'var(--campo)', border: '1px dashed rgba(var(--tint), 0.12)',
                color: uploading ? 'rgba(var(--tint), 0.2)' : 'var(--texto-mute)' }}>
              <ImageIcon className="w-5 h-5" />
              <span className="text-[13px]">
                {uploading ? 'Enviando…' : 'Clique para enviar logo ou imagem'}
              </span>
              <span className="text-[13px]" style={{ color: 'var(--texto-mute)' }}>
                PNG, JPG, WebP · máx. 3 MB
              </span>
            </button>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            className="hidden"
            onChange={handleLogoUpload}
          />
        </div>
      )}

      {/* Título */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>{isWelcome ? 'Título Principal' : 'Título de Encerramento'}</label>
        <input
          value={node.title}
          onChange={e => onUpdate({ ...node, title: e.target.value })}
          placeholder={isWelcome ? 'Ex: Bem-vindo ao Simulado Koukousei!' : 'Ex: Tudo certo! Entraremos em contato.'}
          className={inputCls}
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }}
        />
      </div>

      {/* Descrição */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>{isWelcome ? 'Subtítulo / Descrição' : 'Mensagem'}</label>
        <textarea
          value={node.description ?? ''}
          onChange={e => onUpdate({ ...node, description: e.target.value })}
          placeholder={isWelcome
            ? 'Ex: Responda algumas perguntas e descubra o plano ideal para você.'
            : 'Ex: Nossa equipe analisará suas respostas e entrará em contato em até 24h.'}
          rows={4}
          className="w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none resize-none transition-colors"
          style={inputSty}
          onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
          onBlur={e  => { e.currentTarget.style.borderColor = blurSty }}
        />
      </div>

      {/* Botão CTA (só welcome) */}
      {isWelcome && (
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Texto do Botão</label>
          <input
            value={node.buttonLabel ?? ''}
            onChange={e => onUpdate({ ...node, buttonLabel: e.target.value })}
            placeholder="Ex: Começar agora →"
            className={inputCls}
            style={inputSty}
            onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
            onBlur={e  => { e.currentTarget.style.borderColor = blurSty }}
          />
        </div>
      )}

      {/* Redes Sociais (só thankyou) */}
      {!isWelcome && (
        <div className="flex flex-col gap-3">
          <div>
            <label className={labelCls}>Redes Sociais e Contatos</label>
            <p className="text-[13px] text-ink-faint mt-1">Exibidos como botões na tela final do formulário.</p>
          </div>
          {SOCIAL_PLATFORMS.map(({ id, label, Icon, placeholder }) => {
            const current = node.socialLinks?.find(s => s.platform === id)
            const active  = !!current
            return (
              <div key={id} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg"
                  style={{ background: 'rgba(var(--tint), 0.02)', border: '1px solid rgba(var(--tint), 0.06)' }}>
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? 'var(--laranja-texto)' : 'var(--texto-mute)' }} />
                  <span className="text-[13px] flex-1" style={{ color: active ? 'var(--texto)' : 'var(--texto-mute)' }}>{label}</span>
                  <button
                    onClick={() => {
                      const links = node.socialLinks ?? []
                      onUpdate({ ...node, socialLinks: active
                        ? links.filter(s => s.platform !== id)
                        : [...links, { platform: id, url: '' }]
                      })
                    }}
                    className="relative rounded-full transition-all duration-200 shrink-0"
                    style={{ width: 32, height: 18, background: active ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.1)' }}>
                    <span className="absolute top-0.5 left-0.5 rounded-full bg-superficie transition-transform duration-200"
                      style={{ width: 14, height: 14, transform: active ? 'translateX(14px)' : 'none' }} />
                  </button>
                </div>
                {active && (
                  <input
                    value={current?.url ?? ''}
                    onChange={e => {
                      const links = (node.socialLinks ?? []).map(s =>
                        s.platform === id ? { ...s, url: e.target.value } : s
                      )
                      onUpdate({ ...node, socialLinks: links })
                    }}
                    placeholder={placeholder}
                    className={inputCls}
                    style={inputSty}
                    onFocus={e => { e.currentTarget.style.borderColor = focusSty }}
                    onBlur={e  => { e.currentTarget.style.borderColor = blurSty }}
                  />
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── QuestionEditor (campos de coleta) ─────────────────────────

function QuestionEditor({
  node, nodes, onUpdate, allowedPriceIds,
}: {
  node:             FormNode
  nodes:            FormNode[]
  onUpdate:         (n: FormNode) => void
  allowedPriceIds?: string[]
}) {
  const hasOptions = node.type === 'radio' || node.type === 'select'

  function set<K extends keyof FormNode>(key: K, val: FormNode[K]) {
    onUpdate({ ...node, [key]: val })
  }

  function addJump() {
    const jump: LogicJump = { id: uid(), ifOption: '', jumpToNodeId: '' }
    set('logicJumps', [...node.logicJumps, jump])
  }

  const [pdfUploading, setPdfUploading] = useState(false)
  const pdfRef = useRef<HTMLInputElement>(null)

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.includes('pdf')) { toast.error('Apenas arquivos PDF são aceitos.'); return }
    if (file.size > 10 * 1024 * 1024) { toast.error('PDF muito grande. Máximo 10 MB.'); return }
    setPdfUploading(true)
    try {
      const path = `terms/${node.id}.pdf`
      const { error } = await supabase.storage.from('form-assets').upload(path, file, { upsert: true, contentType: 'application/pdf' })
      if (error) throw error
      const { data: { publicUrl } } = supabase.storage.from('form-assets').getPublicUrl(path)
      onUpdate({ ...node, pdfUrl: publicUrl })
      toast.success('PDF enviado com sucesso!')
    } catch {
      toast.error('Erro ao enviar o PDF.')
    } finally {
      setPdfUploading(false)
    }
  }

  const labelCls = 'text-[13px] font-semibold text-ink-mute'
  const inputCls = 'w-full px-3.5 py-2.5 rounded-lg text-[13px] text-ink placeholder:text-ink-faint outline-none transition-colors'

  const showLogic = !SCREEN_TYPES.includes(node.type)

  return (
    <div className="flex flex-col gap-6 p-6 overflow-y-auto h-full">

      {/* Required toggle */}
      {(() => {
        const isReq = node.required !== false
        return (
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl"
            style={{ background: 'rgba(var(--tint), 0.03)', border: '1px solid rgba(var(--tint), 0.07)' }}>
            <div>
              <p className="text-[13px] font-semibold text-ink">Pergunta obrigatória</p>
              <p className="text-[13px] text-ink-mute mt-0.5">
                {isReq ? 'Impede avançar sem responder' : 'Pode ser pulada pelo respondente'}
              </p>
            </div>
            <button
              onClick={() => set('required', !isReq)}
              className="relative rounded-full transition-all duration-200 shrink-0"
              style={{ width: 36, height: 20, background: isReq ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.1)' }}>
              <span
                className="absolute top-0.5 left-0.5 rounded-full bg-superficie transition-transform duration-200"
                style={{ width: 16, height: 16, transform: isReq ? 'translateX(16px)' : 'none' }}
              />
            </button>
          </div>
        )
      })()}

      {/* Aviso: pergunta de nível depois de um nó de pagamento */}
      {node.mapsTo === 'jlpt_level' && isNodeAfterPayment(node, nodes) && (
        <div className="flex items-start gap-2 px-3.5 py-3 rounded-xl"
          style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning)' }}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--warning)' }} />
          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--warning)' }}>
            Esta pergunta está depois de uma tela de pagamento. A ficha do aluno é criada com as
            respostas enviadas <strong>antes</strong> do pagamento — o nível respondido aqui não vai
            chegar até ela.
          </p>
        </div>
      )}

      {/* Destino na ficha do aluno */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>Preenche na ficha do aluno</label>
        <select
          value={node.mapsTo ?? ''}
          onChange={e => set('mapsTo', e.target.value || undefined)}
          className={inputCls + ' appearance-none cursor-pointer'}
        >
          <option value="">Não transferir</option>
          {STUDENT_FIELD_TARGETS.map(f => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
        <p className="text-[13px] text-ink-mute leading-relaxed">
          Quando o pagamento é confirmado, a resposta desta pergunta vai para o
          campo escolhido na ficha criada automaticamente. Aula, mensalidade e
          status ficam de fora: são decisão da equipe na revisão da matrícula.
        </p>
      </div>

      {/* Título */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>{node.type === 'confirm' ? 'Instrução / Título' : 'Título da Pergunta'}</label>
        <input
          value={node.title}
          onChange={e => set('title', e.target.value)}
          placeholder={node.type === 'confirm' ? 'Ex: Antes de continuar, confirme:' : 'Ex: Qual é o seu nível de japonês?'}
          className={inputCls}
          style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }}
          onFocus={e => { e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--laranja-acao) 45%, transparent)' }}
          onBlur={e  => { e.currentTarget.style.borderColor = 'rgba(var(--tint), 0.08)' }}
        />
      </div>

      {/* Confirm-only: checkbox label + PDF terms */}
      {node.type === 'confirm' && (
        <>
          <div className="flex flex-col gap-2">
            <label className={labelCls}>Texto do Checkbox</label>
            <input
              value={node.description ?? ''}
              onChange={e => set('description', e.target.value)}
              placeholder="Ex: Declaro que li e aceito os termos acima."
              className={inputCls}
              style={{ background: 'var(--campo)', border: '1px solid rgba(var(--tint), 0.08)' }}
              onFocus={e => { e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--laranja-acao) 45%, transparent)' }}
              onBlur={e  => { e.currentTarget.style.borderColor = 'rgba(var(--tint), 0.08)' }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className={labelCls}>PDF de Termos (opcional)</label>
            {node.pdfUrl ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg"
                style={{ background: 'color-mix(in srgb, var(--laranja-acao) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 20%, transparent)' }}>
                <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--laranja-texto)' }} />
                <span className="text-[13px] text-ink flex-1 truncate">
                  {node.pdfUrl.split('/').pop()?.replace(`${node.id}.pdf`, 'termos.pdf') ?? 'termos.pdf'}
                </span>
                <button
                  onClick={() => onUpdate({ ...node, pdfUrl: undefined })}
                  className="text-ink-mute hover:text-ink-sub transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => pdfRef.current?.click()}
                disabled={pdfUploading}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-[13px] text-ink-mute hover:text-ink transition-all disabled:opacity-50"
                style={{ background: 'rgba(var(--tint), 0.03)', border: '1px dashed rgba(var(--tint), 0.12)' }}>
                <Upload className="w-3.5 h-3.5" />
                {pdfUploading ? 'Enviando…' : 'Enviar PDF de termos'}
              </button>
            )}
            <input ref={pdfRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handlePdfUpload} />
            <p className="text-[13px] text-ink-faint leading-relaxed">
              Se enviado, o usuário precisará <strong className="text-ink-mute">abrir o PDF</strong> antes de poder marcar a confirmação.
            </p>
          </div>
        </>
      )}

      {/* Tipo */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>Tipo de Resposta</label>

        {/* Dados pessoais */}
        <p className="text-[13px] text-ink-faint font-semibold -mb-1">Dados Pessoais</p>
        <div className="grid grid-cols-2 gap-1.5">
          {(['name', 'email', 'phone', 'cpf', 'city', 'state'] as NodeType[]).map(type => {
            const meta   = TYPE_META[type]
            const active = node.type === type
            return (
              <button key={type} onClick={() => set('type', type)}
                className={cn(
                  'flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all text-left',
                  active ? 'text-ink' : 'text-ink-mute hover:text-ink',
                )}
                style={{
                  background: active ? `${alfa(meta.color, 8)}` : 'rgba(var(--tint), 0.03)',
                  border: active ? `1px solid ${alfa(meta.color, 21)}` : '1px solid rgba(var(--tint), 0.06)',
                }}>
                <meta.icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? meta.color : undefined }} />
                {meta.label}
              </button>
            )
          })}
        </div>

        {/* Outros campos */}
        <p className="text-[13px] text-ink-faint font-semibold mt-2 -mb-1">Outros</p>
        <div className="grid grid-cols-2 gap-1.5">
          {(['text', 'number', 'date', 'radio', 'select', 'textarea', 'confirm'] as NodeType[]).map(type => {
            const meta   = TYPE_META[type]
            const active = node.type === type
            return (
              <button key={type} onClick={() => set('type', type)}
                className={cn(
                  'flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all text-left',
                  active ? 'text-ink' : 'text-ink-mute hover:text-ink',
                )}
                style={{
                  background: active ? `${alfa(meta.color, 8)}` : 'rgba(var(--tint), 0.03)',
                  border: active ? `1px solid ${alfa(meta.color, 21)}` : '1px solid rgba(var(--tint), 0.06)',
                }}>
                <meta.icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? meta.color : undefined }} />
                {meta.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Opções (radio / select) */}
      {hasOptions && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <label className={labelCls}>Opções de Resposta</label>
            <span className="text-[13px] text-ink-faint">{node.options.length} opção{node.options.length !== 1 ? 'ções' : ''}</span>
          </div>
          <OptionsEditor options={node.options} onChange={opts => set('options', opts)} />

          {/* Allow "Outra" toggle */}
          <div className="flex items-center justify-between px-3 py-2 rounded-lg mt-1"
            style={{ background: 'rgba(var(--tint), 0.02)', border: '1px solid rgba(var(--tint), 0.06)' }}>
            <div>
              <p className="text-[13px] font-medium text-ink">Incluir opção "Outra"</p>
              <p className="text-[13px] text-ink-mute mt-0.5">Permite escrever resposta personalizada</p>
            </div>
            <button
              onClick={() => set('allowOther', !node.allowOther)}
              className="relative rounded-full transition-all duration-200 shrink-0"
              style={{ width: 36, height: 20, background: node.allowOther ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.1)' }}>
              <span
                className="absolute top-0.5 left-0.5 rounded-full bg-superficie transition-transform duration-200"
                style={{ width: 16, height: 16, transform: node.allowOther ? 'translateX(16px)' : 'none' }}
              />
            </button>
          </div>
        </div>
      )}

      {/* Preço por opção (radio / select) — vincula Stripe price a cada alternativa */}
      {hasOptions && node.options.length > 0 && (
        <div className="flex flex-col gap-3">
          <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />
          <div className="flex items-center gap-2">
            <CreditCard className="w-3.5 h-3.5 shrink-0" style={{ color: 'color-mix(in srgb, var(--cat-roxo) 70%, var(--texto))' }} />
            <label className={labelCls}>Preço por Opção (Stripe)</label>
          </div>
          <p className="text-[13px] leading-relaxed -mt-1" style={{ color: 'var(--texto-mute)' }}>
            Opcional. Vincula um Price ID do Stripe a cada alternativa para cobrança dinâmica no checkout.
          </p>
          {node.options.map(opt => {
            const price = node.optionPrices?.[opt]
            return (
              <div key={opt} className="flex flex-col gap-1.5">
                <label className="text-[13px] truncate" style={{ color: 'var(--texto-mute)', maxWidth: 200 }}>{opt}</label>
                <StripePricePicker
                  value={price?.priceId ?? ''}
                  onChange={(priceId, fullPrice) => {
                    set('optionPrices', {
                      ...node.optionPrices,
                      [opt]: {
                        priceId,
                        label:    fullPrice.nickname ?? fullPrice.productName,
                        amount:   fullPrice.amount,
                        currency: fullPrice.currency,
                      },
                    })
                  }}
                  placeholder="Sem preço vinculado"
                  allowedPriceIds={allowedPriceIds}
                />
                {price && (
                  <button
                    onClick={() => {
                      const next = { ...(node.optionPrices ?? {}) }
                      delete next[opt]
                      set('optionPrices', Object.keys(next).length ? next : undefined)
                    }}
                    className="text-[13px] text-left transition-colors"
                    style={{ color: 'var(--texto-mute)' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--erro)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(var(--tint), 0.2)' }}>
                    × Remover preço desta opção
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showLogic && hasOptions && node.options.length > 0 && (
        <div style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }} />
      )}

      {/* Logic jumps — available for all non-personal question types */}
      {showLogic && (
        hasOptions && node.options.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-3 rounded-lg"
            style={{ background: 'rgba(var(--tint), 0.02)', border: '1px dashed rgba(var(--tint), 0.07)' }}>
            <Zap className="w-4 h-4 text-ink-mute shrink-0" />
            <p className="text-[13px] text-ink-faint">
              Adicione pelo menos uma opção para criar lógicas de qualificação.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-[var(--laranja-texto)]" />
                <label className={labelCls}>Regras de Lógica</label>
              </div>
              <button onClick={addJump}
                className="flex items-center gap-1 text-[13px] font-semibold px-2.5 py-1 rounded-md text-[var(--laranja-texto)] transition-colors"
                style={{ background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 20%, transparent)' }}>
                <Plus className="w-3 h-3" /> Adicionar Regra
              </button>
            </div>

            {node.logicJumps.length === 0 ? (
              <div className="flex items-start gap-3 px-4 py-3 rounded-lg"
                style={{ background: 'rgba(var(--tint), 0.02)', border: '1px dashed rgba(var(--tint), 0.07)' }}>
                <MousePointerClick className="w-4 h-4 text-ink-mute shrink-0 mt-0.5" />
                <div>
                  <p className="text-[13px] text-ink-faint">Nenhuma regra ainda. Adicione para criar fluxos condicionais.</p>
                  <p className="text-[13px] text-ink-mute mt-1">
                    Use <strong className="text-ink-faint">Desqualificar lead</strong> para filtrar perfis fora do público-alvo.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {node.logicJumps.map(jump => (
                  <div key={jump.id} className="p-3 rounded-lg"
                    style={{
                      background: jump.jumpToNodeId === '__disqualify__'
                        ? 'color-mix(in srgb, var(--erro) 4%, transparent)'
                        : 'color-mix(in srgb, var(--laranja-acao) 4%, transparent)',
                      border: jump.jumpToNodeId === '__disqualify__'
                        ? '1px solid color-mix(in srgb, var(--erro) 15%, transparent)'
                        : '1px solid color-mix(in srgb, var(--laranja-acao) 12%, transparent)',
                    }}>
                    {jump.jumpToNodeId === '__disqualify__' && (
                      <div className="flex items-center gap-1.5 mb-2">
                        <XCircle className="w-3 h-3 text-[var(--erro)]" />
                        <span className="text-[13px] font-semibold text-[color-mix(in_srgb,var(--erro)_70%,transparent)]">Desqualificação</span>
                      </div>
                    )}
                    <LogicJumpRow
                      jump={jump}
                      options={node.options}
                      nodes={nodes}
                      nodeId={node.id}
                      onChange={updated => set('logicJumps', node.logicJumps.map(j => j.id === jump.id ? updated : j))}
                      onDelete={() => set('logicJumps', node.logicJumps.filter(j => j.id !== jump.id))}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}
    </div>
  )
}

// ── NodeEditor dispatcher ─────────────────────────────────────

function NodeEditor({ node, nodes, onUpdate, allowedPriceIds }: {
  node:             FormNode
  nodes:            FormNode[]
  onUpdate:         (n: FormNode) => void
  allowedPriceIds?: string[]
}) {
  if (node.type === 'bank-deposit')     return <BankDepositEditor     node={node} nodes={nodes} onUpdate={onUpdate} />
  if (node.type === 'receipt-upload')   return <ReceiptUploadEditor   node={node} nodes={nodes} onUpdate={onUpdate} />
  if (node.type === 'payment-done')     return <PaymentDoneEditor     node={node} nodes={nodes} onUpdate={onUpdate} />
  if (node.type === 'stripe-checkout')  return <StripeCheckoutEditor  node={node} onUpdate={onUpdate} allowedPriceIds={allowedPriceIds} />
  if (node.type === 'assessment')       return <AssessmentEditor       node={node} nodes={nodes} onUpdate={onUpdate} />
  if (SCREEN_TYPES.includes(node.type)) {
    return <ScreenEditor node={node} onUpdate={onUpdate} />
  }
  return <QuestionEditor node={node} nodes={nodes} onUpdate={onUpdate} allowedPriceIds={allowedPriceIds} />
}

// ── Empty state ───────────────────────────────────────────────

function EmptyEditor() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-8">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
        style={{ background: 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 12%, transparent)' }}>
        <MousePointerClick className="w-6 h-6 text-[var(--laranja-texto)]" />
      </div>
      <p className="text-[14px] font-semibold text-ink">Selecione uma pergunta</p>
      <p className="text-[13px] text-ink-mute mt-1 max-w-[200px] leading-relaxed">
        Clique em uma pergunta à esquerda para editar seus campos e lógicas.
      </p>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────

interface FormBuilderProps {
  nodes:            FormNode[]
  onChange:         (nodes: FormNode[]) => void
  allowedPriceIds?: string[]
  productId?:       string
}

export default function FormBuilder({ nodes, onChange, allowedPriceIds, productId }: FormBuilderProps) {
  const [selectedId,      setSelectedId]      = useState<string | null>(nodes[0]?.id ?? null)
  const [dragOverId,      setDragOverId]      = useState<string | null>(null)

  const posKey  = productId ? `canvas-pos-${productId}`  : null
  const viewKey = productId ? `canvas-view-${productId}` : null

  const storePositions     = useBuilderStore(s => s.canvasPositions)
  const storeSetPositions  = useBuilderStore(s => s.setCanvasPositions)

  // Fonte de verdade: store (carregado do Supabase via initFromServer).
  // Fallback para localStorage para retrocompatibilidade com posições antigas.
  const [canvasPositions, setCanvasPositions] = useState<CanvasPositions>(() => {
    if (Object.keys(storePositions).length > 0) return storePositions
    if (!posKey) return {}
    try { return JSON.parse(localStorage.getItem(posKey) ?? '{}') } catch { return {} }
  })

  const [view, setViewState] = useState<'list' | 'canvas'>(() => {
    if (!viewKey) return 'list'
    return (localStorage.getItem(viewKey) as 'list' | 'canvas') ?? 'list'
  })

  const setView = useCallback((v: 'list' | 'canvas') => {
    setViewState(v)
    if (viewKey) localStorage.setItem(viewKey, v)
  }, [viewKey])

  const saveCanvasPositions = useCallback((p: CanvasPositions) => {
    setCanvasPositions(p)
    storeSetPositions(p)                                  // persiste no Supabase via auto-save
    if (posKey) localStorage.setItem(posKey, JSON.stringify(p)) // cache local para sessão
  }, [posKey, storeSetPositions])

  const dragIdRef = useRef<string | null>(null)

  const selected    = nodes.find(n => n.id === selectedId) ?? null
  const hasWelcome  = nodes.some(n => n.type === 'welcome')

  const addNode = useCallback(() => {
    const n = blankNode()
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const addWelcome = useCallback(() => {
    if (hasWelcome) return
    const n: FormNode = {
      id: uid(), type: 'welcome',
      title: 'Bem-vindo!', description: 'Responda algumas perguntas rápidas.',
      buttonLabel: 'Começar agora →', options: [], logicJumps: [],
    }
    onChange([n, ...nodes])
    setSelectedId(n.id)
  }, [nodes, onChange, hasWelcome])

  const addThankyou = useCallback(() => {
    const n: FormNode = {
      id: uid(), type: 'thankyou',
      title: 'Tudo certo!', description: 'Suas respostas foram registradas. Nossa equipe entrará em contato em breve.',
      options: [], logicJumps: [],
    }
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const addBankDeposit = useCallback(() => {
    const n: FormNode = {
      id: uid(), type: 'bank-deposit',
      title: 'Realize o pagamento',
      description: 'Realize o depósito e envie o comprovante na próxima etapa.',
      options: [], logicJumps: [],
    }
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const addReceiptUpload = useCallback(() => {
    const n: FormNode = {
      id: uid(), type: 'receipt-upload',
      title: 'Envie o comprovante',
      description: 'Envie a foto ou PDF do comprovante de depósito.',
      options: [], logicJumps: [],
    }
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const addPaymentDone = useCallback(() => {
    const n: FormNode = {
      id: uid(), type: 'payment-done',
      title: 'Pagamento em dinheiro registrado',
      description: 'Compareça ao local com o valor exato no dia da matrícula.',
      options: [], logicJumps: [],
    }
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const addStripeCheckout = useCallback(() => {
    const n: FormNode = {
      id: uid(), type: 'stripe-checkout',
      title: 'Pagamento com Cartão',
      description: 'Você será redirecionado para o ambiente seguro de pagamento.',
      options: [], logicJumps: [],
    }
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const addAssessment = useCallback(() => {
    const n: FormNode = {
      id: uid(), type: 'assessment',
      title: 'Vamos descobrir seu nível',
      mapsTo: 'jlpt_level',
      options: [], logicJumps: [],
      assessment: {
        questions: [{
          id: uid(), title: '',
          options: [
            { id: uid(), label: '', points: 0 },
            { id: uid(), label: '', points: 1 },
          ],
        }],
        bands: [{ minScore: 0, level: 'N5' }],
        showResult: true,
      },
    }
    onChange([...nodes, n])
    setSelectedId(n.id)
  }, [nodes, onChange])

  const deleteNode = useCallback((id: string) => {
    const next = nodes.filter(n => n.id !== id)
    onChange(next)
    if (selectedId === id) setSelectedId(next[0]?.id ?? null)
  }, [nodes, onChange, selectedId])

  const updateNode = useCallback((updated: FormNode) => {
    onChange(nodes.map(n => n.id === updated.id ? updated : n))
  }, [nodes, onChange])

  function handleDrop(targetId: string) {
    const fromId = dragIdRef.current
    if (!fromId || fromId === targetId) { setDragOverId(null); return }
    const from = nodes.findIndex(n => n.id === fromId)
    const to   = nodes.findIndex(n => n.id === targetId)
    if (from === -1 || to === -1) return
    const reordered = [...nodes]
    const [item]    = reordered.splice(from, 1)
    reordered.splice(to, 0, item)
    onChange(reordered)
    dragIdRef.current = null
    setDragOverId(null)
  }

  // Count only real questions (non-screen)
  const questionCount = nodes.filter(n => !SCREEN_TYPES.includes(n.type)).length

  return (
    <div className="flex overflow-hidden rounded-2xl"
      style={{ border: '1px solid rgba(var(--tint), 0.07)', minHeight: 560, height: '100%' }}>

      {/* ── Canvas view ── */}
      {view === 'canvas' && (
        <div className="flex flex-1 overflow-hidden">
          {/* Canvas takes the space minus optional editor panel */}
          <div className="flex-1 relative overflow-hidden">
            {/* View toggle inside canvas */}
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1 p-1 rounded-lg"
              style={{ background: 'var(--superficie)', border: '1px solid rgba(var(--tint), 0.09)', backdropFilter: 'blur(8px)' }}>
              <button
                onClick={() => setView('list')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[13px] font-semibold transition-all"
                style={{ color: 'var(--texto-sub)', background: 'transparent' }}>
                <LayoutList className="w-3.5 h-3.5" /> Lista
              </button>
              <button
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[13px] font-semibold transition-all"
                style={{ color: 'var(--laranja-texto)', background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 25%, transparent)' }}>
                <Workflow className="w-3.5 h-3.5" /> Canvas
              </button>
            </div>
            <FormCanvas
              nodes={nodes}
              selectedId={selectedId}
              onSelect={setSelectedId}
              positions={canvasPositions}
              onPositionsChange={saveCanvasPositions}
              onChange={onChange}
              onAddNode={addNode}
              onAddWelcome={addWelcome}
              onAddThankyou={addThankyou}
              onAddBankDeposit={addBankDeposit}
              onAddReceiptUpload={addReceiptUpload}
              onAddPaymentDone={addPaymentDone}
              onAddStripeCheckout={addStripeCheckout}
              onAddAssessment={addAssessment}
              hasWelcome={hasWelcome}
            />
          </div>

          {/* Editor panel when a node is selected in canvas mode */}
          {selectedId && nodes.find(n => n.id === selectedId) && (
            <div className="w-80 shrink-0 overflow-hidden flex flex-col"
              style={{ background: 'var(--superficie)', borderLeft: '1px solid rgba(var(--tint), 0.07)' }}>
              <div className="flex items-center justify-between px-4 py-2.5 shrink-0"
                style={{ borderBottom: '1px solid rgba(var(--tint), 0.06)' }}>
                <p className="text-[13px] font-semibold text-ink-mute">Editar nó</p>
                <button onClick={() => setSelectedId(null)} className="text-ink-faint hover:text-ink-sub transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                <NodeEditor
                  node={nodes.find(n => n.id === selectedId)!}
                  nodes={nodes}
                  onUpdate={updateNode}
                  allowedPriceIds={allowedPriceIds}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Left: question list (list mode only) ── */}
      {view === 'list' && (
      <>
      <div className="w-72 shrink-0 flex flex-col"
        style={{ background: 'var(--superficie)', borderRight: '1px solid rgba(var(--tint), 0.07)' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 shrink-0"
          style={{ borderBottom: '1px solid rgba(var(--tint), 0.06)' }}>
          <div className="flex items-center gap-2">
            <p className="text-[13px] font-semibold text-ink">Perguntas</p>
            <span className="text-[13px] font-bold px-1.5 py-0.5 rounded"
              style={{ background: 'color-mix(in srgb, var(--laranja-acao) 12%, transparent)', color: 'var(--laranja-texto)' }}>
              {questionCount}
            </span>
          </div>
          {/* View toggle */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-md"
            style={{ background: 'rgba(var(--tint), 0.04)', border: '1px solid rgba(var(--tint), 0.07)' }}>
            <button
              className="flex items-center gap-1 px-2 py-1 rounded text-[13px] font-semibold transition-all"
              style={{ color: 'var(--laranja-texto)', background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)' }}>
              <LayoutList className="w-3 h-3" /> Lista
            </button>
            <button
              onClick={() => setView('canvas')}
              className="flex items-center gap-1 px-2 py-1 rounded text-[13px] font-semibold transition-all"
              style={{ color: 'var(--texto-mute)' }}>
              <Workflow className="w-3 h-3" /> Canvas
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {nodes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <p className="text-[13px] text-ink-faint leading-relaxed">
                Nenhuma pergunta ainda.<br />Adicione abaixo.
              </p>
            </div>
          ) : (
            nodes.map((node, idx) => (
              <QuestionCard
                key={node.id}
                node={node}
                index={idx}
                active={selectedId === node.id}
                isDragOver={dragOverId === node.id}
                onClick={() => setSelectedId(node.id)}
                onDelete={() => deleteNode(node.id)}
                onDragStart={() => { dragIdRef.current = node.id }}
                onDragOver={e => { e.preventDefault(); setDragOverId(node.id) }}
                onDrop={() => handleDrop(node.id)}
                onDragEnd={() => { dragIdRef.current = null; setDragOverId(null) }}
              />
            ))
          )}
        </div>

        {/* Footer actions */}
        <div className="px-3 py-3 shrink-0 flex flex-col gap-2"
          style={{ borderTop: '1px solid rgba(var(--tint), 0.06)' }}>

          <button onClick={addNode}
            className="flex items-center justify-center gap-2 w-full py-2 rounded-lg text-[13px] font-semibold text-[var(--laranja-texto)] transition-all"
            style={{ background: 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 18%, transparent)' }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'color-mix(in srgb, var(--laranja-acao) 14%, transparent)' }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'color-mix(in srgb, var(--laranja-acao) 8%, transparent)' }}>
            <Plus className="w-3.5 h-3.5" /> Adicionar Pergunta
          </button>

          <div className="flex gap-2">
            <button
              onClick={addWelcome}
              disabled={hasWelcome}
              title={hasWelcome ? 'Já existe uma tela de boas-vindas' : 'Adicionar tela inicial'}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              style={{ background: 'color-mix(in srgb, var(--laranja-acao) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--laranja-acao) 20%, transparent)', color: 'var(--laranja-texto)' }}>
              <Sparkles className="w-3 h-3" /> Intro
            </button>
            <button
              onClick={addThankyou}
              title="Adicionar tela final"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all"
              style={{ background: 'color-mix(in srgb, var(--ok) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--ok) 20%, transparent)', color: 'var(--ok)' }}>
              <CheckCircle className="w-3 h-3" /> Final
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={addBankDeposit}
              title="Adicionar tela de dados bancários"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all"
              style={{ background: 'color-mix(in srgb, var(--info) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--info) 20%, transparent)', color: 'var(--info)' }}>
              <Landmark className="w-3 h-3" /> Depósito
            </button>
            <button
              onClick={addReceiptUpload}
              title="Adicionar tela de upload de comprovante"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all"
              style={{ background: 'color-mix(in srgb, var(--cat-roxo) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--cat-roxo) 20%, transparent)', color: 'color-mix(in srgb, var(--cat-roxo) 70%, var(--texto))' }}>
              <Upload className="w-3 h-3" /> Comprovante
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={addPaymentDone}
              title="Adicionar tela de confirmação de pagamento em dinheiro"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all"
              style={{ background: 'color-mix(in srgb, var(--ok) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--ok) 20%, transparent)', color: 'var(--ok)' }}>
              <Banknote className="w-3 h-3" /> Dinheiro
            </button>
            <button
              onClick={addStripeCheckout}
              title="Adicionar tela de checkout com cartão de crédito"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all"
              style={{ background: 'color-mix(in srgb, var(--cat-roxo) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--cat-roxo) 20%, transparent)', color: 'color-mix(in srgb, var(--cat-roxo) 70%, var(--texto))' }}>
              <CreditCard className="w-3 h-3" /> Cartão
            </button>
          </div>
          <button
            onClick={addAssessment}
            title="Adicionar bloco de avaliação de nivelamento"
            className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[13px] font-medium transition-all"
            style={{ background: 'color-mix(in srgb, var(--ok) 5%, transparent)', border: '1px dashed color-mix(in srgb, var(--ok) 20%, transparent)', color: 'var(--ok)' }}>
            <GraduationCap className="w-3 h-3" /> Avaliação
          </button>
        </div>
      </div>

      {/* ── Right: editor ── */}
      <div className="flex-1 overflow-hidden" style={{ background: 'var(--superficie)' }}>
        {selected
          ? <NodeEditor node={selected} nodes={nodes} onUpdate={updateNode} allowedPriceIds={allowedPriceIds} />
          : <EmptyEditor />}
      </div>
    </>
    )}

    </div>
  )
}
