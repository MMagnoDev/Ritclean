# RitClean — manutenção autorizada

Depois de publicar uma alteração solicitada pelo usuário, atualize a cópia de
configurações no Drive seguindo docs/configuration-backup-runbook.md e o builder
scripts/configuration_backup.py. Faça a cópia do commit publicado e das
configurações correntes, datada e verificada, preservando as versões anteriores.
O destino autorizado é exclusivamente a pasta de configurações
12x1qsI6e9aMhjLuu-HfMBO_0gsvCxsxD dentro do backup
1FUIqFARIio0BaQYTeWrP_UXJCjBvAQIi. Não copie segredos nem dados operacionais.
Não declare backup concluído antes da verificação do Drive e do ponteiro final.
A rotina horária existente é contingência; não criar automações duplicadas.
