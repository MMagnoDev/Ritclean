# Comercial e execução — atualizado em 25/11/2026

## Vendas

- Venda registrada já está fechada. Registro, metas e ranking usam todas as vendas do mesmo período diário, semanal ou mensal, sem fechamento diário adicional.
- Todos os totais comerciais, metas, ranking e canais usam o valor líquido depois das taxas. O bruto permanece identificado separadamente para conferência. Exemplo: R$ 499,00 em 2x, com taxa de 7% (R$ 34,93), soma R$ 464,07 ao realizado do dia, da semana e do mês.
- Crédito: 5% da venda + 1% por parcela (1x = 6%, 2x = 7%, 3x = 8%). Sem tarifa fixa em reais. Migração v2 recalcula os registros existentes e conserva os valores anteriores em `feeReset` para recuperação.
- Novos registros exigem contrato e comprovante de pagamento enviados ao armazenamento, confirmação e PIN do vendedor. Toda a equipe comercial pode escolher de 1 a 24 parcelas no cartão e salvar com sua identificação e PIN, sem desbloqueio da liderança. A escolha funciona no cadastro e na edição das vendas ainda não encaminhadas; o responsável original é preservado.
- O parcelamento recalcula as taxas e o líquido na tela e no servidor: 5% sobre a venda mais 1% por parcela. O vendedor escolhe as parcelas acordadas com o cliente; os percentuais continuam padronizados pelo sistema.
- Clientes novos deriva das vendas, dividido em Clean e Minimum. O suporte completa prazos e entregas; o encaminhamento exige os documentos obrigatórios conforme a regra do cadastro, planejamento válido e confirmação. Venda, projeto e vínculos dos anexos existentes são gravados atomicamente.

### Liberação e acerto de novembro — 25/11/2026

- Migração única `commercialReconciliation.version=1`: todas as vendas já persistidas na primeira leitura desta versão recebem `documentsExemption` com motivo, política e data. Inclui vendas já cadastradas no dia da mudança. O snapshot dos IDs liberados permanece no registro comercial.
- Essas vendas podem ser editadas e encaminhadas sem contrato ou comprovante ausentes. A interface mostra “Liberado · registro anterior”; anexos continuam opcionais. Arquivos existentes são preservados e verificados, e anexos adicionados depois exigem confirmação de correspondência ao cliente.
- Toda venda criada após a migração exige contrato, comprovante e confirmação, mesmo com data retroativa. A dispensa nunca é aceita do comando enviado pelo navegador.
- O total de novembro de 2026 é reconciliado uma vez para R$ 61.646,83. `monthlyAdjustments['2026-11']` registra a soma de vendas no snapshot, o alvo, a diferença em centavos, data e motivo. O total do mês soma as vendas reais mais essa diferença fixa; novas vendas aumentam normalmente o total e recarregar não repete o ajuste.
- O ajuste aparece separadamente nos resultados mensais e conta para o progresso da meta mensal. Não cria venda nem altera quantidade, ranking, canais, taxas, líquido dos registros, resultados diários/semanas ou outros meses. As taxas são somadas diretamente dos registros, sem usar o total ajustado para deduzi-las.
- A conversão para totais líquidos preserva o saldo confirmado de R$ 61.646,83 no snapshot original. Somente o ajuste de novembro é convertido uma vez: ajuste anterior mais a diferença entre bruto e líquido das vendas daquele snapshot. `netConversion` preserva data, IDs da base e valores anteriores; vendas cadastradas depois continuam somando pelo líquido. Com a nova venda de R$ 464,07 líquidos, o total passa a R$ 62.110,90. Recarregar não repete a conversão; editar uma venda depois dela altera o total pela diferença líquida.

### Metas pelos dias úteis restantes

- O seletor visível oferece R$ 105 mil, R$ 115 mil, R$ 130 mil e R$ 150 mil. A escolha recalcula imediatamente o saldo, a necessidade diária e semanal, a distribuição no calendário e o progresso mensal. Ela é lembrada neste navegador para o mês corrente e não modifica a meta padrão compartilhada nem os registros de vendas. Ao salvar uma nova meta padrão pela liderança, a visualização volta a esse valor.
- O planejamento usa sempre a data atual de São Paulo, incluindo hoje quando for dia útil. A data de consulta do histórico filtra somente os registros e o ranking.
- Saldo restante = máximo entre zero e (meta mensal − total líquido realizado no mês, incluindo o ajuste mensal). A meta diária é a necessidade líquida adicional por dia útil restante: saldo dividido pelos dias úteis de hoje até o fim do mês. A meta semanal distribui esse mesmo saldo apenas entre os dias úteis que ainda restam nesta semana.
- Os valores já vendidos hoje ou na semana são informativos e não são subtraídos novamente da necessidade adicional. A barra de progresso compara somente o realizado mensal com a meta mensal.
- A distribuição semanal arredonda limites cumulativos em centavos, de modo que a soma das semanas restantes corresponda exatamente ao saldo. Semanas passadas aparecem encerradas. Fins de semana e feriados nacionais são excluídos.
- Exemplo em 25/11/2026 após a nova venda: meta R$ 105.000,00 − realizado líquido R$ 62.110,90 = saldo R$ 42.889,10. Restam os dias 25, 26, 27 e 30: média diária exibida de R$ 10.722,28, R$ 32.166,83 no restante da semana atual e R$ 10.722,27 na semana de 30/11. O arredondamento cumulativo mantém a soma semanal igual ao saldo exato.
- Sem dias úteis restantes, o saldo pendente continua visível e não há divisão por zero. Meta mensal atingida ou superada zera a necessidade adicional.
- A data e os dados são atualizados a cada minuto e ao retornar à aba. A leitura automática é pausada durante edição ou gravação; respostas com versão anterior não substituem dados mais recentes. Um novo cadastro usa a data de hoje, mesmo após consultar vendas antigas.

## Execução

- Cada execução pertence ao responsável e ao ciclo de atividade. Concluir conserva um retrato do tempo no histórico e zera o relógio do card. Trocar etapa, serviço, rodada ou responsável abre outro ciclo. Pausar e retomar a mesma execução conserva seu próprio tempo.
- Todo início, pausa e conclusão exige o PIN do responsável. Sessão de liderança não substitui o PIN individual. Registros manuais de minutos estão desabilitados.
- O registro operacional do card mostra autoria, horário de Brasília, ação, motivo e tempo concluído. Tempos de outros colaboradores não entram no relógio atual.
- O reset de execução de 24/11 preserva projetos, planejamento, anexos, qualidade e pesos previstos de produção. Remove os tempos executados e jornadas dos demais colaboradores, preservando Rafael. Arquiva o workspace anterior em `workspace_archives` e é idempotente. O peso previsto das metas continua separado da execução real.
- Após o reset, todos os responsáveis que executam atividades, inclusive Rafael, abrem o primeiro dia de produção pendente. Apenas as atividades desse dia podem começar. O encerramento é recusado enquanto houver atividades pendentes desse dia ou anteriores. O próximo dia pode ser antecipado depois do encerramento; `productionDay` é separado da data real de execução. Rafael continua fora da graduação competitiva; sua exceção ao reset não dispensa o início da jornada.
- Uma jornada incompleta não libera automaticamente o próximo dia na virada da data. O suporte pode revisar o planejamento pelas ações protegidas existentes.
- O destaque de atenção aparece após mais de 60 minutos entre conclusão e próximo start quando há tarefas pendentes no dia aberto. Mostra responsável, último horário, pendências e eventual motivo de pausa. Some ao retomar ou concluir o dia; não atribui horas produtivas ao intervalo.

Validação: suíte completa de testes de regras e APIs com SQLite/R2 isolados, TypeScript, build e conferência visual. Nenhum teste cria vendas ou utiliza PINs reais em produção.
