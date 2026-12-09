import Cabecalho from '@/components/ui/Cabecalho'
import { useState, useMemo } from 'react'
import {
  Plus, X, Edit2, Trash2, RefreshCw, Loader2,
  CalendarDays, Users, User, Clock, MapPin, Link as LinkIcon, Search, Palette,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  useClasses, useCreateClass, useUpdateClass, useDeleteClass,
  useProductsForClasses, WEEKDAYS, formatSchedule,
} from '@/hooks/useClasses'
import type { ClassRow, ClassPatch, ClassStatus, SessionDraft } from '@/hooks/useClasses'
import { useClassCategories } from '@/hooks/useClassCategories'
import { WeekView, MonthView } from '@/components/escola/Agenda'
import CategoryDrawer from '@/components/escola/CategoryDrawer'
import { categoryStyle } from '@/lib/categoryColors'
import { useTeachers } from '@/hooks/useTeachers'
import { useStudents } from '@/hooks/useStudents'
import type { StudentSubject, JlptLevel, Modality } from '@/hooks/useStudents'
import { BG_CARD2, BG_CARD, BORDER2, BORDER, ACCENT } from '@/lib/theme'
import Botao from '@/components/ui/Botao'
import { Field, DrawerSection, Drawer, PrimaryBtn, GhostBtn, ConfirmDialog, EmptyState } from '@/components/escola/shared'
import { inputCls, inputStyle, selectCls, focusBorder, blurBorder } from '@/components/escola/formStyles'

const SUBJECT_LABEL: Record<StudentSubject, string> = {
  jlpt:    'JLPT',
  refesco: 'Reforço Escolar',
  ingles:  'Inglês',
}

const JLPT_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1']

const CLASS_STATUS = {
  ativa:     { label: 'Ativa',     color: 'var(--ok)', bg: 'color-mix(in srgb, var(--ok) 8%, transparent)', border: 'color-mix(in srgb, var(--ok) 18%, transparent)' },
  encerrada: { label: 'Encerrada', color: 'var(--texto-mute)', bg: 'color-mix(in srgb, var(--texto-mute) 8%, transparent)', border: 'color-mix(in srgb, var(--texto-mute) 20%, transparent)' },
}

// ── Class drawer ──────────────────────────────────────────────

const EMPTY_CLASS: ClassPatch & { name: string } = {
  name: '', category_id: null, subject: null, jlpt_level: null, teacher_id: null, product_id: null,
  modality: null, unit: '', meet_link: '', classroom_link: '',
  capacity: null, school_year: '', notes: '', status: 'ativa',
}

function ClassDrawer({ row, onClose }: { row: ClassRow | null; onClose: () => void }) {
  const isEdit = !!row
  const create = useCreateClass()
  const update = useUpdateClass()
  const { data: teachers = [] } = useTeachers('ativo')
  const { data: products = [] } = useProductsForClasses()
  const { data: categories = [] } = useClassCategories()

  const [form, setForm] = useState<ClassPatch & { name: string }>(
    row
      ? {
          name:           row.name,
          category_id:    row.category_id,
          subject:        row.subject,
          jlpt_level:     row.jlpt_level,
          teacher_id:     row.teacher_id,
          product_id:     row.product_id,
          modality:       row.modality,
          unit:           row.unit           ?? '',
          meet_link:      row.meet_link      ?? '',
          classroom_link: row.classroom_link ?? '',
          capacity:       row.capacity,
          school_year:    row.school_year    ?? '',
          notes:          row.notes          ?? '',
          status:         row.status,
        }
      : EMPTY_CLASS,
  )
  // Uma turma pode ter vários encontros por semana — a grade varia por produto.
  const [sessions, setSessions] = useState<SessionDraft[]>(
    row && row.sessions.length > 0
      ? row.sessions.map(s => ({ ...s }))
      : [{ weekday: 1, time_start: '', time_end: '' }],
  )
  const [error, setError] = useState<string | null>(null)

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm(f => ({ ...f, [k]: v }))
  }

  function setSession(i: number, patch: Partial<SessionDraft>) {
    setSessions(list => list.map((s, idx) => (idx === i ? { ...s, ...patch } : s)))
  }

  // Postgres recusa '' em colunas uuid/time: normaliza vazio para null.
  function payload(): ClassPatch & { name: string } {
    const blankToNull = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null)
    return {
      ...form,
      name:           form.name.trim(),
      teacher_id:     form.teacher_id || null,
      product_id:     form.product_id || null,
      unit:           blankToNull(form.unit),
      meet_link:      blankToNull(form.meet_link),
      classroom_link: blankToNull(form.classroom_link),
      school_year:    blankToNull(form.school_year),
      notes:          blankToNull(form.notes),
    }
  }

  async function save() {
    setError(null)
    if (!form.name.trim()) { setError('Dê um nome à aula.'); return }

    for (const s of sessions) {
      if (s.time_start && s.time_end && s.time_end <= s.time_start) {
        setError('Em cada encontro, o término precisa ser depois do início.')
        return
      }
    }
    // O banco tem unique (class_id, weekday, time_start); barrar aqui dá
    // mensagem legível em vez do erro cru da constraint.
    const slots = sessions.map(s => `${s.weekday}|${s.time_start ?? ''}`)
    if (new Set(slots).size !== slots.length) {
      setError('Há dois encontros no mesmo dia e horário.')
      return
    }

    try {
      if (isEdit) await update.mutateAsync({ id: row.id, patch: payload(), sessions })
      else        await create.mutateAsync({ patch: payload(), sessions })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.')
    }
  }

  const saving = create.isPending || update.isPending

  return (
    <Drawer
      title={isEdit ? 'Editar aula' : 'Nova aula'}
      subtitle={isEdit ? row.name : 'Horário, professor e links ficam aqui — e valem para todos os alunos da aula'}
      onClose={onClose}
      footer={
        <>
          {error && <p className="text-[13px] mr-auto" style={{ color: 'var(--erro)' }}>{error}</p>}
          <GhostBtn onClick={onClose}>Cancelar</GhostBtn>
          <PrimaryBtn onClick={save} loading={saving}>
            {isEdit ? 'Salvar' : 'Criar aula'}
          </PrimaryBtn>
        </>
      }
    >
      <DrawerSection title="Identificação">
        <Field label="Nome da aula">
          <input className={inputCls} style={inputStyle}
            value={form.name}
            onChange={e => set('name', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="Ex: JLPT N3 — Quarta 19h" />
        </Field>

        <Field label="Categoria (cor na agenda)">
          <select className={selectCls} style={inputStyle} aria-label="Categoria"
            value={form.category_id ?? ''}
            onChange={e => set('category_id', e.target.value || null)}
            onFocus={focusBorder} onBlur={blurBorder}>
            <option value="">Sem categoria</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Matéria">
            <select className={selectCls} style={inputStyle}
              value={form.subject ?? ''}
              onChange={e => set('subject', (e.target.value as StudentSubject) || null)}
              onFocus={focusBorder} onBlur={blurBorder}>
              <option value="">Selecionar…</option>
              {(Object.keys(SUBJECT_LABEL) as StudentSubject[]).map(s => (
                <option key={s} value={s}>{SUBJECT_LABEL[s]}</option>
              ))}
            </select>
          </Field>
          <Field label="Nível JLPT">
            <select className={selectCls} style={inputStyle}
              value={form.jlpt_level ?? ''}
              onChange={e => set('jlpt_level', (e.target.value as JlptLevel) || null)}
              onFocus={focusBorder} onBlur={blurBorder}>
              <option value="">—</option>
              {JLPT_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ano letivo">
            <input className={inputCls} style={inputStyle}
              value={form.school_year ?? ''}
              onChange={e => set('school_year', e.target.value)}
              onFocus={focusBorder} onBlur={blurBorder}
              placeholder="Ex: 2026-2027" />
          </Field>
          <Field label="Produto">
            <select className={selectCls} style={inputStyle}
              value={form.product_id ?? ''}
              onChange={e => set('product_id', e.target.value || null)}
              onFocus={focusBorder} onBlur={blurBorder}>
              <option value="">Sem produto vinculado</option>
              {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
      </DrawerSection>

      <DrawerSection title="Professor e horário">
        <Field label="Professor responsável">
          <select className={selectCls} style={inputStyle}
            value={form.teacher_id ?? ''}
            onChange={e => set('teacher_id', e.target.value || null)}
            onFocus={focusBorder} onBlur={blurBorder}>
            <option value="">Sem professor definido</option>
            {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {teachers.length === 0 && (
            <p className="text-[13px] text-ink-mute">
              Nenhum professor ativo cadastrado — crie na aba Professores.
            </p>
          )}
        </Field>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[13px] font-medium text-ink-mute">
              Encontros na semana
            </label>
            <button
              onClick={() => setSessions(list => [...list, { weekday: 1, time_start: '', time_end: '' }])}
              className="px-2 py-0.5 rounded-lg text-[13px] font-semibold flex items-center gap-1 transition-all"
              style={{ background: 'color-mix(in srgb, var(--laranja-acao) 12%, transparent)', color: ACCENT, border: '1px solid color-mix(in srgb, var(--laranja-acao) 22%, transparent)' }}>
              <Plus className="w-3 h-3" /> Adicionar
            </button>
          </div>

          {sessions.map((s, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <select className={selectCls} style={inputStyle}
                  value={s.weekday}
                  onChange={e => setSession(i, { weekday: Number(e.target.value) })}
                  onFocus={focusBorder} onBlur={blurBorder}>
                  {WEEKDAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </div>
              <input type="time" className={inputCls + ' flex-1 min-w-0'} style={inputStyle}
                value={s.time_start ?? ''}
                onChange={e => setSession(i, { time_start: e.target.value })}
                onFocus={focusBorder} onBlur={blurBorder} />
              <input type="time" className={inputCls + ' flex-1 min-w-0'} style={inputStyle}
                value={s.time_end ?? ''}
                onChange={e => setSession(i, { time_end: e.target.value })}
                onFocus={focusBorder} onBlur={blurBorder} />
              <button
                onClick={() => setSessions(list => list.filter((_, idx) => idx !== i))}
                disabled={sessions.length === 1}
                title={sessions.length === 1 ? 'A aula precisa de pelo menos um encontro' : 'Remover encontro'}
                className="p-2 rounded-lg text-ink-mute hover:text-[var(--erro)] hover:bg-[color-mix(in_srgb,var(--erro)_8%,transparent)] transition-all disabled:opacity-20 disabled:hover:bg-transparent shrink-0">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          <p className="text-[13px] text-ink-faint leading-relaxed">
            Aula que acontece duas vezes na semana leva dois encontros. O horário aparece
            agrupado quando coincide — "Seg, Qua · 19:00–20:30".
          </p>
        </div>
      </DrawerSection>

      <DrawerSection title="Local e acesso">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Modalidade">
            <select className={selectCls} style={inputStyle}
              value={form.modality ?? ''}
              onChange={e => set('modality', (e.target.value as Modality) || null)}
              onFocus={focusBorder} onBlur={blurBorder}>
              <option value="">Selecionar…</option>
              <option value="presencial">Presencial</option>
              <option value="online">Online</option>
            </select>
          </Field>
          <Field label="Capacidade (vagas)">
            <input type="number" min={1} className={inputCls} style={inputStyle}
              value={form.capacity ?? ''}
              onChange={e => set('capacity', e.target.value ? Number(e.target.value) : null)}
              onFocus={focusBorder} onBlur={blurBorder}
              placeholder="Ex: 12" />
          </Field>
        </div>
        <Field label="Unidade">
          <input className={inputCls} style={inputStyle}
            value={form.unit ?? ''}
            onChange={e => set('unit', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="Nome ou endereço da unidade" />
        </Field>
        <Field label="Link do Google Meet">
          <input className={inputCls} style={inputStyle}
            value={form.meet_link ?? ''}
            onChange={e => set('meet_link', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="https://meet.google.com/…" />
        </Field>
        <Field label="Link do Classroom">
          <input className={inputCls} style={inputStyle}
            value={form.classroom_link ?? ''}
            onChange={e => set('classroom_link', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="https://classroom.google.com/c/…" />
        </Field>
      </DrawerSection>

      <DrawerSection title="Situação">
        <div className="flex gap-2">
          {(Object.keys(CLASS_STATUS) as ClassStatus[]).map(s => {
            const cfg = CLASS_STATUS[s]
            const active = form.status === s
            return (
              <button key={s} onClick={() => set('status', s)}
                className="flex-1 px-3 py-2 rounded-xl text-[13px] font-medium transition-all"
                style={{
                  background: active ? cfg.bg : 'transparent',
                  border: `1px solid ${active ? cfg.border : BORDER}`,
                  color: active ? cfg.color : 'var(--texto-mute)',
                }}>
                {cfg.label}
              </button>
            )
          })}
        </div>
        <Field label="Notas">
          <textarea className={inputCls + ' resize-none'} style={{ ...inputStyle, minHeight: 72 }}
            value={form.notes ?? ''}
            onChange={e => set('notes', e.target.value)}
            onFocus={focusBorder} onBlur={blurBorder}
            placeholder="Observações sobre a aula…" />
        </Field>
      </DrawerSection>
    </Drawer>
  )
}

// ── Occupancy bar ─────────────────────────────────────────────

function Occupancy({ enrolled, capacity }: { enrolled: number; capacity: number | null }) {
  if (capacity == null) {
    return (
      <p className="text-[13px] text-ink-sub tabular-nums">
        {enrolled} <span className="text-ink-faint">aluno{enrolled !== 1 ? 's' : ''}</span>
      </p>
    )
  }
  const pct  = Math.min(100, Math.round((enrolled / capacity) * 100))
  const full = enrolled >= capacity
  const tone = full ? 'var(--erro)' : pct >= 80 ? 'var(--atencao)' : 'var(--ok)'
  return (
    <div className="flex flex-col gap-1.5 min-w-[72px]">
      <p className="text-[13px] font-medium tabular-nums" style={{ color: tone }}>
        {enrolled}<span className="text-ink-faint"> / {capacity}</span>
      </p>
      <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(var(--tint), 0.07)' }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: tone }} />
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────

type View = 'semana' | 'mes' | 'lista'
const VIEW_KEY = 'bridge.aulas.view'
const VIEWS: { key: View; label: string }[] = [
  { key: 'semana', label: 'Semana' }, { key: 'mes', label: 'Mês' }, { key: 'lista', label: 'Lista' },
]

export default function AulasPage() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ClassStatus | 'all'>('ativa')
  const [classDrawer, setClassDrawer] = useState<{ row: ClassRow | null } | null>(null)
  const [delClass,    setDelClass]    = useState<ClassRow | null>(null)

  const classes  = useClasses(statusFilter === 'all' ? null : statusFilter)
  const students = useStudents('ativo')
  const deleteClass = useDeleteClass()
  const categories = useClassCategories()
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) as View) || 'semana')
  const [teacherFilter, setTeacherFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [showCategories, setShowCategories] = useState(false)

  function chooseView(v: View) {
    setView(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  const teacherOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of classes.data ?? []) if (c.teacher) map.set(c.teacher.id, c.teacher.name)
    return [...map].sort((a, b) => a[1].localeCompare(b[1]))
  }, [classes.data])

  // Ocupação é derivada, nunca armazenada: entrada, trancamento, cancelamento e
  // virada de ano letivo mexem no aluno, e a contagem acompanha sozinha.
  const enrolledByClass = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of students.data ?? []) {
      if (s.class_id) map.set(s.class_id, (map.get(s.class_id) ?? 0) + 1)
    }
    return map
  }, [students.data])

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (classes.data ?? []).filter(c =>
      (!teacherFilter || c.teacher_id === teacherFilter) &&
      (!categoryFilter || c.category_id === categoryFilter) &&
      (!q || [c.name, c.teacher?.name, c.unit, c.school_year].some(v => v?.toLowerCase().includes(q))),
    )
  }, [classes.data, search, teacherFilter, categoryFilter])

  const filtering = !!(search || teacherFilter || categoryFilter)
  const agendaProps = {
    classes: filteredClasses,
    categories: categories.data ?? [],
    enrolled: enrolledByClass,
    onOpen: (row: ClassRow) => setClassDrawer({ row }),
  }

  return (
    <div className="flex flex-col gap-5">
      <Cabecalho
        titulo="Aulas"
        descricao={<>
          Horário, professor e links de acesso vivem na aula. Mudar aqui vale para todos os alunos vinculados, sem editar ficha por ficha.
        </>}
        acoes={<>
        <div className="flex items-center gap-2">
          <Botao icone aria-label="Recarregar" onClick={() => classes.refetch()}>
            <RefreshCw className={cn('w-4 h-4', classes.isFetching && 'animate-spin')} />
          </Botao>
          <Botao variante="primario" onClick={() => setClassDrawer({ row: null })}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Nova aula
          </Botao>
        </div>
        </>}
      />

      <div
        className="rounded-2xl px-4 py-3 flex items-center gap-3 flex-wrap"
        style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-ink-faint shrink-0" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Buscar"
            placeholder="Buscar aula, professor, unidade…"
            className="flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-faint outline-none min-w-0 min-h-[42px]"
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Limpar busca" className="text-ink-faint hover:text-ink-sub transition-colors p-2">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
          <div className="flex items-center gap-1">
            {(['ativa', 'encerrada', 'all'] as const).map(s => {
              const active = statusFilter === s
              const label = s === 'all' ? 'Todas' : CLASS_STATUS[s].label
              return (
                <button key={s} onClick={() => setStatusFilter(s)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[13px] font-medium transition-all',
                    active ? 'text-ink' : 'text-ink-mute hover:text-ink-sub',
                  )}
                  style={{
                    background: active ? 'rgba(var(--tint), 0.07)' : 'transparent',
                    border: `1px solid ${active ? 'rgba(var(--tint), 0.12)' : 'transparent'}`,
                  }}>
                  {label}
                </button>
              )
            })}
          </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div role="group" aria-label="Visão" className="flex gap-1">
          {VIEWS.map(v => (
            <Botao key={v.key} variante={view === v.key ? 'primario' : 'secundario'}
              aria-pressed={view === v.key} onClick={() => chooseView(v.key)}>
              {v.label}
            </Botao>
          ))}
        </div>
        <select aria-label="Filtrar por professor" className={selectCls + ' !w-auto min-h-[42px]'} style={inputStyle}
          value={teacherFilter} onChange={e => setTeacherFilter(e.target.value)}>
          <option value="">Todos os professores</option>
          {teacherOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <Botao variante="fantasma" onClick={() => setShowCategories(true)}>
          <Palette className="w-4 h-4" aria-hidden="true" />
          Categorias e cores
        </Botao>
      </div>

      {(categories.data?.length ?? 0) > 0 && (
        <div role="group" aria-label="Filtrar por categoria" className="flex gap-2 flex-wrap">
          {categories.data!.map(c => (
            <button key={c.id} type="button" aria-pressed={categoryFilter === c.id}
              onClick={() => setCategoryFilter(categoryFilter === c.id ? '' : c.id)}
              className={cn('min-h-[42px] px-3 rounded-lg text-[13px] text-ink', categoryFilter === c.id && 'ring-2 ring-current font-semibold')}
              style={categoryStyle(c.color)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {showCategories && <CategoryDrawer onClose={() => { setShowCategories(false); setCategoryFilter('') }} />}

      {classes.isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-5 h-5 animate-spin text-ink-faint" />
        </div>
      ) : filteredClasses.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={filtering ? 'Nenhuma aula encontrada' : 'Nenhuma aula cadastrada'}
          hint={filtering ? undefined : 'Crie a primeira aula para começar a vincular alunos.'}
        />
      ) : view === 'semana' ? (
        <WeekView {...agendaProps} />
      ) : view === 'mes' ? (
        <MonthView {...agendaProps} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredClasses.map(c => (
            <ClassCard
              key={c.id}
              row={c}
              enrolled={enrolledByClass.get(c.id) ?? 0}
              onEdit={() => setClassDrawer({ row: c })}
              onDelete={() => setDelClass(c)}
            />
          ))}
        </div>
      )}

      {classDrawer && <ClassDrawer row={classDrawer.row} onClose={() => setClassDrawer(null)} />}

      {delClass && (
        <ConfirmDialog
          title="Excluir aula?"
          message={
            <>
              <strong className="text-ink">{delClass.name}</strong> será removida.
              {(enrolledByClass.get(delClass.id) ?? 0) > 0 && (
                <>
                  {' '}Os <strong className="text-ink">
                    {enrolledByClass.get(delClass.id)} aluno
                    {(enrolledByClass.get(delClass.id) ?? 0) !== 1 ? 's' : ''}
                  </strong>{' '}
                  vinculados ficarão sem aula e precisarão ser realocados — nenhuma ficha é apagada.
                </>
              )}
              {' '}Se a aula só terminou, prefira marcá-la como <strong className="text-ink">Encerrada</strong>: o histórico é preservado.
            </>
          }
          confirmLabel="Excluir"
          loading={deleteClass.isPending}
          onCancel={() => setDelClass(null)}
          onConfirm={async () => {
            await deleteClass.mutateAsync(delClass.id)
            setDelClass(null)
          }}
        />
      )}
    </div>
  )
}

function ClassCard({ row, enrolled, onEdit, onDelete }: {
  row: ClassRow; enrolled: number; onEdit: () => void; onDelete: () => void
}) {
  const cfg = CLASS_STATUS[row.status]
  return (
    <div
      className="group rounded-2xl overflow-hidden flex flex-col"
      style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}
    >
      <div className="px-4 py-3.5 flex items-start justify-between gap-3" style={{ borderBottom: `1px solid ${BORDER2}` }}>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-ink truncate">{row.name}</p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {row.subject && (
              <span className="text-[13px] text-ink-mute">{SUBJECT_LABEL[row.subject]}</span>
            )}
            {row.jlpt_level && (
              <span className="text-[13px] px-1.5 py-0.5 rounded font-semibold"
                style={{ background: 'rgba(var(--tint), 0.06)', color: 'var(--texto-sub)' }}>
                {row.jlpt_level}
              </span>
            )}
            {row.school_year && (
              <span className="text-[13px] text-ink-faint">{row.school_year}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[13px] font-semibold px-2 py-0.5 rounded-full"
            style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, color: cfg.color }}>
            {cfg.label}
          </span>
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={onEdit}
              className="p-1.5 rounded-lg text-ink-mute hover:text-ink hover:bg-tint/6 transition-all"
              title="Editar">
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={onDelete}
              className="p-1.5 rounded-lg text-ink-mute hover:bg-tint/6 transition-all"
              style={{ color: undefined }}
              title="Excluir">
              <Trash2 className="w-3.5 h-3.5 hover:text-[var(--erro)]" />
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 py-3.5 flex items-center gap-4 flex-wrap" style={{ background: BG_CARD2 }}>
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-3.5 h-3.5 text-ink-faint shrink-0" />
          <p className="text-[13px] text-ink-sub truncate tabular-nums">{formatSchedule(row.sessions)}</p>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <User className="w-3.5 h-3.5 text-ink-faint shrink-0" />
          <p className="text-[13px] text-ink-sub truncate">{row.teacher?.name ?? 'Sem professor'}</p>
        </div>
        {(row.modality || row.unit) && (
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-ink-faint shrink-0" />
            <p className="text-[13px] text-ink-sub truncate">
              {[row.modality === 'online' ? 'Online' : row.modality === 'presencial' ? 'Presencial' : null, row.unit]
                .filter(Boolean).join(' · ')}
            </p>
          </div>
        )}
        {row.meet_link && (
          <a href={row.meet_link} target="_blank" rel="noreferrer"
            className="flex items-center gap-1.5 text-[13px] text-ink-mute hover:text-ink transition-colors">
            <LinkIcon className="w-3 h-3" /> Meet
          </a>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Users className="w-3.5 h-3.5 text-ink-faint shrink-0" />
          <Occupancy enrolled={enrolled} capacity={row.capacity} />
        </div>
      </div>
    </div>
  )
}
