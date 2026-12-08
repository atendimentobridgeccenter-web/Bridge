import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { emptyToNull } from '@/lib/emptyToNull'

export type TeacherStatus = 'ativo' | 'inativo'

export interface Teacher {
  id:           string
  name:         string
  email:        string | null
  phone:        string | null
  notes:        string | null
  status:       TeacherStatus
  // Conta de acesso ao portal. Nulo significa professor cadastrado mas sem
  // login — as políticas de RLS não liberam nada até este campo ser preenchido.
  auth_user_id: string | null
  created_at:   string
  updated_at:   string
}

export type TeacherPatch = Partial<Omit<Teacher, 'id' | 'created_at' | 'updated_at'>>

export function useTeachers(status?: TeacherStatus | null) {
  return useQuery<Teacher[]>({
    queryKey: ['teachers', status ?? 'all'],
    staleTime: 30_000,
    queryFn: async () => {
      let q = supabase.from('teachers').select('*').order('name', { ascending: true })
      if (status) q = q.eq('status', status)
      const { data, error } = await q
      if (error) throw error
      return (data ?? []) as Teacher[]
    },
  })
}

export function useCreateTeacher() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: TeacherPatch & { name: string }) => {
      const { data: { user } } = await supabase.auth.getUser()
      const { data, error } = await supabase
        .from('teachers')
        .insert({ ...emptyToNull(patch), created_by: user?.id ?? null })
        .select()
        .single()
      if (error) throw error
      return data as Teacher
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teachers'] }) },
  })
}

export function useUpdateTeacher() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TeacherPatch }) => {
      const { error } = await supabase.from('teachers').update(emptyToNull(patch)).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teachers'] })
      qc.invalidateQueries({ queryKey: ['classes'] })
    },
  })
}

/** Erro devolvido pela função de acesso, com o motivo escrito por ela. */
export class TeacherAccessError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.name = 'TeacherAccessError'
    this.code = code
  }
}

interface AccessResponse {
  userId?: string
  email?: string
  isAdmin?: boolean
  message?: string
  warning?: string
  error?: string
  code?: string
}

export interface AccessInput {
  action?: 'provision' | 'info' | 'set_password' | 'remove'
  teacherId: string
  email?: string
  password?: string
  reuseExisting?: boolean
}

async function callTeacherAccess(input: AccessInput): Promise<AccessResponse> {
  const { data, error } = await supabase.functions.invoke<AccessResponse>('provision-teacher-access', { body: input })
  if (error) {
    // Em resposta de erro o supabase-js só diz "non-2xx status code"; o motivo
    // vem no corpo, guardado em `context`.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null) as AccessResponse | null | undefined
    throw new TeacherAccessError(body?.error ?? error.message, body?.code)
  }
  if (!data) throw new TeacherAccessError('A função não retornou resposta.')
  if (data.error) throw new TeacherAccessError(data.error, data.code)
  return data
}

/**
 * Cria, altera ou remove o acesso do professor ao portal.
 *
 * Passa pela Edge Function porque definir app_metadata.role exige service_role,
 * que não pode ir para o frontend. E não existe auto-cadastro: quem concede
 * acesso é o administrador — do contrário qualquer pessoa se registraria como
 * professor e veria alunos.
 */
export function useProvisionTeacherAccess() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: callTeacherAccess,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teachers'] }) },
  })
}

/** E-mail da conta vinculada ao professor. */
export function useTeacherAccessInfo(teacherId: string, authUserId: string | null) {
  return useQuery({
    queryKey: ['teacher-access', teacherId, authUserId],
    enabled: !!authUserId,
    retry: false,
    queryFn: () => callTeacherAccess({ action: 'info', teacherId }),
  })
}

// Professor com aula vinculada não é removido: a FK em classes.teacher_id usa
// SET NULL, então a turma ficaria sem responsável silenciosamente. Inativar
// preserva o histórico e tira o professor das listas de seleção.
export function useDeleteTeacher() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('teachers').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teachers'] })
      qc.invalidateQueries({ queryKey: ['classes'] })
    },
  })
}
