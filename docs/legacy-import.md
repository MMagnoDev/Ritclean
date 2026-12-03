# Entrada de clientes antigos

`POST /api/legacy-import` recebe apenas cadastros de transição não revisados ou
rascunhos de reembolso pontual. Usar somente com acesso oficial de serviço do
Sites, depois de confirmar que a audiência continua restrita ao proprietário.
Não tornar esta rota pública nem remover a autenticação da plataforma. Visitantes
com identidade precisam ser o proprietário; o acesso de liderança das outras
rotas permanece obrigatório.

Clientes: `kind: clients`, `mode: preview|commit`, `version`, `agency` e `items`
com `name`, `trelloUrl` opcional e `originDemand`. Em importações por prints,
deixar o link vazio e preservar somente as informações legíveis das imagens.
Lotes de até 500, sem limite total.
Conferir nomes, códigos e links previamente. Casos de possível duplicidade
aguardam confirmação do usuário. A API também protege nome normalizado e link;
repetir um lote não duplica os registros. Cada lote grava atomicamente por versão.

Nenhum cliente recebe responsável, cronômetro, prazo presumido, revisão concluída
ou entregáveis inferidos. A origem fica disponível à supervisão. Não copiar
credenciais nem conteúdo operacional para o código-fonte.

Reembolso: `kind: refund`, `mode`, `version` (da prévia), `agency`, `name`,
`trelloUrl`, `originDemand`. Cria somente uma pendência sem valor ou vencimento
presumidos. A liderança completa os dados na agenda. O registro não entra nos
totais ou alarmes e não pode ser quitado enquanto estiver incompleto.
