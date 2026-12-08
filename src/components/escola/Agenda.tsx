// Visões de semana e mês da agenda de aulas (OS-033).

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { WEEKDAYS, type ClassRow } from '@/hooks/useClasses'
import type { ClassCategory } from '@/hooks/useClassCategories'
import { categoryStyle } from '@/lib/categoryColors'
import { slotsOfDay, weekColumns, weekdayOf, monthDays, shiftMonth, type Slot } from '@/lib/agenda'
import { tokyoDay } from '@/lib/timezone'
import { cn } from '@/lib/cn'
import Botao from '@/components/ui/Botao'

interface Props {
  classes: ClassRow[]
  categories: ClassCategory[]
  enrolled: Map<string, number>
  onOpen: (row: ClassRow) => void
}

function Chip({ slot, compact, categories, enrolled, onOpen }: { slot: Slot<ClassRow>; compact?: boolean } & Omit<Props, 'classes'>) {
  const { row, start, end } = slot
  const category = categories.find(c => c.id === row.category_id)
  const count = enrolled.get(row.id) ?? 0
  const detail = [
    row.teacher?.name ?? 'Sem professor',
    row.capacity ? `${count}/${row.capacity}` : `${count} aluno${count !== 1 ? 's' : ''}`,
    row.modality === 'online' ? 'Online' : null,
    category?.name,
  ].filter(Boolean).join(' · ')
  const time = start ? (end ? `${start}–${end}` : start) : 'Sem horário'

  return (
    <button type="button" onClick={() => onOpen(row)}
      title={`${time} · ${row.name} · ${detail}`}
      className="w-full min-h-[42px] text-left rounded-lg px-2 py-1.5 text-[13px] leading-snug text-ink break-words hover:brightness-95"
      style={categoryStyle(category?.color)}>
      <span className="font-semibold tabular-nums">{compact ? start || '—' : time}</span> {row.name}
      {!compact && <span className="block text-ink-sub">{detail}</span>}
    </button>
  )
}

const dayName = (weekday: number) => WEEKDAYS[weekday].label

export function WeekView({ classes, ...rest }: Props) {
  const columns = weekColumns(classes)
  const byDay = columns.map(d => slotsOfDay(classes, d))
  const times = [...new Set(byDay.flat().map(s => s.start))].sort((a, b) => (a || '99').localeCompare(b || '99'))

  if (times.length === 0) return <p className="text-[13px] text-ink-mute">Nenhuma aula tem dia da semana definido.</p>

  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--linha)]">
      <table className="w-full border-collapse table-fixed" style={{ minWidth: 90 + columns.length * 150 }}>
        <thead>
          <tr>
            <th scope="col" className="w-[90px] p-2 text-[13px] text-ink-mute text-left">Horário</th>
            {columns.map(d => <th key={d} scope="col" className="p-2 text-[13px] font-semibold text-ink text-left">{dayName(d)}</th>)}
          </tr>
        </thead>
        <tbody>
          {times.map(time => (
            <tr key={time} className="border-t border-[var(--linha)]">
              <th scope="row" className="p-2 align-top text-left text-[13px] font-medium text-ink-sub tabular-nums">{time || 'Sem horário'}</th>
              {columns.map((d, i) => (
                <td key={d} className="p-1 align-top border-l border-[var(--linha)]">
                  <div className="flex flex-col gap-1">
                    {byDay[i].filter(s => s.start === time).map(s => <Chip key={s.row.id + s.end} slot={s} {...rest} />)}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const MONTH_TITLE = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function MonthView({ classes, ...rest }: Props) {
  const today = tokyoDay(new Date())
  const [month, setMonth] = useState(() => shiftMonth(today, 0))
  const title = MONTH_TITLE.format(new Date(`${month}T00:00:00Z`))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Botao icone aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="w-4 h-4" /></Botao>
        <h2 aria-live="polite" className="text-[16px] font-semibold text-ink min-w-[170px] text-center first-letter:uppercase">{title}</h2>
        <Botao icone aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="w-4 h-4" /></Botao>
        <Botao onClick={() => setMonth(shiftMonth(today, 0))}>Hoje</Botao>
        <p className="text-[13px] text-ink-mute">Repete os horários da semana; não considera feriados nem cancelamentos.</p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[var(--linha)]">
        <div className="grid grid-cols-7 min-w-[980px]">
          {[1, 2, 3, 4, 5, 6, 0].map(d => <div key={d} className="p-2 text-[13px] font-semibold text-ink">{dayName(d)}</div>)}
          {monthDays(month).map(day => {
            const inMonth = day.slice(0, 7) === month.slice(0, 7)
            return (
              <div key={day} className="min-w-0 min-h-[110px] p-1 flex flex-col gap-1 border-t border-l border-[var(--linha)]">
                <span aria-current={day === today ? 'date' : undefined}
                  className={cn('self-start text-[13px] tabular-nums px-1.5 rounded-md', inMonth ? 'text-ink-sub' : 'text-ink-faint',
                    day === today && 'font-bold ring-2 ring-[var(--laranja)] text-ink')}>
                  {Number(day.slice(8))}
                </span>
                {inMonth && slotsOfDay(classes, weekdayOf(day)).map(s => <Chip key={s.row.id + s.start} slot={s} compact {...rest} />)}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
