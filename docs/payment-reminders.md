# Lembretes de pagamentos — revisão 1

A agenda /api/payments exige sessão de liderança com PIN. A cobrança ChatGPT começa pendente de valor e vencimento reais; não estimar preços nem dados financeiros.

A rotina vinculada ao Site lê GET /api/payment-reminders na URL publicada com acesso de serviço obtido por Sites get_site, somente em memória e no cabeçalho OAI-Sites-Authorization. Confirmar projeto e acesso privado do proprietário. A rota expõe apenas alertas de contas não quitadas que vencem hoje ou amanhã, em America/Sao_Paulo, e nomes de cadastros incompletos. Nenhum token, PIN ou sessão integra os registros.

Cada execução: ler os alertas e avisar o proprietário com nome da conta, valor e data; distinguir “vence amanhã” e “vence hoje”. Cada vencimento terá as duas oportunidades, na véspera e no dia. Se alerts estiver vazio, não emitir aviso de cobrança. Se a leitura falhar, informar a falha; nunca interpretar erro como ausência de contas. Não marcar pagamento como quitado nem enviar mensagens a terceiros. Não repetir avisos só para informar cadastros pendentes.

O agendamento é diário pela manhã. Os avisos externos dependem da execução e das notificações do ChatGPT; não há promessa de despertador sonoro ou funcionamento com a assinatura suspensa. A agenda exibe os mesmos alertas quando aberta pela liderança.
