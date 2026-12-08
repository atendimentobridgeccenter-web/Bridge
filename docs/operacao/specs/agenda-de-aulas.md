# Agenda de aulas — primeira versão na OS-033 (reservas, cancelamentos e portal do professor ficaram para depois)

Pedido de 08/12/2026: em "Aulas", visão semanal e mensal, com cores personalizáveis, inspirada na planilha da escola.

## O que a planilha mostra
- Grade por **dia → professor** (colunas) × **horário** (linhas): AM, 16:00, 17:00, 18:00, 19:00, 20:10, 21:10 (blocos de 55 min). AM tem horários livres.
- Célula: aula em grupo ("GP", com ocupação 3/5), individual ("VIP" + aluno), reserva ("Reserva J"), intensivo, ou bloqueio.
- Cor de fundo e cor do texto carregam significado (legenda: 受験生, 要確認, Online, horário disponível com consulta, MB, horário sem alunos, 集中講座).
- Quadro "Horários apresentados": horário oferecido a um cliente, com data apresentada e data limite.
- Segunda aba: plano só do curso intensivo (集中講座).

## O que o sistema já tem
`classes` (nome, professor, modalidade, capacidade) + `class_sessions` (dia da semana e horário), alunos ligados por `students.class_id`. Dá para montar a grade semanal. **Não existe:** datas de início e fim, aula em data única, cancelamento de um dia, reserva ou bloqueio, categoria com cor.

## Proposta
1. **Semanal:** igual à planilha. Escolhe o dia (ou a semana toda), professores nas colunas, horários nas linhas. Clicar na célula vazia cria a aula já com professor, dia e horário; clicar na aula abre a edição. Ocupação "3/5" automática. Filtros por professor, modalidade e categoria.
2. **Cores:** o admin cria **categorias** (nome + cor) e marca cada aula ou reserva. A legenda aparece no topo. "Online" e "sem alunos" são automáticos. Cores escolhidas de uma paleta com contraste garantido nos temas claro e escuro, sempre com o nome escrito (a cor nunca é a única pista).
3. **Reservas e bloqueios:** itens de grade que não são aula (reserva, indisponível, disponível com consulta).
4. **Mensal:** calendário com as aulas de cada dia (repetição semanal), respeitando início e fim.

## Ordens previstas
OS-032 (renomear e separar Professores, já aberta) → modelo de dados e categorias (migration) → visão semanal → visão mensal.

## Perguntas em aberto
1. Mensal: precisa cancelar ou remarcar a aula de um dia específico (feriado, reposição), ou só visualizar o mês?
2. "Horários apresentados" entra no sistema (reserva ligada a um lead, com data limite que expira)?
3. O que é "MB"? E a lista de categorias iniciais está certa: 受験生, A confirmar (要確認), MB, Sem alunos, Intensivo (集中講座)?
4. O professor vê a grade no portal dele (só as próprias aulas) ou só a secretaria?
