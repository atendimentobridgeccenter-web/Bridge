// Supabase Edge Function: provision-teacher-access
// Runtime: Deno
//
// Administra o acesso de um professor ao portal (OS-031). Ações (campo `action`):
//   provision (padrão) — cria a conta, ou usa uma existente COM confirmação
//   info               — e-mail da conta vinculada
//   set_password       — define nova senha na conta vinculada
//   remove             — desfaz o vínculo (não apaga a conta)
// Erros voltam como { error, code? }.
//
// POR QUE ISSO É UMA FUNÇÃO, E NÃO UMA TELA DE CADASTRO:
//   Definir app_metadata.role exige a service_role, que nunca pode ir para o
//   frontend. E auto-cadastro aberto seria um buraco: qualquer pessoa criaria
//   uma conta com role 'professor' e passaria a ver alunos. Quem concede acesso
//   é o administrador, de dentro do sistema. O professor apenas faz login.
//
// Modelo de segurança:
//   1. Exige JWT de usuário com app_metadata.role = 'admin'.
//   2. O papel concedido é fixo no código ('professor'). O cliente não escolhe
//      qual papel criar — do contrário um admin comprometido escalaria para
//      criar outros admins por aqui.
//   3. teacherId tem de existir em teachers. A função não cria professor, só
//      concede acesso a quem a secretaria já cadastrou.

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY     = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

const admin = createClient(SUPABASE_URL, SERVICE_KEY)

const PER_PAGE = 200

/** Procura a conta pelo e-mail em todas as páginas. */
async function findUserByEmail(email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PER_PAGE })
    // Sem a lista não dá para saber se o e-mail é de um admin: melhor falhar.
    if (error) throw new Error(`Não consegui consultar as contas: ${error.message}`)
    const found = data.users.find(u => u.email?.toLowerCase() === email)
    if (found) return found
    if (data.users.length < PER_PAGE) return null
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    // ── 1. Só admin autenticado ──────────────────────────────────
    const authHeader = req.headers.get('Authorization') ?? ''
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'Autenticação obrigatória.' }, 401)
    }

    const caller = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user: callerUser }, error: authErr } = await caller.auth.getUser()
    if (authErr || !callerUser) return json({ error: 'Sessão inválida.' }, 401)
    if (callerUser.app_metadata?.role !== 'admin') {
      return json({ error: 'Apenas administradores podem conceder acesso.' }, 403)
    }

    // ── 2. Entrada ───────────────────────────────────────────────
    const body = await req.json().catch(() => ({}))
    const action    = typeof body.action === 'string' ? body.action : 'provision'
    const teacherId = typeof body.teacherId === 'string' ? body.teacherId.trim() : ''
    const email     = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password  = typeof body.password === 'string' ? body.password : ''
    const reuseExisting = body.reuseExisting === true

    if (!['provision', 'info', 'set_password', 'remove'].includes(action)) {
      return json({ error: 'Ação desconhecida.' }, 400)
    }
    if (!teacherId) return json({ error: 'teacherId é obrigatório.' }, 400)
    if (password && password.length < 8) {
      return json({ error: 'A senha precisa ter ao menos 8 caracteres.' }, 400)
    }

    // ── 3. O professor tem de existir ────────────────────────────
    const { data: teacher, error: tErr } = await admin
      .from('teachers')
      .select('id, name, auth_user_id')
      .eq('id', teacherId)
      .single()

    if (tErr || !teacher) return json({ error: 'Professor não encontrado.' }, 404)

    // ── 3b. Ações sobre um acesso que já existe ──────────────────
    if (action !== 'provision') {
      if (!teacher.auth_user_id) return json({ error: 'Este professor não tem acesso vinculado.' }, 409)

      if (action === 'remove') {
        const { error } = await admin.from('teachers').update({ auth_user_id: null }).eq('id', teacherId)
        if (error) return json({ error: `Falha ao remover o acesso: ${error.message}` }, 500)
        return json({ message: 'Acesso removido. A conta não foi apagada.' })
      }

      const { data: linked, error: linkedErr } = await admin.auth.admin.getUserById(teacher.auth_user_id)
      if (linkedErr || !linked?.user) return json({ error: 'A conta vinculada não foi encontrada.' }, 404)
      const isAdmin = linked.user.app_metadata?.role === 'admin'

      if (action === 'info') return json({ email: linked.user.email, isAdmin })

      if (isAdmin) {
        return json({ error: 'A conta vinculada é de um administrador. Remova o acesso e crie um com o e-mail do professor.' }, 409)
      }
      if (!password) return json({ error: 'Informe a nova senha.' }, 400)
      const { error: pwErr } = await admin.auth.admin.updateUserById(linked.user.id, { password })
      if (pwErr) return json({ error: `Falha ao definir a senha: ${pwErr.message}` }, 500)
      return json({ email: linked.user.email, message: 'Nova senha definida.' })
    }

    if (!email || !email.includes('@')) return json({ error: 'Informe um e-mail válido.' }, 400)
    if (teacher.auth_user_id) {
      return json({ error: 'Este professor já tem acesso vinculado.' }, 409)
    }

    // ── 4. Conta existente: só com confirmação, nunca de admin ───
    // Antes, a conta era vinculada em silêncio e a senha digitada era
    // descartada, inclusive quando o e-mail era o do próprio administrador.
    let userId: string | null = null
    let reused = false

    const existing = await findUserByEmail(email)

    if (existing) {
      if (existing.app_metadata?.role === 'admin') {
        return json({ error: 'Este e-mail é de um administrador. Use o e-mail do professor.', code: 'admin_email' }, 409)
      }
      const { data: other, error: otherErr } = await admin
        .from('teachers').select('name').eq('auth_user_id', existing.id).maybeSingle()
      if (otherErr) return json({ error: `Falha ao conferir o vínculo: ${otherErr.message}` }, 500)
      if (other) {
        return json({ error: `Este e-mail já é o acesso de ${other.name}.`, code: 'linked_elsewhere' }, 409)
      }
      if (!reuseExisting) {
        return json({ error: 'Já existe uma conta com este e-mail.', code: 'account_exists' }, 409)
      }
      userId = existing.id
      reused = true
      const { error: updErr } = await admin.auth.admin.updateUserById(existing.id, {
        app_metadata: { ...existing.app_metadata, role: 'professor' },
        ...(password ? { password } : {}),
      })
      if (updErr) return json({ error: `Falha ao atualizar a conta: ${updErr.message}` }, 500)
    } else {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: password || undefined,
        email_confirm: true,
        app_metadata: { role: 'professor' },
        user_metadata: { full_name: teacher.name },
      })
      if (createErr || !created?.user) {
        return json({ error: `Falha ao criar a conta: ${createErr?.message ?? 'erro desconhecido'}` }, 500)
      }
      userId = created.user.id
    }

    // ── 5. Vincula à ficha do professor ──────────────────────────
    const { error: linkErr } = await admin
      .from('teachers')
      .update({ auth_user_id: userId })
      .eq('id', teacherId)

    if (linkErr) {
      // A conta existe mas o vínculo falhou. Devolver o id permite colar à mão
      // no campo "ID da conta de acesso" em vez de perder a conta criada.
      return json({
        userId,
        warning: `Conta pronta, mas o vínculo falhou: ${linkErr.message}. ` +
                 `Cole este ID no campo "ID da conta de acesso": ${userId}`,
      }, 200)
    }

    return json({
      userId,
      email,
      reused,
      message: reused
        ? `Conta existente vinculada como professor${password ? ', com a senha nova' : ' (a senha continua a mesma)'}.`
        : 'Conta criada e vinculada.',
    })

  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno.'
    console.error('[provision-teacher-access]', message)
    return json({ error: message }, 500)
  }
})

// ── Deploy ────────────────────────────────────────────────────
//   supabase functions deploy provision-teacher-access
//
// Não precisa de segredo novo: usa SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e
// SUPABASE_ANON_KEY, que o runtime já injeta.
