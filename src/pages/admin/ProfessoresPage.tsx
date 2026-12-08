import { useState, useMemo } from 'react'
import { Plus, X, Edit2, Trash2, RefreshCw, Loader2, GraduationCap, Mail, Phone, Search } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useClasses } from '@/hooks/useClasses'
import { useTeachers, useDeleteTeacher } from '@/hooks/useTeachers'
import type { Teacher } from '@/hooks/useTeachers'
import { useStudents } from '@/hooks/useStudents'
import { BG_CARD, BORDER2, BORDER, ACCENT } from '@/lib/theme'
import Botao from '@/components/ui/Botao'
import { ConfirmDialog, EmptyState } from '@/components/escola/shared'
import TeacherDrawer from '@/components/escola/TeacherDrawer'

export default function ProfessoresPage() {
  const [search, setSearch] = useState('')
  const [teacherDrawer, setTeacherDrawer] = useState<{ row: Teacher | null } | null>(null)
  const [delTeacher,    setDelTeacher]    = useState<Teacher | null>(null)

  const classes  = useClasses('ativa')
  const teachers = useTeachers()
  const students = useStudents('ativo')
  const deleteTeacher = useDeleteTeacher()

  const studentsPerTeacher = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of students.data ?? []) {
      const tid = s.class?.teacher?.id
      if (tid) map.set(tid, (map.get(tid) ?? 0) + 1)
    }
    return map
  }, [students.data])

  const classesByTeacher = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of classes.data ?? []) {
      if (c.teacher_id) map.set(c.teacher_id, (map.get(c.teacher_id) ?? 0) + 1)
    }
    return map
  }, [classes.data])

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return teachers.data ?? []
    return (teachers.data ?? []).filter(t =>
      t.name.toLowerCase().includes(q) ||
      (t.email ?? '').toLowerCase().includes(q) ||
      (t.phone ?? '').includes(q),
    )
  }, [teachers.data, search])

  // A gaveta lê a ficha atual da lista, não a cópia de quando foi aberta: assim o
  // "Acesso ativo" aparece logo depois de criar o acesso.
  const drawerRow = teacherDrawer?.row
    ? teachers.data?.find(t => t.id === teacherDrawer.row?.id) ?? teacherDrawer.row
    : null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-[20px] font-semibold text-ink flex items-center gap-2">
            <GraduationCap className="w-5 h-5" style={{ color: ACCENT }} />
            Professores
          </h1>
          <p className="text-[13px] text-ink-mute mt-1 max-w-[560px]">
            Cadastro, situação e acesso ao portal de cada professor.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Botao icone aria-label="Recarregar" onClick={() => teachers.refetch()}>
            <RefreshCw className={cn('w-4 h-4', teachers.isFetching && 'animate-spin')} />
          </Botao>
          <Botao variante="primario" onClick={() => setTeacherDrawer({ row: null })}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Novo professor
          </Botao>
        </div>
      </div>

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
            placeholder="Buscar professor…"
            className="flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-faint outline-none min-w-0 min-h-[42px]"
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Limpar busca" className="text-ink-faint hover:text-ink-sub transition-colors p-2">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {teachers.isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-5 h-5 animate-spin text-ink-faint" />
        </div>
      ) : filteredTeachers.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={search ? 'Nenhum professor encontrado' : 'Nenhum professor cadastrado'}
          hint={search ? undefined : 'Cadastre os professores antes de criar as aulas.'}
        />
      ) : (
        <div className="rounded-2xl overflow-hidden" style={{ background: BG_CARD, border: `1px solid ${BORDER}` }}>
          {filteredTeachers.map((t, i) => (
            <TeacherRow
              key={t.id}
              row={t}
              classCount={classesByTeacher.get(t.id) ?? 0}
              studentCount={studentsPerTeacher.get(t.id) ?? 0}
              first={i === 0}
              onEdit={() => setTeacherDrawer({ row: t })}
              onDelete={() => setDelTeacher(t)}
            />
          ))}
        </div>
      )}

      {teacherDrawer && <TeacherDrawer row={drawerRow} onClose={() => setTeacherDrawer(null)} />}

      {delTeacher && (
        <ConfirmDialog
          title="Excluir professor?"
          message={
            <>
              <strong className="text-ink">{delTeacher.name}</strong> será removido.
              {(classesByTeacher.get(delTeacher.id) ?? 0) > 0 && (
                <>
                  {' '}Suas <strong className="text-ink">
                    {classesByTeacher.get(delTeacher.id)} aula
                    {(classesByTeacher.get(delTeacher.id) ?? 0) !== 1 ? 's' : ''}
                  </strong>{' '}
                  ficarão sem professor responsável.
                </>
              )}
              {' '}Para tirá-lo das listas sem perder o vínculo histórico, marque-o como <strong className="text-ink">Inativo</strong>.
            </>
          }
          confirmLabel="Excluir"
          loading={deleteTeacher.isPending}
          onCancel={() => setDelTeacher(null)}
          onConfirm={async () => {
            await deleteTeacher.mutateAsync(delTeacher.id)
            setDelTeacher(null)
          }}
        />
      )}
    </div>
  )
}

function TeacherRow({ row, classCount, studentCount, first, onEdit, onDelete }: {
  row: Teacher; classCount: number; studentCount: number; first: boolean
  onEdit: () => void; onDelete: () => void
}) {
  const active = row.status === 'ativo'
  return (
    <div
      className="group px-4 py-3.5 flex items-center gap-4 hover:bg-white/[0.02] transition-colors"
      style={first ? undefined : { borderTop: `1px solid ${BORDER2}` }}
    >
      <div
        className="w-8 h-8 rounded-xl grid place-items-center shrink-0 text-[12px] font-semibold"
        style={{
          background: active ? 'rgba(232,82,26,0.12)' : 'rgba(var(--tint), 0.04)',
          color: active ? ACCENT : 'rgba(var(--tint), 0.3)',
        }}
      >
        {row.name.trim().charAt(0).toUpperCase() || '?'}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-[13px] font-medium text-ink truncate">{row.name}</p>
          {!active && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0"
              style={{ background: 'rgba(107,114,128,0.12)', color: '#9CA3AF' }}>
              Inativo
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 mt-0.5 flex-wrap">
          {row.email && (
            <span className="text-[11px] text-ink-mute flex items-center gap-1 truncate">
              <Mail className="w-2.5 h-2.5 shrink-0" /> {row.email}
            </span>
          )}
          {row.phone && (
            <span className="text-[11px] text-ink-mute flex items-center gap-1 tabular-nums">
              <Phone className="w-2.5 h-2.5 shrink-0" /> {row.phone}
            </span>
          )}
        </div>
      </div>

      <div className="hidden sm:flex items-center gap-5 shrink-0">
        <div className="text-right">
          <p className="text-[13px] font-semibold text-ink tabular-nums">{classCount}</p>
          <p className="text-[10px] text-ink-faint">aula{classCount !== 1 ? 's' : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-[13px] font-semibold text-ink tabular-nums">{studentCount}</p>
          <p className="text-[10px] text-ink-faint">aluno{studentCount !== 1 ? 's' : ''}</p>
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={onEdit}
          className="p-1.5 rounded-lg text-ink-mute hover:text-ink hover:bg-tint/6 transition-all"
          title="Editar">
          <Edit2 className="w-3.5 h-3.5" />
        </button>
        <button onClick={onDelete}
          className="p-1.5 rounded-lg text-ink-mute hover:bg-tint/6 transition-all"
          title="Excluir">
          <Trash2 className="w-3.5 h-3.5 hover:text-[#F87171]" />
        </button>
      </div>
    </div>
  )
}
