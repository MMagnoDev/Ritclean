# PINs dos colaboradores

Comercial: cada venda, edição e fechamento do dia exige o nome e o PIN do
vendedor responsável. O auxiliar é registrado como colaboração, sem receber
acesso ao PIN do responsável. O responsável de uma venda existente é preservado.

Design: iniciar ou retomar a jornada exige nome e PIN individual. Rafael continua
sem jornada ou graduação; ao iniciar um projeto, confirma seu nome e o PIN
universal da liderança. As demais confirmações de atividades continuam no fluxo
existente.

Em Segurança e backup, a liderança pode criar PINs pendentes e redefinir um PIN.
Cada código gerado tem oito dígitos e aparece somente na criação. A redefinição
invalida o anterior. Nenhum colaborador usa o PIN universal como alternativa ao
seu PIN individual. Os líderes não têm credenciais individuais.

Os códigos são derivados com PBKDF2 e salt exclusivo. A tabela employee_pins
guarda somente hashes, salts, revisões e controle de tentativas. Cinco tentativas
incorretas bloqueiam apenas aquele colaborador por até 15 minutos. As gravações
conferem a revisão da credencial para impedir uso de uma autorização revogada.

O provisionamento de PINs pendentes por serviço depende do acesso proprietário
privado do Sites. Ele nunca redefine credenciais existentes. Não alterar essa
fronteira de acesso para tornar a aplicação pública sem rever a autorização.

PINs e hashes não entram no workspace, nos registros comerciais, nos logs nem
nos backups de clientes ou configuração. Após uma reconstrução, configure a
senha universal e gere novos PINs individuais em Segurança e backup.
