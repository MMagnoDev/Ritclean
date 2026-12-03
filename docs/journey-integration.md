# Journey — integração comercial e briefing

As vendas do RitClean originam uma Journey por ID de venda, sem duplicar projetos de produção. Apenas nome, empresa, pacote, entregas, condições de prazo e evidências de etapas entram na projeção. Valores, taxas, comprovantes, contratos, PINs e tempos internos nunca entram no portal do cliente.

O formulário de briefing atual é preservado. O link público do formulário vem da configuração por empresa. Uma resposta só libera o prazo quando identificada pela venda ou por telefone normalizado único. Correspondências ambíguas ficam pendentes, sem avançar o projeto. A automação nunca usa a data de importação como se fosse a data de envio do briefing.

Endpoints de integração exigem segredo próprio, além da fronteira privada do RitClean. Segredos ficam nas variáveis da hospedagem e nunca nos documentos. Journey oferece uma projeção por token de alta entropia e mantém o painel de administração restrito ao proprietário.

Novas vendas notificam a Journey depois da confirmação da gravação. Falha de rede não reverte uma venda concluída. A reconciliação periódica e a leitura do portal recuperam notificações perdidas; sincronizar novamente conserva link, briefing, ajustes manuais e histórico.

O Drive do cliente deve ser uma pasta de entregas específica, validada pela equipe. Nunca apontar a pasta raiz ou o arquivo de backup operacional para o cliente. O botão respeita as permissões originais do Google Drive.
