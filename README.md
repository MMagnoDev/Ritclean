# RitClean · Gestão de Projetos e Produção Criativa

Painel privado de gestão criativa, comercial e financeira para **Agência Clean & Minimum**, desenvolvido em português com **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Vercel** e **Supabase** (Postgres, Auth e Storage).

---

## Stack e Infraestrutura Atual
- **Frontend & API:** Next.js 16 (`app/`) com rotas de API server-side (`app/api/**`) e componentes modulares (`components/`).
- **Hospedagem & Deploy:** **Vercel** (`ritclean.vercel.app`), integrada ao repositório `https://github.com/MMagnoDev/Ritclean.git` (branch `main`).
- **Banco de Dados, Autenticação e Arquivos:** **Supabase**
  - **Postgres** com `ENABLE` e `FORCE ROW LEVEL SECURITY`, `REVOKE ALL FROM PUBLIC, anon, authenticated` e política explícita `deny_all_client_access` em todas as tabelas (todo acesso ao banco ocorre exclusivamente pelo servidor via `getSupabaseAdmin()`).
  - **Supabase Auth** gerenciado via cookies `HttpOnly`, `SameSite=Strict` e `Secure` em HTTPS (`/api/auth/*`), usando `createSupabaseAuthClient()` isolado para login/refresh/recuperação de senha.
  - **Supabase Storage** no bucket privado `ritclean-files` para anexos de briefing e entregas.

---

## Autenticação, Hierarquia (RBAC) e Painel Admin
- **Login, Cadastro e Redefinição de Senha (`/login`):**
  - O primeiro usuário cadastrado assume automaticamente o cargo **`ceo`** (via trigger `handle_first_ceo()` no Postgres). Os demais cadastros entram como **`collaborator`** (Colaborador).
  - Suporte a recuperação de senha por e-mail (`/api/auth/forgot-password` e `/api/auth/reset-password`) e troca de senha logada na aba **Segurança e backup**.
- **Níveis de Acesso:**
  - **CEO (`ceo`):** acesso irrestrito a todo o sistema + acesso exclusivo ao **Painel Admin** no menu lateral (oculto para Supervisores e Colaboradores). No Painel Admin (`/api/users`), o CEO pode:
    - Criar novos usuários diretamente (definindo cargo inicial);
    - Elevar Colaboradores a **Supervisores** ou rebaixá-los;
    - Conceder/revogar privilégios individuais (`can_edit`, `can_move`, `can_delete`, `can_manage_clients`, `can_view_financial`);
    - Ativar/desativar contas, redefinir senhas de usuários e remover contas.
  - **Supervisor (`supervisor`):** acesso operacional completo — pode editar projetos/equipe, mover etapas, excluir/restaurar cards e anexos, gerenciar clientes/comercial e acessar o financeiro — **exceto** acessar o Painel Admin ou elevar privilégios.
  - **Colaborador (`collaborator`):** acesso operacional às suas atividades e às permissões individuais liberadas pelo CEO.

---

## Variáveis de Ambiente (Servidor)
Configurar na Vercel e no `.env` local (nunca usar prefixo `NEXT_PUBLIC_` ou `VITE_`):
- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: chave secreta `service_role` / `sb_secret_` usada apenas no servidor.

---

## Estrutura Principal
- `app/login/page.tsx`: tela de login, cadastro e recuperação de senha.
- `app/api/auth/*`: endpoints de sessão (`login`, `register`, `logout`, `me`, `forgot-password`, `reset-password`).
- `app/api/users/route.ts`: API administrativa exclusiva do CEO (`GET`, `POST`, `PATCH`, `DELETE`).
- `app/api/workspace/route.ts`: leitura e mutação concorrente do workspace com validação RBAC.
- `components/dashboard.tsx` e `components/*`: interface principal, quadros, métricas, comercial, financeiro, lixeira e **Painel Admin** (`components/user-permissions.tsx`).
- `lib/supabase.ts` e `lib/auth.ts`: clientes Supabase (`getSupabaseAdmin` / `createSupabaseAuthClient`) e regras de autorização (`hasPermission`, `isManager`, `requireCeo`, `requirePermission`).
- `docs/`: runbooks e especificações operacionais (incluindo `docs/configuration-backup-runbook.md` e `docs/backup-runbook.md`).

---

## Comandos de Desenvolvimento e Verificação
- `npm run dev` — servidor local de desenvolvimento.
- `npm run typecheck` — verificação TypeScript (`tsc --noEmit`).
- `npm run lint` — verificação ESLint.
- `npm run build` — build de produção (`next build --webpack`).

---

## Regras de Negócio e Histórico Operacional

## Production and support workflow

The daily board contains scheduled production only (`todo`, `doing`, `changes`). Marking a task `ready` stops its timer, snapshots the delivery round and production date, and places it in the support queue. Support records an actual send with a required sender name; `review` means sent and awaiting the client's response. The application records this action but does not send messages or files to clients.

Client changes create one decision on the same activity and may be scheduled immediately or await planning. Internal returns before sending never count as client rejections. Approval preserves the completed activity and requires an explicit next-stage owner, execution estimate, business-day lead time and queue/schedule destination. Deadlines count Monday–Friday after approval; holidays are not configured. Hours never determine the lead time. Existing status/history/attachments remain intact, including legacy sent records.

`Entrada e próximas` manages queued projects and future-stage planning. `Central de entregas` contains ready, sent, changes and approved views. Each project's `Percurso` shows actual handoff milestones, predicted deadlines and the complete chronological event log. In-app pending counters refresh every 15 seconds in visible tabs with optimistic version protection; there are no external/push notifications. Site access remains owner-private and individual support permissions are not provisioned by this feature.


## Exclusão protegida e lixeira

- Segurança permite inicializar um PIN de 6 a 12 números no site; nenhuma senha é incluída no código. Inicialização usa a fronteira de acesso owner-private do Sites. Antes de ampliar o público, configure o PIN e implemente papéis de administração. Depois de configurado, a troca exige o PIN atual.
- A API valida o PIN no servidor (PBKDF2-SHA256, sal aleatório de 32 bytes, 100.000 iterações). O hash nunca é incluído nas respostas. Cinco tentativas compartilhadas por janela de 15 minutos são reservadas atomicamente em D1; acerto zera o contador.
- Excluir card afeta somente a atividade/etapa selecionada. Nome declarado obrigatório (2–80 caracteres), data, prazo e identificador de conta do Sites, quando presente, ficam registrados. O nome informado não é uma identidade verificada; os acessos individuais ainda não estão configurados.
- O card sai dos quadros/métricas. Cronômetro é pausado e seu tempo salvo. Dados e arquivos da etapa ficam retidos durante 15 × 24 horas. Restauração preserva status, responsável, prazos, logs e decisões, sem religar cronômetro. Não exige PIN de exclusão, mas registra quem restaurou.
- Após expiresAt, o servidor bloqueia recuperação. A próxima leitura expira o conteúdo da etapa via CAS, preserva auditoria mínima e agenda remoção de anexos numa outbox D1 atômica. R2 é limpo na mesma leitura ou em uma próxima se houver falha. Não há promessa de expurgo físico em um horário exato sem acessos. Briefing/cliente e outras etapas são preservados.
- Uploads usam a versão do workspace ao gravar metadados, evitando anexos novos em cards excluídos enquanto o arquivo subia.
- Testes: `node tests/workflow.test.mjs`, `node tests/trash.test.mjs`, `node tests/security.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit`. A integração de segurança executa os handlers reais com SQLite em memória e R2 simulado, sem alterar produção.


## Etiqueta Urgente

- Abra o card e escolha Marcar como urgente ou Remover etiqueta Urgente. Ambas as ações exigem nome e o mesmo PIN configurado para exclusão.
- O servidor usa a mesma configuração, limite de tentativas e proteção contra troca concorrente do PIN. Alterações comuns de planejamento e criação não podem editar o campo urgent. Nenhum PIN é salvo no workspace ou no histórico.
- A etiqueta vermelha aparece nos quadros, listas, projetos e filas de entrega/entrada. Registra nome, horário e conta autenticada quando houver. Mantém datas, status, tempo e métricas. Vale para a etapa selecionada e não é herdada automaticamente pela próxima etapa. É preservada ao excluir e restaurar um card.


## Central e encaminhamento do material

- A central contém somente Material pronto, Material enviado e Projeto finalizado. Aprovações parciais e alterações são resultados dentro do card, não setores da central.
- Em Material enviado, Próxima etapa exige escolher Material aprovado ou Material reprovado e confirmar o destino em uma única transação versionada. Aprovação cria a etapa seguinte na fila ou na agenda com responsável, tempo e prazo. Reprovação mantém o mesmo card, registra uma rodada e volta à produção ou Entrada e próximas.
- Cada nova decisão grava um snapshot do destino (etapa, tipo, responsável, prazo e dia). As métricas de aprovação/alteração existentes são preservadas; a tabela Para onde os materiais foram agrupa destinos por mês e respeita os filtros. Registros antigos sem snapshot não são inventados: aparecem em Destino não registrado.
- Projeto finalizado conta uma única vez por cliente, após todas as etapas previstas estarem aprovadas. Uma aprovação intermediária não finaliza o projeto. Filtros de colaborador usam o projeto completo para verificar conclusão. Etapas excluídas precisam ser restauradas para finalizar.
- Testes adicionais: `node tests/next-step.test.mjs`. Nenhuma migração ou atualização de dados existentes é necessária.


## Movimentação flexível com PIN (atualização)

- Mover aparece dentro de cada card e oferece os 16 serviços atuais, suas alterações / reenvio de e-mail e os setores Material pronto, Material enviado e Projeto finalizado. IDs históricos de etapas e referências dos anexos não são renumerados. As etapas antigas permanecem consultáveis.
- Novos projetos começam somente na etapa escolhida. O suporte pode saltar etapas, retornar a uma etapa existente ou finalizar as entregas contratadas sem fabricar aprovações de serviços não utilizados. A finalização exige uma observação e pode ser reaberta por outra movimentação autorizada. O plano antigo fica preservado em originalStages.
- Concluir trabalho é permitido sem PIN e encaminha exclusivamente para Material pronto. moveCard e os atalhos legados submit, returnProduction, nextStep, approve e changes exigem o mesmo PIN no servidor. Nome é obrigatório; conta autenticada vem exclusivamente do cabeçalho confiável. A autorização compartilha limite de tentativas e comparação de revisão com exclusão e urgência. Acesso é por posse do PIN; contas individuais/cargos ainda não estão configurados.
- Cada movimentação preserva IDs, briefing, anexos por etapa, decisões e registros de tempo. A etapa de destino existente é reutilizada; etapa na lixeira precisa ser restaurada. Outras etapas em andamento são pausadas e preservadas no histórico para manter um destino atual por cliente. Cronômetros não contam tempo após a movimentação.
- Apenas mover não cria aprovação/reprovação. Material aprovado registra decisão na origem; nova alteração registra decisão na etapa a ser alterada. Continuar uma alteração existente não soma rodada. Reenviar e-mail é atividade operacional e não implica reprovação. Resultados registram o responsável que executou o material, mesmo se a próxima produção for atribuída a outra pessoa.
- Histórico registra origem, destino, nome, horário, planejamento e resultado. Nenhum PIN é persistido nos cards ou histórico. As métricas distinguem decisões e movimentações internas.
- Validação: tests/movement.test.mjs (rotas flexíveis, arquivos, métricas, responsável, fechamento e reabertura), tests/security.test.mjs (handlers reais + SQLite, PIN e rotas alternativas), e regressões workflow, next-step, trash e urgency. QA usa somente banco local.


## Produção individual e pontualidade

- A meta diária é 480 minutos de **produção entregue**, somando o peso estipulado de cada material concluído; o cronômetro não altera a pontuação. Faixas: abaixo de 360 min Irregular; 360–479 Regular; 480–539 VIP; 540–599 Estrela; 600 ou mais Diamond.
- Ao concluir para Material pronto (ou suporte encaminhar uma produção diretamente para pronto/enviado), a entrega registra peso, responsável, dia planejado e prazo. Esses snapshots permanecem estáveis após alterações no card. A chave da rodada evita contar a mesma conclusão novamente ao circular entre setores. Nova rodada de alteração e novo reenvio de e-mail permitem nova produção; reenvio não é reprovação.
- Devolução interna antes do envio invalida aquela conclusão até ficar pronta novamente. Movimentações de material já enviado/fechado não fabricam nova produção. Datas usam America/Sao_Paulo.
- Materiais atrasados: produção/fila ainda em aberto com prazo anterior a hoje, em todos os meses. Entregues em dia/com atraso: data em que a produção ficou pronta comparada ao prazo salvo, no mês selecionado. Espera do suporte/cliente não torna uma produção já concluída atrasada. Pontualidade exclui entregas antigas sem prazo salvo.
- Notas são diárias e hoje aparece como parcial. Dias sem demanda ou fins de semana não recebem Irregular. Dias futuros são agendados. A visão mensal mostra volume, dias com meta e contagem de cada nota, sem transformar uma soma mensal em nota diária. Filtros de etapa/colaborador se aplicam; filtro de etapa é explicitamente parcial.
- Registros anteriores sem productionMinutes não são recalculados a partir do peso atual: preservam histórico/pontualidade, mas não recebem crédito retroativo e o dia mostra Dados incompletos. A lixeira exclui a etapa das métricas e restauração recupera seus registros.
- tests/performance.test.mjs cobre limites, snapshots, duplicidade, retorno/reenvio, atribuição, dias/fuso, prazo, filtros, legado e restauração. Campos JSON opcionais não requerem migração ou reinicialização dos dados.


## Arquivo obrigatório para concluir

- Concluir trabalho exige ao menos um arquivo de entrega na própria atividade/etapa. Briefing e anexos de outras etapas/clientes não substituem a entrega. A regra também se aplica a Material pronto, Material enviado, Projeto finalizado e aprovações via Mover ou atalhos legados da API; o PIN não dispensa o arquivo.
- A API consulta os anexos salvos e verifica a existência/tamanho do objeto no R2 antes de alterar o workspace. Upload vazio, incompleto, falho, metadado sem objeto ou informação de anexo enviada pelo cliente não liberam a ação. Não há exigência de novo upload por rodada: vale um arquivo existente da própria etapa.
- Sem anexo, a resposta attachment_required abre a aba Arquivos e exibe a orientação. Status, cronômetro e pontuação não mudam. Concorrência continua protegida pela versão do workspace.
- Uma referência ao arquivo verificado fica no histórico e, quando há conclusão/envio, na entrega. Os arquivos continuam disponíveis na etapa. Registros históricos não são modificados retroativamente e não é necessário migrar/reiniciar dados.
- tests/completion-attachments.test.mjs executa handlers reais de upload/conclusão/download com D1 SQLite e R2 simulado, incluindo envio em andamento, arquivo ausente, escopo, atalhos, concorrência e registro de produção.


## Pacotes e informações compartilhadas do projeto

- Catálogo em ordem de valor agregado: Basic, Vip, Diamond, Branding, Branding com Rafael. PackageName é validado no servidor; projetos existentes sem classificação mostram Pacote a definir, sem atribuições inventadas.
- Pacote contratado é selecionado ao criar a atividade ou no topo do card e pertence ao projeto, aparecendo em suas etapas, agenda, lista, projetos, central, entrada e lixeira. A faixa de pacote preserva a cor de agência do card e fica identificada como Pacote, separada das notas de desempenho do designer.
- Anotações importantes e Promessas e condições são abas independentes, com texto de até 30.000 caracteres, botão Salvar e data da última atualização. Os textos são do projeto, acompanhando mudanças de etapa e responsável. Briefing e orientações originais permanecem separados.
- Alterações usam a versão concorrente do workspace. Uma atualização remota não apaga o rascunho em edição; a interface avisa sobre a divergência e permite carregar a versão salva. Ações de pacote/notas não alteram status, tempo, decisões, produção ou exigência de anexos.
- Campos opcionais no JSON não requerem migração. tests/project-details.test.mjs valida catálogo, dados antigos, campos independentes, preservação ao mover/reassignar/restaurar e invariância das atividades. QA na prévia local confirmou seleção, destaque, salvamento e persistência após reload.


## Catálogo de serviços e composição das artes (09/11/2026)

- `lib/catalog.ts` cadastra 28 serviços/variações e 22 peças de artes personalizadas com os tempos e prazos fornecidos. A ordem comercial é independente dos IDs estáveis; Estrutura da bio usa o novo ID 20. Tipos de prévia, níveis de alteração e apresentações são variações, não rodadas fictícias. Basic não recebeu tempo de apresentação presumido; Nicho permanece modalidade de apresentação, sem alterar a hierarquia dos cinco pacotes.
- Nova atividade e Mover oferecem o catálogo agrupado. Artes personalizadas exige ao menos uma peça: produção soma os minutos; prazo é o maior prazo individual. Cartão físico + sacola = 23 min / 7 dias úteis; Word sozinho = 8 min / 1 dia útil. A lista de peças fica no card e pode ser editada no planejamento.
- Em Artes personalizadas, o cartão digital sem link (10 min) e o cartão digital com link (15 min) são peças independentes. A etapa Cartão digital e bio oferece os seguintes serviços combinados. Versão digital + link da bio = 30 min / 7 dias; somente PDF + link = 25 min / 7 dias. O servidor inclui o link obrigatoriamente, mesmo se o cliente omitir componentes ou adulterar estimativa. Site institucional = 2.880 min (48h) / 21 dias úteis.
- O servidor resolve tempos, etapas, componentes e prazos padrão a partir do serviço. Valores a partir de 1 minuto são aceitos, permitindo paleta 3 min e template 2 min. A data final sugerida usa segunda a sexta a partir de hoje e pode ser ajustada pelo gestor; feriados não estão configurados.
- Processos permite editar minutos, dias úteis e responsáveis padrão. Cards existentes mantêm planejamento e datas; para aplicar um serviço do catálogo, usar Editar responsável, prazo e estimativa. Alterações futuras no catálogo não reescrevem esses planejamentos nem os snapshots das entregas.
- Entregas congelam serviço, componentes e peso para as métricas. Trocar nível de alteração não fabrica rodadas; retorno do cliente continua contado por decisão. PIN, anexos obrigatórios, auditoria, briefing, pacote e condições do projeto são preservados. Rotas legadas de aprovação/reprovação em cards do novo catálogo orientam a usar Mover para escolher explicitamente a próxima etapa.
- `node --test tests/*.test.mjs` inclui testes exatos de todos os valores, bundles, prazos compartilhados, manipulação de payloads, snapshots, alteração e regressões de PIN/upload. QA local confirmou cadastro cartão+sacola 23 min, inclusão de template para 25 min, movimentação com PIN para PDF+bio 25 min, componentes no card e salvamento do catálogo. Nenhuma migração, reinicialização ou fixture de QA é aplicada à produção.


## Liderança, planilha e cronograma diário (09/11/2026)

- A visão inicial é da equipe. Métricas, planilha, CSV, equipe, processos, lixeira e configurações requerem o PIN existente. `/api/leadership` cria sessão de 30 minutos em cookie HttpOnly/SameSite=Strict/Secure em HTTPS; D1 guarda apenas SHA-256 do token aleatório. Sessão vinculada à conta autenticada do Sites e à revisão do PIN; expiração, troca de PIN e Bloquear liderança revogam acesso. A tentativa de PIN usa o mesmo limitador da exclusão.
- A API autoriza por lista explícita: sem liderança, somente iniciar/pausar atividade, iniciar/encerrar dia, registrar/encerrar pausa e concluir material. Upload de entrega continua livre para a equipe; edição e anexos de briefing exigem liderança. Demais comandos requerem sessão ou PIN válido; mover, urgência e excluir continuam com PIN e nome a cada confirmação. Não há PIN embutido no código.
- Respostas da equipe, inclusive conflitos e mutações, removem históricos de tempo/decisões/entregas, movimentos e lixeira. Jornadas históricas e intervalos não são enviados. A página não serializa o workspace completo no HTML/RSC. A equipe vê os cards operacionais, estimativa de produção e estado atual do dia.
- Abas de colaboradores ainda não são logins individuais: qualquer pessoa com acesso ao Site seleciona uma aba. O nome declarado não comprova identidade. O Site mantém o público owner-private; esta atualização não convida colaboradores nem concede acessos. Antes de ampliar o público, implementar vínculo de conta e colaborador.
- Todos, incluindo Rafael, têm Iniciar atividades do dia. Horários vêm do servidor. Somente uma atividade pode rodar por pessoa; iniciar outra fecha o cronômetro anterior. Concluir fecha o segmento somente após validar o anexo. Falha no anexo não interrompe o cronômetro. Encerrar o dia pausa a tarefa sem concluir o card.
- A linha do tempo deriva intervalos entre eventos, separa pausas declaradas e permite à liderança anotar contexto. Um intervalo de 12h30 a 13h resulta em 30 minutos. Ausência de atividade iniciada não prova ociosidade. Dias esquecidos são incompletos e não presumem trabalho/intervalos durante a noite; não se fabrica histórico anterior à implantação. Retomar após encerramento cria nova sessão.
- Planilha e cronograma têm filtros por colaborador e período (até 366 dias), gráficos e dois CSV protegidos em `/api/analysis`. Exportações sanitizam fórmulas e usam UTF-8 com BOM, ponto e vírgula e horário de Brasília. Produção usa os snapshots de entregas: tempo real não altera as metas e notas.
- `tests/day-tracking.test.mjs` verifica duração exata, transições, não sobreposição, pausas, contexto, exportação e dias incompletos; `tests/leadership.test.mjs` exercita handlers reais com SQLite, privacidade, autorização, expiração/revogação, origem e conclusão sem anexo. Tabela de sessões criada sem reiniciar o workspace.


## Cronômetro visível para a equipe (10/11/2026)

O card e o painel da atividade em execução mostram HH:MM:SS acumulado, previsão, restante e excesso. A atualização visual é a cada segundo e não faz gravações por segundo. Pausas congelam a contagem; retomadas e recarregamento preservam o tempo salvo e usam o início persistido. A 80% do previsto há sinalização de proximidade, e ao atingir o previsto há sinalização de limite.

A resposta da equipe agora inclui apenas `recordedMinutes`, soma dos períodos já registrados na atividade, junto do cronômetro atual. Logs individuais, cronograma, avaliações e análises continuam protegidos. O resumo é calculado no servidor, não persiste nem altera os pesos de produção. A contagem representa o acumulado do card/atividade, incluindo retomadas.

### Tempo previsto da atividade e total diário — 10/11/2026

O cronômetro usa o tempo do serviço no card: prévia completa 60 min, esboço 45 min, montagem 15 min, e assim por diante. A meta diária continua em 480 min de produção. O resumo operacional de hoje aparece na aba do colaborador e no card, separando tempo real trabalhado, soma dos tempos previstos no planejamento e produção concluída / meta de 8h. Os segundos avançam durante a execução, congelam na pausa e são recompostos após recarregar; pausas não somam produção.

Uma migração única corrige apenas prévias sem serviço de catálogo e com o padrão antigo de 480 min, sem revisão ou estimativa personalizada. A migração mantém IDs, prazos, arquivos, cronômetros e logs; arquiva o estado anterior em D1 com compare-and-swap e registra a correção no histórico. Créditos antigos de 480 min são corrigidos apenas quando identificados como a mesma prévia inicial sem serviço; outros pesos históricos permanecem congelados. O catálogo continua determinando variantes e composições, inclusive artes personalizadas.

O resumo diário é calculado no servidor a partir dos registros completos e expõe somente os agregados de hoje para a equipe. Logs de cronômetro são divididos na virada do dia de São Paulo, registros manuais pertencem ao dia em que foram registrados, e a autoria registrada é preservada. Históricos, notas e avaliações continuam protegidos por PIN.

Validação: 13 arquivos de testes passaram, incluindo migração idempotente com arquivo de recuperação em D1, preservação de registros, cálculo 37:07 / 1h = 22:53 restantes, duas tarefas no dia, pausas/retomadas, atribuição por pessoa e virada de dia. Build e TypeScript sem erros. Inspeção visual e teste de pausa/retomada na prévia local com dados de QA; evidência em `docs/qa/ritclean-tempo-atividade-e-dia.png`.

### Backup externo — 10/11/2026

Destino: pasta Backup RitClean `1FUIqFARIio0BaQYTeWrP_UXJCjBvAQIi`. O painel Segurança e backup exige liderança e distingue destino configurado, última cópia verificada e rotina ainda não ativada. A exportação transacional inclui o workspace completo e metadados de anexos; os bytes são baixados do R2 por token temporário limitado ao snapshot. PINs, sessões e segredos ficam fora da exportação. As ferramentas MCP exigem a identidade verificada da conta proprietária.

`scripts/backup_bundle.py` monta ZIP com todos os arquivos, JSON integral, CSV de consulta, manifesto SHA-256 e roteiro de recuperação. Testa os registros em SQLite isolado com as colunas reais e verifica cada byte do arquivo. Não restaura produção nem encerra cronômetros ativos. A cópia só é confirmada no painel após verificação do ZIP no Drive. O JSON baixado pelo painel contém registros e referências, não os bytes dos anexos.

A rotina externa está documentada em `docs/backup-runbook.md` e disponível em `/api/backups/runbook`, sem segredos. Só ativar a automação depois da conexão autenticada do Site e do primeiro backup verificado. Retenção planejada: 30 posições diárias e 12 mensais rotativas, sem exclusões permanentes. O código não afirma que a rotina está ativa antes de registrar um agendamento real.

Validação: `node --test tests/*.test.mjs` (14 arquivos), `python3 tests/backup_bundle_test.py`, TypeScript e build. Cobertura inclui autorização, token expirado, ausência de anexos, adulteração de ZIP, proteção de fórmulas no CSV, preservação de históricos/lixeira e ausência de alterações aos dados de produção.

### Arquivo incremental por cliente — substitui a retenção de ZIPs

A exportação atual (ritclean-clients, formatVersion 2) usa uma projeção explícita: cliente, pacote, estado das etapas, escopo registrado, briefing, notas/condições prometidas e anexos. Não inclui workspace, cronômetros, avaliações, logs ou eventos. Roteiros antigos opcionais não são apresentados como entregáveis contratados. Escopo de pacote ausente fica declarado como não confirmado.

O Drive usa Clientes Clean / Clientes Minimum / nome / Ficha do cliente.txt e pastas por etapa. Projetos sem empresa ficam em Clientes a classificar. Novos anexos são individuais, com ID curto para diferenciar homônimos. Não há limite de clientes/arquivos nem remoção automática. A disponibilidade de espaço do Drive se aplica.

backup_items registra IDs, pais, assinaturas e hashes verificados; checkpoints duráveis limitam somente o tamanho de cada lote a 100, sem limitar o total. O roteiro permite retomada, conferência periódica de 24h, atualização da mesma ficha e preservação de arquivos removidos do site. /api/backups/sync exige token temporário exclusivo da exportação, valida escopo e pais, recusa concluir se houver pendências e impede substituir estado mais recente. O lease bloqueia exportações simultâneas e expira em duas horas. O estado de agendamento real continua vinculado à automação existente.

Validação: 15 arquivos de testes JavaScript e teste Python de incremento; cobertura com 125 clientes, ausência de dados operacionais, não inferência de pacote, checkpoints incompletos, destinos inválidos, concorrência, expiração e preservação da produção. As cópias antigas são mantidas em Cópias anteriores.
