# Configurações do RitClean — versão 1

Destino exclusivo: Backup RitClean 1FUIqFARIio0BaQYTeWrP_UXJCjBvAQIi / Configurações do RitClean 12x1qsI6e9aMhjLuu-HfMBO_0gsvCxsxD. IDs fixos devem ser reutilizados. Não criar outra pasta raiz ou mudar permissões. Compartilhamentos individuais atuais podem ser preservados; nunca anyone/domain.

## Conteúdo e versão

Guardar código-fonte recuperável, dependências fixadas, assets, regras, schema/migrações, testes, configuração corrente do aplicativo (equipe, catálogo, prazos, tempos, responsáveis), acesso da hospedagem e rotinas. Não exportar segredos, PINs/hashes/sessões, métricas/cronômetros/logs/clientes ou dados operacionais neste pacote. O arquivo de clientes segue o runbook v2 separado. Não é um backup do banco inteiro.

Apenas quando mudar o commit publicado, a configuração do aplicativo, as regras de acesso, nomes das variáveis ou as rotinas, criar uma versão datada. codigo-fonte.tar.gz é um pacote de reconstrução POR ALTERAÇÃO, não um ZIP diário/mensal. Preservar todas as versões anteriores. Não atualizar datas quando nada mudou.

## Preparação

1. Sites get_site: confirmar o mesmo projeto privado, guardar o token de serviço somente em memória. Obter a versão efetivamente publicada com list_site_versions (paginar enquanto necessário), get_site_version e get_deployment_status; uma versão apenas salva não basta. Obter acesso ao Git pelo mecanismo oficial de Sites e abrir a fonte com o helper, sem fazer commit, build de produção ou deploy. Exportar o commit publicado exato, mesmo que haja trabalho ainda não publicado na branch. Não alterar produção.
2. Obter get_environment_variables. Valores jamais são exportados; o builder conserva apenas nomes. Obter os prompts, horários e estado de todas as automações vinculadas por automations.peek; não expor credenciais em nenhum arquivo. O metadata site pode conter token: passar via stdin, não salvar o objeto bruto.
3. Ler esta rota /api/backups/configuration/runbook autenticada com OAI-Sites-Authorization. Salvar builderScript em arquivo temporário. Ler o ponteiro Ultima configuracao.json da pasta de configurações, se existente, e validar pai/permissões. Ele contém IDs conhecidos das pastas e arquivos; reutilizá-los. Sem mapeamento, consultar TODOS os filhos necessários via search paginado (item_type=folder/document); fetch é limitado a 100. Não assumir ausência a partir de resultados parciais.
4. Executar Python builder com JSON no stdin oculto: {sourceDir,outputDir,site,environment,schedules,publication:{version_id,version_number,commit_sha},siteToken,existing?}. O script lê apenas campos permitidos de /api/workspace, exporta o commit e valida a extração e SHA-256 de cada fonte. Segredos não saem no plano. Se changed=false, verificar que os arquivos conhecidos permanecem no Drive (tamanho, pai, acesso restrito e SHA-256). Se algum faltar/divergir, reconstruir SEM existing e reparar aquela versão. Não criar cópia por simples movimento de card ou avanço de cronômetro.

## Escrita e confirmação

5. Ler plano.json. Localizar pasta já existente pela signature (sufixo no nome) sob o ID de configurações, com paginação. Reutilizá-la em retomadas; criar suggestedFolderName somente quando não existir. Para cada arquivo do plano, reutilizar seu ID conhecido, ou resolver pelo nome exato na pasta completa. Comparar hashes antes de enviar; upload_file para novo ou update_file(file_uri) no mesmo ID para reparo. Não apagar cópias.
6. Conferir todos os arquivos com get_file_metadata e fetch(download_raw_file=true,include_base64=false); baixar apenas pela URL retornada, sem cabeçalhos do Site, e comparar SHA-256/tamanho ao plano. O download do pacote deve ser extraível e suas fontes devem corresponder aos hashes do manifesto. Somente depois de TODOS os arquivos verificados escrever/atualizar Ultima alteracao.txt, com data de captura em Brasília, data do commit, versão, link da pasta, conteúdo coberto e observação sobre credenciais.
7. Persistir por último Ultima configuracao.json, reutilizando seu ID, com {formatVersion:1,complete:true,signature,capturedAt,capturedAtBrasilia,sourceChangedAt,publication,folderId,folderUrl,files:[{name,id,sha256,size}]}. Verificar o hash do ponteiro e de Ultima alteracao.txt após upload. O ponteiro completo é o comprovante; não marcar sucesso com upload parcial, arquivo ausente, hash diferente, quota ou conexão falhando. Manter plano e IDs retornados para retomar; nunca sobrescrever a versão anterior com arquivos de outra assinatura.
8. Se mudanças no Site acontecerem durante a cópia, terminar a cópia capturada e repetir a leitura para a versão nova, sem chamar a anterior de atual. Informar claramente resultado e pendências.

## Rotina

A automação horária existente verifica alterações e executa também esta cópia; preservar seu backup de clientes e horário. Ao publicar mudanças autorizadas numa conversa, executar esta cópia ao terminar. O ciclo horário é a contingência, não promessa de evento instantâneo. Nunca criar outra automação a cada execução.
