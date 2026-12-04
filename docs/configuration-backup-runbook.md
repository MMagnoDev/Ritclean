# Configurações do RitClean — Runbook de Backup

## Visão geral
Este documento descreve como manter uma cópia histórica e verificável do código-fonte e das configurações correntes do **RitClean** no Google Drive, separada do deploy principal (**GitHub + Vercel + Supabase**).

- **Destino autorizado exclusivo no Google Drive:**
  - Pasta raiz de backup: `1FUIqFARIio0BaQYTeWrP_UXJCjBvAQIi`
  - Subpasta de configurações: `12x1qsI6e9aMhjLuu-HfMBO_0gsvCxsxD`
- **Regra de acesso:** reutilizar os IDs existentes; nunca criar outra pasta raiz nem alterar permissões para `anyone` ou `domain`.

## O que entra (e o que NÃO entra) no pacote
- **Incluir:** código-fonte recuperável do commit publicado (`codigo-fonte.tar.gz`), dependências (`package.json`, `package-lock.json`), esquema/migrações Supabase, regras/documentação (`AGENTS.md`, `docs/`) e nomes das variáveis de ambiente necessárias (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Nunca incluir:** valores de segredos (`.env`, chaves `service_role`/`sb_secret_`, tokens), hashes/senhas, sessões, métricas, logs ou dados operacionais de clientes (clientes seguem o runbook de backup próprio).

## Como o versionamento funciona hoje
1. **Código e Deploy:** todo commit enviado para `main` em `https://github.com/MMagnoDev/Ritclean.git` já fica versionado no GitHub e dispara o build/deploy automático na Vercel (`ritclean.vercel.app`).
2. **Banco e Auth:** o esquema e dados operacionais ficam persistidos no Supabase (`public.*`, `auth.users` e bucket `ritclean-files`).
3. **Cópia no Google Drive (sob demanda ou via integração conectada):**
   - Só criar uma nova pasta datada no Drive quando houver alteração real de código publicado, configuração ou regras de acesso.
   - Gerar o pacote localmente com `scripts/configuration_backup.py` a partir do commit publicado exato, validando SHA-256 e extração antes do envio.
   - Somente após confirmar todos os arquivos enviados (tamanho, pasta pai e SHA-256) e atualizar `Ultima alteracao.txt` e `Ultima configuracao.json`, considerar o backup no Drive concluído.

## Quando não há integração com o Drive no ambiente
Se o ambiente atual não possuir conector/autenticação do Google Drive ativa:
- O deploy no GitHub/Vercel e a persistência no Supabase **não são afetados**.
- Registrar claramente ao usuário que a publicação no GitHub/Vercel foi concluída e que a cópia no Google Drive não foi executada por ausência de integração conectada.
