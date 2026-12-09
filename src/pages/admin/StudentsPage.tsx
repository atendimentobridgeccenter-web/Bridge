import Botao from '@/components/ui/Botao'
import Cabecalho from '@/components/ui/Cabecalho'
import { alfa } from '@/lib/alfa'
import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search, X, Plus, RefreshCw, User, GraduationCap,
  Phone, Calendar, BookOpen, Edit2, Trash2, AlertTriangle, Loader2,
  Save, FileText, Link, MapPin, Clock, ArrowUpDown,
  CheckCircle2, PauseCircle, XCircle, Download,
  LayoutGrid, List, UserPlus, Eye,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  useStudents, useCreateStudent, useUpdateStudent, useDeleteStudent,
} from '@/hooks/useStudents'
import type {
  Student, StudentPatch, StudentStatus, StudentSubject,
  JlptLevel, PaymentMethod, CancelReason,
} from '@/hooks/useStudents'
import { useClasses, formatSchedule } from '@/hooks/useClasses'
import { BG_CARD, BG_CARD2, BG_INPUT, BG_PAGE, BORDER, BORDER2, DANGER, INK_FAINT, INK_MUTE, INK_SUB } from '@/lib/theme'
import { TZ } from '@/lib/timezone'

// ── Config ────────────────────────────────────────────────────

const STATUS_CONFIG = {
  rascunho:  { label: 'Rascunho',  color: 'var(--atencao)', bg: 'color-mix(in srgb, var(--atencao) 8%, transparent)', border: 'color-mix(in srgb, var(--atencao) 20%, transparent)',  icon: UserPlus     },
  ativo:     { label: 'Ativo',     color: 'var(--ok)', bg: 'color-mix(in srgb, var(--ok) 8%, transparent)',  border: 'color-mix(in srgb, var(--ok) 18%, transparent)',  icon: CheckCircle2 },
  trancado:  { label: 'Trancado',  color: 'var(--atencao)', bg: 'color-mix(in srgb, var(--atencao) 8%, transparent)',  border: 'color-mix(in srgb, var(--atencao) 20%, transparent)',   icon: PauseCircle  },
  cancelado: { label: 'Cancelado', color: 'var(--erro)', bg: 'color-mix(in srgb, var(--erro) 7%, transparent)',   border: 'color-mix(in srgb, var(--erro) 18%, transparent)',   icon: XCircle      },
}

const SUBJECT_LABEL: Record<StudentSubject, string> = {
  jlpt:    'JLPT',
  refesco: 'Reforço Escolar',
  ingles:  'Inglês',
}

const JLPT_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1']

const SCHOOL_YEARS = [
  'Shougakkou 1', 'Shougakkou 2', 'Shougakkou 3',
  'Shougakkou 4', 'Shougakkou 5', 'Shougakkou 6',
  'Chuugakkou 1', 'Chuugakkou 2', 'Chuugakkou 3',
  'Koukou 1', 'Koukou 2',
]

const CANCEL_REASON_LABEL: Record<CancelReason, string> = {
  financeiro:      'Financeiro',
  horario:         'Horário incompatível',
  mudanca:         'Mudança',
  desistencia:     'Desistência do aluno',
  nao_identificado:'Não identificado',
  outro:           'Outro',
}

const CANCEL_COLORS: Record<CancelReason, string> = {
  financeiro:       'var(--erro)',
  horario:          'var(--atencao)',
  mudanca:          'var(--info)',
  desistencia:      'var(--cat-rosa)',
  nao_identificado: 'var(--texto-mute)',
  outro:            'var(--cat-roxo)',
}

// ── Helpers ───────────────────────────────────────────────────

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))
}

function fmtCurrency(v: number | null) {
  if (v == null) return '—'
  return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' }).format(v)
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}

// ── Donut chart (SVG, no library) ─────────────────────────────

function DonutChart({ data }: { data: { label: string; count: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0)
  if (total === 0) return null

  const r = 54
  const cx = 70; const cy = 70
  const circum = 2 * Math.PI * r

  let offset = 0
  const slices = data.filter(d => d.count > 0).map(d => {
    const pct   = d.count / total
    const dash  = pct * circum
    const gap   = circum - dash
    const slice = { ...d, dash, gap, offset }
    offset += dash
    return slice
  })

  return (
    <div className="flex items-center gap-6 flex-wrap">
      <svg width={140} height={140} viewBox="0 0 140 140">
        {slices.map((s, i) => (
          <circle
            key={i}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={20}
            strokeDasharray={`${s.dash} ${s.gap}`}
            strokeDashoffset={-s.offset}
            style={{ transform: 'rotate(-90deg)', transformOrigin: `${cx}px ${cy}px` }}
          />
        ))}
        <text x={cx} y={cy - 6} textAnchor="middle" fill="var(--texto)" fontSize={22} fontWeight="700">{total}</text>
        <text x={cx} y={cy + 12} textAnchor="middle" fill="var(--texto-mute)" fontSize={10}>cancelamentos</text>
      </svg>

      <div className="flex flex-col gap-2">
        {slices.map((s, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
            <span className="text-[13px] text-ink-sub">{s.label}</span>
            <span className="text-[13px] font-semibold text-ink ml-auto pl-4">{s.count}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Section header for drawer ─────────────────────────────────

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] font-semibold text-ink-faint border-b pb-2"
        style={{ borderColor: BORDER2 }}>
        {title}
      </p>
      {children}
    </div>
  )
}

// ── Field row ─────────────────────────────────────────────────

function InheritedRow({ icon: Icon, value, href }: {
  icon: React.ElementType; value: string; href?: string
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Icon className="w-3 h-3 text-ink-faint shrink-0" />
      {href ? (
        <a href={href} target="_blank" rel="noreferrer"
          className="text-[13px] text-ink-sub hover:text-ink transition-colors truncate">
          {value}
        </a>
      ) : (
        <p className="text-[13px] text-ink-sub truncate">{value}</p>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[13px] font-semibold text-ink-mute">{label}</label>
      {children}
    </div>
  )
}

const inputCls = 'w-full px-3 py-2 rounded-xl text-[13px] text-ink placeholder:text-ink-faint outline-none transition-all'
const inputStyle = { background: BG_INPUT, border: `1px solid ${BORDER}` }
const selectCls = inputCls + ' appearance-none cursor-pointer'

function focusBorder(e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
  (e.target as HTMLElement).style.borderColor = 'color-mix(in srgb, var(--laranja-acao) 45%, transparent)'
}
function blurBorder(e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
  (e.target as HTMLElement).style.borderColor = BORDER
}

// ── Student Drawer (create / edit) ────────────────────────────

const EMPTY: StudentPatch & { student_name: string } = {
  student_name: '',
  responsible_name: '',
  birth_date: '',
  phone_responsible: '',
  phone_student: '',
  email: '',
  address: '',
  start_date: '',
  subject: null,
  jlpt_level: null,
  school_year: '',
  pocket_id: '',
  class_id: null,
  monthly_fee: null,
  payment_method: null,
  deposit_name: '',
  discount_notes: '',
  notes: '',
  status: 'ativo',
  lock_start: '',
  lock_end: '',
  cancel_date: '',
  cancel_reason: null,
  termo_url: '',
}

function StudentDrawer({ student, onClose }: { student: Student | null; onClose: () => void }) {
  const isEdit = !!student
  const createMutation = useCreateStudent()
  const updateMutation = useUpdateStudent()
  // Carrega todas as turmas, não só as ativas: um aluno vinculado a turma
  // encerrada precisa continuar aparecendo no select, senão salvar a ficha
  // apagaria o vínculo sem avisar.
  const { data: allClasses = [] } = useClasses()

  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<StudentPatch & { student_name: string }>(
    student
      ? {
          student_name:      student.student_name,
          responsible_name:  student.responsible_name  ?? '',
          birth_date:        student.birth_date         ?? '',
          phone_responsible: student.phone_responsible  ?? '',
          phone_student:     student.phone_student      ?? '',
          email:             student.email              ?? '',
          address:           student.address            ?? '',
          start_date:        student.start_date         ?? '',
          subject:           student.subject,
          jlpt_level:        student.jlpt_level,
          school_year:       student.school_year        ?? '',
          pocket_id:         student.pocket_id          ?? '',
          class_id:          student.class_id,
          monthly_fee:       student.monthly_fee,
          payment_method:    student.payment_method,
          deposit_name:      student.deposit_name       ?? '',
          discount_notes:    student.discount_notes     ?? '',
          notes:             student.notes              ?? '',
          status:            student.status,
          lock_start:        student.lock_start         ?? '',
          lock_end:          student.lock_end           ?? '',
          cancel_date:       student.cancel_date        ?? '',
          cancel_reason:     student.cancel_reason,
          termo_url:         student.termo_url          ?? '',
        }
      : { ...EMPTY }
  )

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm(f => ({ ...f, [k]: v }))
  }

  const selectedClass = allClasses.find(c => c.id === form.class_id) ?? null
  const classOptions  = allClasses.filter(c => c.status === 'ativa' || c.id === form.class_id)

  async function save() {
    setError(null)
    if (!form.student_name.trim()) {
      setError('Informe o nome do aluno.')
      return
    }
    try {
      if (isEdit && student) {
        await updateMutation.mutateAsync({ id: student.id, patch: form })
      } else {
        await createMutation.mutateAsync(form)
      }
      onClose()
    } catch (e) {
      // Sem este bloco a promise rejeitava sem tratamento: o painel ficava
      // aberto, nada era salvo e nenhuma mensagem aparecia — o usuário via
      // apenas "não funciona".
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a ficha.')
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)' }}
        onClick={onClose} />
      <div className="absolute top-0 right-0 h-full w-full max-w-[560px] flex flex-col"
        style={{ background: BG_CARD2, borderLeft: `1px solid ${BORDER}`, zIndex: 1 }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 shrink-0"
          style={{ borderBottom: `1px solid ${BORDER}` }}>
          <div>
            <p className="text-[15px] font-bold text-ink">
              {isEdit ? 'Editar Aluno' : 'Novo Aluno'}
            </p>
            {isEdit && (
              <p className="text-[13px] text-ink-mute mt-0.5">{student?.student_name}</p>
            )}
          </div>
          <button onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-mute hover:text-ink hover:bg-tint/6 transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-6">

          {/* ── Dados pessoais ── */}
          <DrawerSection title="Dados Pessoais">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nome do aluno *">
                <input className={inputCls} style={inputStyle}
                  value={form.student_name}
                  onChange={e => set('student_name', e.target.value)}
                  onFocus={focusBorder} onBlur={blurBorder}
                  placeholder="Nome completo" />
              </Field>
              <Field label="Nome do responsável">
                <input className={inputCls} style={inputStyle}
                  value={form.responsible_name ?? ''}
                  onChange={e => set('responsible_name', e.target.value)}
                  onFocus={focusBorder} onBlur={blurBorder}
                  placeholder="Nome completo" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Data de nascimento">
                <input type="date" className={inputCls} style={inputStyle}
                  value={form.birth_date ?? ''}
                  onChange={e => set('birth_date', e.target.value || null)}
                  onFocus={focusBorder} onBlur={blurBorder} />
              </Field>
              <Field label="E-mail">
                <input type="email" className={inputCls} style={inputStyle}
                  value={form.email ?? ''}
                  onChange={e => set('email', e.target.value)}
                  onFocus={focusBorder} onBlur={blurBorder}
                  placeholder="email@exemplo.com" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Telefone / WhatsApp do responsável">
                <input className={inputCls} style={inputStyle}
                  value={form.phone_responsible ?? ''}
                  onChange={e => set('phone_responsible', e.target.value)}
                  onFocus={focusBorder} onBlur={blurBorder}
                  placeholder="+81 090-0000-0000" />
              </Field>
              <Field label="Telefone / WhatsApp do aluno">
                <input className={inputCls} style={inputStyle}
                  value={form.phone_student ?? ''}
                  onChange={e => set('phone_student', e.target.value)}
                  onFocus={focusBorder} onBlur={blurBorder}
                  placeholder="Opcional" />
              </Field>
            </div>
            <Field label="Endereço completo">
              <input className={inputCls} style={inputStyle}
                value={form.address ?? ''}
                onChange={e => set('address', e.target.value)}
                onFocus={focusBorder} onBlur={blurBorder}
                placeholder="Cidade, Prefeitura, CEP…" />
            </Field>
          </DrawerSection>

          {/* ── Aulas ── */}
          <DrawerSection title="Aulas">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Data de início">
                <input type="date" className={inputCls} style={inputStyle}
                  value={form.start_date ?? ''}
                  onChange={e => set('start_date', e.target.value || null)}
                  onFocus={focusBorder} onBlur={blurBorder} />
              </Field>
              <Field label="Matéria">
                <select className={selectCls} style={inputStyle}
                  value={form.subject ?? ''}
                  onChange={e => {
                    set('subject', (e.target.value as StudentSubject) || null)
                    set('jlpt_level', null)
                    set('school_year', '')
                  }}
                  onFocus={focusBorder} onBlur={blurBorder}>
                  <option value="">Selecionar…</option>
                  <option value="jlpt">JLPT</option>
                  <option value="refesco">Reforço Escolar</option>
                  <option value="ingles">Inglês</option>
                </select>
              </Field>
            </div>

            {/* Conditional: JLPT level */}
            {form.subject === 'jlpt' && (
              <Field label="Nível JLPT">
                <div className="flex gap-2">
                  {JLPT_LEVELS.map(lv => (
                    <button key={lv} onClick={() => set('jlpt_level', lv === form.jlpt_level ? null : lv)}
                      className="flex-1 py-2 rounded-xl text-[13px] font-semibold transition-all"
                      style={form.jlpt_level === lv
                        ? { background: 'color-mix(in srgb, var(--laranja-acao) 20%, transparent)', color: 'var(--laranja-texto)', border: '1px solid color-mix(in srgb, var(--laranja-acao) 40%, transparent)' }
                        : { background: BG_INPUT, color: 'var(--texto-mute)', border: `1px solid ${BORDER}` }}>
                      {lv}
                    </button>
                  ))}
                </div>
              </Field>
            )}

            {/* Conditional: Reforço Escolar */}
            {form.subject === 'refesco' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Ano escolar">
                  <select className={selectCls} style={inputStyle}
                    value={form.school_year ?? ''}
                    onChange={e => set('school_year', e.target.value)}
                    onFocus={focusBorder} onBlur={blurBorder}>
                    <option value="">Selecionar…</option>
                    {SCHOOL_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </Field>
                <Field label="POCKET ID">
                  <input className={inputCls} style={inputStyle}
                    value={form.pocket_id ?? ''}
                    onChange={e => set('pocket_id', e.target.value)}
                    onFocus={focusBorder} onBlur={blurBorder}
                    placeholder="ID da plataforma" />
                </Field>
              </div>
            )}

            <Field label="Aula">
              <select className={selectCls} style={inputStyle}
                value={form.class_id ?? ''}
                onChange={e => set('class_id', e.target.value || null)}
                onFocus={focusBorder} onBlur={blurBorder}>
                <option value="">Sem aula definida</option>
                {classOptions.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.status === 'encerrada' ? ' (encerrada)' : ''}
                  </option>
                ))}
              </select>
              {classOptions.length === 0 && (
                <p className="text-[13px] text-ink-mute">
                  Nenhuma aula ativa cadastrada — crie em Aulas.
                </p>
              )}
            </Field>

            {selectedClass && (
              <div className="rounded-xl px-3.5 py-3 flex flex-col gap-2"
                style={{ background: BG_INPUT, border: `1px solid ${BORDER}` }}>
                <p className="text-[13px] font-semibold text-ink-faint">
                  Herdado da aula
                </p>
                <div className="flex flex-col gap-1.5">
                  <InheritedRow icon={Clock} value={formatSchedule(selectedClass.sessions)} />
                  <InheritedRow icon={User}  value={selectedClass.teacher?.name ?? 'Sem professor'} />
                  {(selectedClass.modality || selectedClass.unit) && (
                    <InheritedRow icon={MapPin} value={[
                      selectedClass.modality === 'online' ? 'Online'
                        : selectedClass.modality === 'presencial' ? 'Presencial' : null,
                      selectedClass.unit,
                    ].filter(Boolean).join(' · ')} />
                  )}
                  {selectedClass.meet_link && (
                    <InheritedRow icon={Link} value={selectedClass.meet_link} href={selectedClass.meet_link} />
                  )}
                  {selectedClass.classroom_link && (
                    <InheritedRow icon={BookOpen} value={selectedClass.classroom_link} href={selectedClass.classroom_link} />
                  )}
                </div>
                <p className="text-[13px] text-ink-faint leading-relaxed">
                  Para mudar horário, professor ou links, edite a aula — a alteração
                  vale para todos os alunos dela.
                </p>
              </div>
            )}
          </DrawerSection>

          {/* ── Financeiro ── */}
          <DrawerSection title="Financeiro">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Valor da mensalidade (¥)">
                <input type="number" className={inputCls} style={inputStyle}
                  value={form.monthly_fee ?? ''}
                  onChange={e => set('monthly_fee', e.target.value ? Number(e.target.value) : null)}
                  onFocus={focusBorder} onBlur={blurBorder}
                  placeholder="0" min={0} />
              </Field>
              <Field label="Forma de pagamento">
                <select className={selectCls} style={inputStyle}
                  value={form.payment_method ?? ''}
                  onChange={e => set('payment_method', (e.target.value as PaymentMethod) || null)}
                  onFocus={focusBorder} onBlur={blurBorder}>
                  <option value="">Selecionar…</option>
                  <option value="deposito">Depósito bancário</option>
                  <option value="dinheiro">Em dinheiro</option>
                  <option value="stripe">Stripe</option>
                </select>
              </Field>
            </div>
            <Field label="Nome exibido no depósito">
              <input className={inputCls} style={inputStyle}
                value={form.deposit_name ?? ''}
                onChange={e => set('deposit_name', e.target.value)}
                onFocus={focusBorder} onBlur={blurBorder}
                placeholder={form.responsible_name?.trim() || 'Nome que aparece no extrato'} />
            </Field>
            <Field label="Descontos aplicados">
              <input className={inputCls} style={inputStyle}
                value={form.discount_notes ?? ''}
                onChange={e => set('discount_notes', e.target.value)}
                onFocus={focusBorder} onBlur={blurBorder}
                placeholder="Ex: 10% desconto irmão" />
            </Field>
            <Field label="Notas">
              <textarea
                className={inputCls + ' resize-none'} style={{ ...inputStyle, minHeight: 72 }}
                value={form.notes ?? ''}
                onChange={e => set('notes', e.target.value)}
                onFocus={focusBorder} onBlur={blurBorder}
                placeholder="Observações gerais…" />
            </Field>
          </DrawerSection>

          {/* ── Status ── */}
          <DrawerSection title="Status">
            <div className="flex gap-2">
              {(['rascunho', 'ativo', 'trancado', 'cancelado'] as StudentStatus[]).map(s => {
                const cfg = STATUS_CONFIG[s]
                const Icon = cfg.icon
                return (
                  <button key={s} onClick={() => set('status', s)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-[13px] font-semibold transition-all"
                    style={form.status === s
                      ? { background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }
                      : { background: BG_INPUT, color: 'var(--texto-mute)', border: `1px solid ${BORDER}` }}>
                    <Icon className="w-3.5 h-3.5" /> {cfg.label}
                  </button>
                )
              })}
            </div>

            {form.status === 'trancado' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Início do trancamento">
                  <input type="date" className={inputCls} style={inputStyle}
                    value={form.lock_start ?? ''}
                    onChange={e => set('lock_start', e.target.value || null)}
                    onFocus={focusBorder} onBlur={blurBorder} />
                </Field>
                <Field label="Fim do trancamento">
                  <input type="date" className={inputCls} style={inputStyle}
                    value={form.lock_end ?? ''}
                    onChange={e => set('lock_end', e.target.value || null)}
                    onFocus={focusBorder} onBlur={blurBorder} />
                </Field>
              </div>
            )}

            {form.status === 'cancelado' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Data de cancelamento">
                  <input type="date" className={inputCls} style={inputStyle}
                    value={form.cancel_date ?? ''}
                    onChange={e => set('cancel_date', e.target.value || null)}
                    onFocus={focusBorder} onBlur={blurBorder} />
                </Field>
                <Field label="Motivo">
                  <select className={selectCls} style={inputStyle}
                    value={form.cancel_reason ?? ''}
                    onChange={e => set('cancel_reason', (e.target.value as CancelReason) || null)}
                    onFocus={focusBorder} onBlur={blurBorder}>
                    <option value="">Selecionar…</option>
                    {(Object.entries(CANCEL_REASON_LABEL) as [CancelReason, string][]).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
          </DrawerSection>

          {/* ── Documento ── */}
          <DrawerSection title="Documentos">
            <Field label="Link do Termo de Adesão (PDF)">
              <input className={inputCls} style={inputStyle}
                value={form.termo_url ?? ''}
                onChange={e => set('termo_url', e.target.value)}
                onFocus={focusBorder} onBlur={blurBorder}
                placeholder="https://drive.google.com/…" />
            </Field>
          </DrawerSection>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex flex-col gap-3 shrink-0" style={{ borderTop: `1px solid ${BORDER}` }}>
          {error && (
            <p className="text-[13px] flex items-start gap-1.5" style={{ color: DANGER }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {error}
            </p>
          )}
          <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl text-[13px] font-medium text-ink-mute transition-all"
            style={{ background: BG_INPUT, border: `1px solid ${BORDER}` }}>
            Cancelar
          </button>
          <button onClick={save} disabled={isPending || !form.student_name.trim()}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-on-laranja transition-all disabled:opacity-50"
            style={{ background: 'var(--laranja-acao)' }}>
            {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isEdit ? 'Salvar alterações' : 'Cadastrar aluno'}
          </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Delete confirm ────────────────────────────────────────────

function DeleteConfirm({ student, onClose }: { student: Student; onClose: () => void }) {
  const deleteMutation = useDeleteStudent()
  async function confirm() {
    await deleteMutation.mutateAsync(student.id)
    onClose()
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
        onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl p-6 flex flex-col gap-4 z-10"
        style={{ background: BG_CARD2, border: `1px solid ${BORDER}` }}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'color-mix(in srgb, var(--erro) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--erro) 20%, transparent)' }}>
            <AlertTriangle className="w-5 h-5 text-[var(--erro)]" />
          </div>
          <div>
            <p className="text-[14px] font-bold text-ink">Excluir aluno?</p>
            <p className="text-[13px] text-ink-mute mt-0.5">Esta ação não pode ser desfeita.</p>
          </div>
        </div>
        <p className="text-[13px] text-ink-sub">
          <strong className="text-ink">{student.student_name}</strong> será removido permanentemente.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl text-[13px] font-medium text-ink-mute"
            style={{ background: BG_INPUT, border: `1px solid ${BORDER}` }}>
            Cancelar
          </button>
          <button onClick={confirm} disabled={deleteMutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-texto"
            style={{ background: 'var(--erro)' }}>
            {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Excluir
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Student row ───────────────────────────────────────────────

function StudentRow({ student, onOpen, onEdit, onDelete }: {
  student: Student; onOpen: () => void; onEdit: () => void; onDelete: () => void
}) {
  const cfg = STATUS_CONFIG[student.status]
  const Icon = cfg.icon

  const subjectLabel = student.subject ? SUBJECT_LABEL[student.subject] : null
  const levelLabel   = student.subject === 'jlpt' && student.jlpt_level
    ? student.jlpt_level
    : student.subject === 'refesco' && student.school_year
      ? student.school_year
      : null

  return (
    <tr className="group border-b transition-colors duration-100"
      style={{ borderColor: BORDER2 }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = BG_CARD2 }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}>

      {/* Aluno / Responsável */}
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-bold shrink-0"
            style={{ background: 'color-mix(in srgb, var(--laranja-acao) 10%, transparent)', color: 'var(--laranja-texto)' }}>
            {initials(student.student_name)}
          </div>
          <div className="min-w-0">
            <button onClick={onOpen}
              className="text-[13px] font-semibold text-ink truncate leading-tight text-left hover:underline decoration-white/30 underline-offset-2 max-w-full">
              {student.student_name}
            </button>
            {student.responsible_name && (
              <p className="text-[13px] text-ink-mute truncate mt-0.5 flex items-center gap-1">
                <User className="w-2.5 h-2.5 shrink-0" /> {student.responsible_name}
              </p>
            )}
            {(student.phone_responsible ?? student.phone_student) && (
              <p className="text-[13px] text-ink-mute truncate mt-0.5 flex items-center gap-1 tabular-nums">
                <Phone className="w-2.5 h-2.5 shrink-0" />
                {student.phone_responsible ?? student.phone_student}
              </p>
            )}
          </div>
        </div>
      </td>

      {/* Matéria / Nível */}
      <td className="px-5 py-3.5">
        {subjectLabel ? (
          <div>
            <p className="text-[13px] font-medium text-ink">{subjectLabel}</p>
            {levelLabel && <p className="text-[13px] text-ink-mute mt-0.5">{levelLabel}</p>}
          </div>
        ) : <span className="text-[13px] text-ink-faint">—</span>}
      </td>

      {/* Professor */}
      <td className="px-5 py-3.5">
        <p className="text-[13px] text-ink-sub truncate max-w-[130px]">
          {student.class?.teacher?.name ?? '—'}
        </p>
      </td>

      {/* Horário */}
      <td className="px-5 py-3.5">
        <p className="text-[13px] text-ink-sub tabular-nums">
          {student.class ? formatSchedule(student.class.sessions) : '—'}
        </p>
        {student.class && (
          <p className="text-[13px] text-ink-faint truncate max-w-[130px] mt-0.5">
            {student.class.name}
          </p>
        )}
      </td>

      {/* Mensalidade */}
      <td className="px-5 py-3.5">
        <p className="text-[13px] font-semibold text-ink tabular-nums">{fmtCurrency(student.monthly_fee)}</p>
        {student.payment_method && (
          <p className="text-[13px] text-ink-faint mt-0.5 capitalize">
            {student.payment_method === 'deposito' ? 'Depósito' : student.payment_method === 'dinheiro' ? 'Dinheiro' : 'Stripe'}
          </p>
        )}
        {student.lead && student.lead.payment_status !== 'none' && (
          <p className="text-[13px] font-semibold mt-0.5"
            style={{ color: student.lead.payment_status === 'confirmed' ? 'var(--ok)' : 'var(--atencao)' }}>
            {student.lead.payment_status === 'confirmed' ? 'Pago' : 'Em aberto'}
          </p>
        )}
      </td>

      {/* Início */}
      <td className="px-5 py-3.5">
        <p className="text-[13px] text-ink-mute">{fmtDate(student.start_date)}</p>
      </td>

      {/* Status */}
      <td className="px-5 py-3.5">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold"
          style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}>
          <Icon className="w-3 h-3" /> {cfg.label}
        </span>
        {student.status === 'cancelado' && student.cancel_reason && (
          <p className="text-[13px] text-ink-faint mt-1">
            {CANCEL_REASON_LABEL[student.cancel_reason]}
          </p>
        )}
        {student.status === 'trancado' && student.lock_end && (
          <p className="text-[13px] text-ink-faint mt-1">até {fmtDate(student.lock_end)}</p>
        )}
      </td>

      {/* Actions */}
      <td className="px-4 py-3.5" style={{ width: 88 }}>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all justify-end">
          <button onClick={onOpen}
            className="p-1.5 rounded-lg text-ink-mute hover:text-[var(--laranja-texto)] hover:bg-[color-mix(in_srgb,var(--atencao)_10%,transparent)] transition-colors"
            title="Ver histórico">
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button onClick={onEdit}
            className="p-1.5 rounded-lg text-ink-mute hover:text-[var(--info)] hover:bg-[color-mix(in_srgb,var(--info)_10%,transparent)] transition-colors"
            title="Editar">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          {student.termo_url && (
            <a href={student.termo_url} target="_blank" rel="noopener noreferrer"
              className="p-1.5 rounded-lg text-ink-mute hover:text-[var(--ok)] hover:bg-[color-mix(in_srgb,var(--ok)_10%,transparent)] transition-colors"
              title="Termo de Adesão">
              <FileText className="w-3.5 h-3.5" />
            </a>
          )}
          <button onClick={onDelete}
            className="p-1.5 rounded-lg text-ink-mute hover:text-[var(--erro)] hover:bg-[color-mix(in_srgb,var(--erro)_10%,transparent)] transition-colors"
            title="Excluir">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  )
}

// ── Turmas view ───────────────────────────────────────────────

function TurmasView({
  students,
  onOpen,
}: {
  students: Student[]
  onOpen: (s: Student) => void
}) {
  type ClassGroup = {
    key: string
    name: string
    schedule: string
    teacher: string
    capacity: number | null
    students: Student[]
  }

  // Agrupa pela turma vinculada, não por semelhança de texto: dois alunos na
  // mesma turma caem no mesmo grupo mesmo que algo tenha sido digitado diferente,
  // e alunos sem turma aparecem juntos para realocação em vez de desaparecerem.
  const groups = useMemo<ClassGroup[]>(() => {
    const map = new Map<string, ClassGroup>()
    for (const s of students) {
      const key = s.class_id ?? '__sem_turma__'
      if (!map.has(key)) {
        map.set(key, {
          key,
          name:     s.class?.name ?? 'Sem aula',
          schedule: s.class ? formatSchedule(s.class.sessions) : '—',
          teacher:  s.class?.teacher?.name ?? 'Sem professor',
          capacity: s.class?.capacity ?? null,
          students: [],
        })
      }
      map.get(key)!.students.push(s)
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === '__sem_turma__') return 1
      if (b.key === '__sem_turma__') return -1
      return b.students.length - a.students.length
    })
  }, [students])

  if (groups.length === 0) return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <GraduationCap className="w-10 h-10 text-ink-mute" />
      <p className="text-[13px]" style={{ color: INK_FAINT }}>Nenhuma aula encontrada</p>
    </div>
  )

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {groups.map(group => (
        <div
          key={group.key}
          className="rounded-2xl overflow-hidden"
          style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
        >
          {/* Group header */}
          <div className="px-4 py-3.5" style={{ borderBottom: `1px solid ${BORDER2}` }}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-ink truncate">
                  {group.name}
                </p>
                <p className="text-[13px] mt-0.5 truncate tabular-nums" style={{ color: INK_MUTE }}>
                  {group.schedule} · {group.teacher}
                </p>
              </div>
              <div
                className="flex items-center justify-center min-w-8 h-8 px-2 rounded-xl shrink-0 text-[13px] font-bold tabular-nums"
                style={
                  group.capacity != null && group.students.length >= group.capacity
                    ? { background: 'color-mix(in srgb, var(--erro) 10%, transparent)',  color: 'var(--erro)' }
                    : { background: 'color-mix(in srgb, var(--ok) 10%, transparent)', color: 'var(--ok)' }
                }
              >
                {group.students.length}
                {group.capacity != null && (
                  <span className="text-ink-faint font-medium">/{group.capacity}</span>
                )}
              </div>
            </div>
          </div>

          {/* Students */}
          <div className="flex flex-col">
            {group.students.map((s, i) => {
              const cfg = STATUS_CONFIG[s.status]
              return (
                <div
                  key={s.id}
                  className="group flex items-center gap-3 px-4 py-2.5 transition-all hover:bg-tint/[0.02] cursor-pointer"
                  style={{ borderBottom: i < group.students.length - 1 ? `1px solid ${BORDER2}` : 'none' }}
                  onClick={() => onOpen(s)}
                >
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[13px] font-bold"
                    style={{ background: `${alfa(cfg.color, 9)}`, color: cfg.color }}
                  >
                    {initials(s.student_name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-[var(--texto)] truncate">{s.student_name}</p>
                    {s.jlpt_level && (
                      <p className="text-[13px]" style={{ color: INK_MUTE }}>{s.jlpt_level}</p>
                    )}
                  </div>
                  {s.monthly_fee != null && (
                    <p className="text-[13px] tabular-nums shrink-0" style={{ color: INK_SUB }}>
                      {new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' }).format(s.monthly_fee)}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────

type SortKey = 'nome' | 'inicio'

export default function StudentsPage() {
  const navigate = useNavigate()
  const [statusTab,     setStatusTab]     = useState<StudentStatus>('ativo')
  const [search,        setSearch]        = useState('')
  const [sortBy,        setSortBy]        = useState<SortKey>('nome')
  const [showDrawer,    setShowDrawer]    = useState(false)
  const [editStudent,   setEditStudent]   = useState<Student | null>(null)
  const [deleteStudent, setDeleteStudent] = useState<Student | null>(null)
  const [view,          setView]          = useState<'lista' | 'turmas'>('lista')

  const { data: allStudents = [], isLoading, isFetching, refetch } = useStudents()

  const counts = useMemo(() => ({
    ativo:     allStudents.filter(s => s.status === 'ativo').length,
    trancado:  allStudents.filter(s => s.status === 'trancado').length,
    cancelado: allStudents.filter(s => s.status === 'cancelado').length,
  }), [allStudents])

  const filtered = useMemo(() => {
    let list = allStudents.filter(s => s.status === statusTab)

    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(s =>
        s.student_name.toLowerCase().includes(q) ||
        (s.responsible_name ?? '').toLowerCase().includes(q) ||
        (s.email ?? '').toLowerCase().includes(q) ||
        (s.phone_responsible ?? '').includes(q) ||
        (s.phone_student ?? '').includes(q) ||
        (s.class?.name ?? '').toLowerCase().includes(q) ||
        (s.class?.teacher?.name ?? '').toLowerCase().includes(q)
      )
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'inicio') {
        const ta = a.start_date ? new Date(a.start_date).getTime() : 0
        const tb = b.start_date ? new Date(b.start_date).getTime() : 0
        return tb - ta
      }
      return a.student_name.localeCompare(b.student_name, 'pt-BR')
    })
  }, [allStudents, statusTab, search, sortBy])

  // Cancellation chart data
  const cancelChart = useMemo(() => {
    const cancelled = allStudents.filter(s => s.status === 'cancelado')
    const tally: Record<string, number> = {}
    for (const s of cancelled) {
      const k = s.cancel_reason ?? 'nao_identificado'
      tally[k] = (tally[k] ?? 0) + 1
    }
    return (Object.entries(CANCEL_REASON_LABEL) as [CancelReason, string][]).map(([k, label]) => ({
      label,
      count: tally[k] ?? 0,
      color: CANCEL_COLORS[k],
    })).filter(d => d.count > 0)
  }, [allStudents])

  function exportCSV() {
    const header = ['Aluno','Responsável','Nascimento','Tel Responsável','Tel Aluno','Email','Endereço',
      'Início','Matéria','Nível/Ano','Aula','Professor','Horário','Modalidade',
      'Nome no depósito','Mensalidade','Pagamento','Status','Motivo cancelamento']
    const rows = filtered.map(s => [
      s.student_name, s.responsible_name ?? '', s.birth_date ?? '',
      s.phone_responsible ?? '', s.phone_student ?? '', s.email ?? '', s.address ?? '',
      s.start_date ?? '', s.subject ? SUBJECT_LABEL[s.subject] : '',
      s.jlpt_level ?? s.school_year ?? '',
      s.class?.name ?? '', s.class?.teacher?.name ?? '',
      s.class ? formatSchedule(s.class.sessions) : '', s.class?.modality ?? '',
      s.deposit_name ?? '',
      s.monthly_fee?.toString() ?? '', s.payment_method ?? '',
      STATUS_CONFIG[s.status].label,
      s.cancel_reason ? CANCEL_REASON_LABEL[s.cancel_reason] : '',
    ])
    const csv  = [header, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a'); a.href = url; a.download = 'alunos.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="flex flex-col min-h-full" style={{ background: BG_PAGE }}>
        <div className="max-w-7xl w-full mx-auto px-8 py-8 flex flex-col gap-6">

          {/* Header */}
          <Cabecalho
            titulo="Alunos"
            descricao={<>
              Cadastro e controle de alunos
            </>}
            acoes={<>
            <div className="flex items-center gap-2">
              {/* View toggle */}
              <div className="flex items-center rounded-xl overflow-hidden"
                style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
                <button
                  onClick={() => setView('lista')}
                  title="Vista em lista"
                  className="flex items-center justify-center px-2.5 py-2 transition-all cursor-pointer"
                  style={view === 'lista'
                    ? { background: 'rgba(var(--tint), 0.07)', color: 'var(--texto)' }
                    : { color: 'var(--texto-mute)' }}>
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setView('turmas')}
                  title="Vista por aulas"
                  className="flex items-center justify-center px-2.5 py-2 transition-all cursor-pointer"
                  style={view === 'turmas'
                    ? { background: 'rgba(var(--tint), 0.07)', color: 'var(--ok)' }
                    : { color: 'var(--texto-mute)' }}>
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
              <Botao onClick={exportCSV}>
                <Download className="w-4 h-4" /> Exportar CSV
              </Botao>
              <Botao variante="primario" onClick={() => { setEditStudent(null); setShowDrawer(true) }}>
                <Plus className="w-4 h-4" /> Novo Aluno
              </Botao>
            </div>
            </>}
          />

          {/* Status tabs */}
          <div className="flex items-center gap-2 flex-wrap">
            {(['rascunho', 'ativo', 'trancado', 'cancelado'] as StudentStatus[]).map(s => {
              const cfg  = STATUS_CONFIG[s]
              const Icon = cfg.icon
              const active = statusTab === s
              return (
                <button
                  key={s}
                  onClick={() => setStatusTab(s)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-medium transition-all"
                  style={active
                    ? { background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }
                    : { background: BG_CARD, border: `1px solid ${BORDER}`, color: 'var(--texto-mute)' }}>
                  <Icon className="w-3.5 h-3.5" />
                  {cfg.label}
                  <span className={cn(
                    'ml-1 px-1.5 py-0.5 rounded-md text-[13px] font-bold tabular-nums',
                    active ? '' : 'text-ink-mute'
                  )}
                    style={active ? { background: 'rgba(0,0,0,0.2)', color: cfg.color } : { background: 'rgba(var(--tint), 0.06)', color: 'var(--texto-mute)' }}>
                    {counts[s]}
                  </span>
                </button>
              )
            })}

            {/* Refresh */}
            <button onClick={() => refetch()}
              className="p-2 rounded-xl text-ink-faint hover:text-ink-sub hover:bg-tint/5 transition-all ml-auto"
              title="Atualizar">
              <RefreshCw className={cn('w-4 h-4', isFetching && 'animate-spin')} />
            </button>
          </div>

          {/* Cancellation chart — only when tab = cancelado */}
          {statusTab === 'cancelado' && cancelChart.length > 0 && (
            <div className="rounded-2xl p-6 flex flex-col gap-4"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <p className="text-[13px] font-semibold text-ink-faint">
                Motivos de Cancelamento
              </p>
              <DonutChart data={cancelChart} />
            </div>
          )}

          {/* Search + Sort */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl flex-1 min-w-[220px]"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <Search className="w-4 h-4 text-ink-faint shrink-0" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nome do aluno ou responsável…"
                className="flex-1 bg-transparent outline-none text-[13px] text-ink placeholder:text-ink-faint"
              />
              {search && (
                <button onClick={() => setSearch('')} className="text-ink-faint hover:text-ink-sub transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort toggle */}
            <div className="flex items-center rounded-xl overflow-hidden"
              style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
              <button
                onClick={() => setSortBy('nome')}
                className="flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium transition-all"
                style={sortBy === 'nome'
                  ? { background: 'rgba(var(--tint), 0.07)', color: 'var(--texto)' }
                  : { color: 'var(--texto-mute)' }}>
                <ArrowUpDown className="w-3 h-3" /> Nome
              </button>
              <button
                onClick={() => setSortBy('inicio')}
                className="flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium transition-all"
                style={sortBy === 'inicio'
                  ? { background: 'rgba(var(--tint), 0.07)', color: 'var(--texto)' }
                  : { color: 'var(--texto-mute)' }}>
                <Calendar className="w-3 h-3" /> Data de Início
              </button>
            </div>
          </div>

          {/* View: Turmas */}
          {view === 'turmas' && !isLoading && (
            <TurmasView
              students={filtered}
              onOpen={s => navigate(`/admin/alunos/${s.id}`)}
            />
          )}

          {/* View: Lista (Table) */}
          {(view === 'lista' || isLoading) && (
          <div className="rounded-2xl overflow-hidden" style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
            {isLoading ? (
              <div className="flex items-center justify-center py-20">
                <div className="w-5 h-5 rounded-full border-2 border-[var(--laranja-acao)] border-t-transparent animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{ background: 'rgba(var(--tint), 0.04)', border: `1px solid ${BORDER}` }}>
                  <GraduationCap className="w-5 h-5 text-ink-faint" />
                </div>
                <div className="text-center">
                  <p className="text-[14px] font-medium text-ink-mute">
                    {search ? 'Nenhum aluno encontrado' : `Nenhum aluno ${STATUS_CONFIG[statusTab].label.toLowerCase()}`}
                  </p>
                  {!search && statusTab === 'ativo' && (
                    <button
                      onClick={() => { setEditStudent(null); setShowDrawer(true) }}
                      className="text-[13px] text-[var(--laranja-texto)] hover:underline mt-2">
                      Cadastrar primeiro aluno
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(var(--tint), 0.05)' }}>
                      {['Aluno / Responsável', 'Matéria', 'Professor', 'Horário', 'Mensalidade', 'Início', 'Status', ''].map((h, i) => (
                        <th key={i} className="text-left px-5 py-3.5 text-[13px] font-semibold"
                          style={{ color: 'var(--texto-mute)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(student => (
                      <StudentRow
                        key={student.id}
                        student={student}
                        onOpen={() => navigate(`/admin/alunos/${student.id}`)}
                        onEdit={() => { setEditStudent(student); setShowDrawer(true) }}
                        onDelete={() => setDeleteStudent(student)}
                      />
                    ))}
                  </tbody>
                </table>

                <div className="px-5 py-3 flex items-center justify-between"
                  style={{ borderTop: '1px solid rgba(var(--tint), 0.05)' }}>
                  <p className="text-[13px] text-ink-faint">
                    {filtered.length} aluno{filtered.length !== 1 ? 's' : ''} {STATUS_CONFIG[statusTab].label.toLowerCase()}{search ? ` · filtro: "${search}"` : ''}
                  </p>
                  <p className="text-[13px] text-ink-mute">
                    {isFetching ? 'Atualizando…' : 'Dados em tempo real'}
                  </p>
                </div>
              </div>
            )}
          </div>
          )}

        </div>
      </div>

      {(showDrawer || editStudent) && (
        <StudentDrawer
          student={editStudent}
          onClose={() => { setShowDrawer(false); setEditStudent(null) }}
        />
      )}
      {deleteStudent && (
        <DeleteConfirm
          student={deleteStudent}
          onClose={() => setDeleteStudent(null)}
        />
      )}
    </>
  )
}
