# Atualização do Bedrock

## Evidências de 15/12/2026

Diagnóstico inicial por consulta somente leitura, antes da correção. Os horários abaixo são os do log da VPS.

- Em 08/09 e 16/09 foram instaladas as versões 1.26.45.1 e 1.26.51.1, respectivamente. Em 09/09 e 18/09, às 05h30, o gerenciador voltou a instalar 1.26.20.5. As quatro execuções registraram sucesso. O cron das 05h30 chamava update sem argumentos e o script usava um link fixo para 1.26.20.5.
- Em 15/12 houve bloqueios a cada dois minutos de 06h12 a 07h26 e de 12h00 a 12h12. O envio de backup terminou às 12h12min33s. O bloqueio impede operações simultâneas. Não apagar o arquivo de lock.
- O gerenciador original chamava graceful_stop antes de download_update_zip. Se o download, a extração ou a gravação da versão falhar, o fluxo pode terminar antes de start_server. O histórico consultado não comprova essa falha específica.
- Em 08/09 os logs locais contêm ECONNRESET e 56 erros de desconexão entre 15h19 e 15h21 UTC. Esses registros não demonstram que a parada do jogo causou a queda do SSH.

## Como investigar

Publicar API e frontend juntos. A API usa SSH_KEY com o conteúdo da chave, VPS_IP, SSH_USER e BEDROCK_MANAGER_PATH=/home/ubuntu/minecraft/bedrock_manager.sh. O usuário SSH precisa de Python 3, diretório pessoal gravável e da autorização sudo já existente para executar o update como ubuntu.

O POST /api/server/update retorna 202 ao iniciar. O GET na mesma rota exige a permissão update e lê a última execução iniciada pelo painel. As duas telas mostram até 64 KiB finais de stdout e stderr. A saída completa fica em ~/.bedrock-panel/update-*/log do usuário SSH. O arquivo current identifica a execução mais recente. Os registros podem conter URLs sensíveis e não têm expiração automática.

Se faltar retorno, aguardar a reconexão e conferir o início e a saída antes de repetir. Em caso de interrupção, conferir o processo Bedrock. Código zero também pode significar que nenhuma atualização era necessária. O gerenciador também registra as tarefas externas no log da VPS. Para consultá-los na VPS, use `sudo -n -u ubuntu tail -n 100 /home/ubuntu/bedrock_manager.log`. Oculte URLs antes de compartilhar.

## Instalação de 15/12/2026

O arquivo deploy/bedrock_manager.sh foi instalado em /home/ubuntu/minecraft/bedrock_manager.sh com o jogo em execução. Uma cópia do original foi guardada fora da instalação. O cron continua executando backup a cada seis horas, watchdog a cada dois minutos e update às 05h30 no horário da VPS.

O update sem argumentos mantém a versão atual, salvo se o usuário ubuntu configurar uma URL em ~/.bedrock-update-url. O link deve seguir o formato https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server-X.X.X.X.zip com quatro componentes numéricos. Não há descoberta automática de releases. A comparação usa o nome do arquivo e .bedrock_version. A validação do ZIP e do formato ELF não autentica a versão interna do binário.

A instalação anterior fica em ~/.bedrock-previous até a tentativa seguinte. Uma falha após a troca de diretórios aciona a recuperação. Se houver interrupção abrupta, a próxima execução detecta .pending-update e tenta recuperar. A confirmação exige processo estável e socket UDP. Se a parada não for confirmada, o script evita substituir arquivos em uso. Conferir o log e a sessão antes de intervir manualmente. Em caso de rollback, mudanças feitas no mundo durante a validação ficam na cópia rejeitada.

O teste deploy/test-update.sh recebe o caminho absoluto do gerenciador em Linux e usa HOME temporário, ZIP fictício e funções simuladas para rede, jogo e nuvem. A troca de diretórios usa renameat2 real. Não foi feita atualização real do jogo.

Para repetir os testes locais, execute `cd backend && node --import tsx --test tests/*.test.ts`. Eles usam uma pasta temporária e um cliente SSH simulado.

## Monitoramento da VPS

A API inicia uma conexão SSH separada para cada processo do backend. A cada 10 segundos, lê contadores do Linux com Python 3 e timeout, sem sudo. O endpoint GET /api/server/vps exige a permissão status. A chave pode ser fornecida em SSH_KEY ou pelo caminho SSH_KEY_PATH relativo ao diretório de execução da API. SSH_KEY tem prioridade.

Os intervalos de consulta do painel são 10, 30 e 60 minutos. A RAM usada desconta MemAvailable. O disco corresponde ao volume que contém /home. A rede soma as interfaces exceto loopback, o que pode contar tráfego de interfaces virtuais mais de uma vez. CPU e taxas de rede usam diferenças entre amostras consecutivas. A primeira coleta após uma falha ou reinício não tem taxas.

O histórico fica na memória de cada processo por até uma hora. Reiniciar a API limpa o histórico. Falta de leitura pode indicar problema de SSH, credenciais, rede ou coleta. O estado do Minecraft se baseia no processo bedrock_server, sem garantir que jogadores consigam entrar.

## Backup e Drive em 16/12/2026

A criação e leitura completa do arquivo local continuam obrigatórias. O envio usa timeout de 120 segundos, com até 5 segundos para encerramento forçado. O painel mostra as estatísticas do rclone no log da atualização a cada 5 segundos quando disponíveis. Saída zero do update pode incluir aviso de envio pendente.

Cada arquivo validado recebe um marcador .pending, removido após o envio. A cada backup agendado (6 horas), o gerenciador tenta também o pendente anterior mais antigo, um por execução. O resultado fica em ~/bedrock_manager.log. A retenção de 14 arquivos locais inclui pendentes, com aviso antes da remoção. A limpeza remota de arquivos com mais de 15 dias roda apenas após envio bem-sucedido do novo backup agendado.
