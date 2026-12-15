# Painel Minecraft Bedrock

Acompanhe o servidor Bedrock e a VPS pelo navegador. Durante uma atualização, o Minecraft pode ficar offline enquanto os gráficos da máquina e o registro da instalação continuam disponíveis por SSH.

![Visão geral do Bedrock com jogadores conectados, uso de CPU, memória, disco e swap e gráficos de rede](docs/images/visao-geral.png)

*As imagens deste guia usam os componentes do painel com dados fictícios. O tema acompanha o navegador por padrão e pode ser alterado em Aparência.*

[Instalação local](#instalação-local) · [Preparação da VPS](#preparação-da-vps) · [Atualizações](#atualizações) · [API](#api)

## Como interpretar o painel

| Sinal | O que ele informa |
| --- | --- |
| Minecraft | O painel verifica o processo `bedrock_server` e consulta a sessão `screen` para listar jogadores. O status chega por WebSocket a cada 5 segundos. |
| VPS | A API coleta métricas por SSH a cada 10 segundos, independentemente do jogo. Os gráficos mostram os últimos 10, 30 ou 60 minutos. |
| Logs do Minecraft | A tela lê a saída recente da sessão `screen` a cada 5 segundos. A leitura pode parar quando a sessão encerra. |
| Atualização | O painel consulta o progresso da tarefa gravado na VPS a cada 3 segundos enquanto ela está em execução. |

**Minecraft offline com a VPS conectada** pode ser uma etapa normal da instalação. Consulte o registro da atualização. Se o SSH também cair, o painel deixa de receber medições e só consegue recuperar o estado da tarefa após a reconexão.

O histórico de métricas fica na memória da API por até uma hora. A coleta continua com o navegador fechado, mas reiniciar a API apaga a série. CPU e tráfego precisam de duas amostras para mostrar a primeira leitura.

## Perfis de acesso

| Ação | Administrador | Operador |
| --- | :---: | :---: |
| Consultar status, jogadores e métricas | Sim | Sim |
| Ler, pausar a visualização e baixar logs | Sim | Sim |
| Iniciar e acompanhar atualizações | Sim | Sim |
| Enviar comandos e usar ações rápidas do terminal | Sim | Não |

### Logs do operador

A aba **Logs** permite acompanhar a saída do jogo sem um campo de comando. A API também verifica a permissão de envio. **O operador ainda pode iniciar uma atualização**, o que pode interromper o jogo.

![Aba Logs do operador com opções para ver o registro original, pausar a leitura e baixar a saída](docs/images/logs.png)

### Terminal do administrador

O administrador pode digitar comandos e usar as ações rápidas **Jogadores**, **Salvar** e **Parar**.

![Terminal em modo escuro com ações rápidas e campo de comando do administrador](docs/images/terminal.png)

## Instalação local

Use Node.js 22.13 ou superior, npm e Git. A interface usa Next.js 16, React 19 e Tailwind CSS. A API usa Fastify 5, TypeScript e `ssh2`. As contas são configuradas por variáveis de ambiente.

### 1. Instale as dependências

```bash
git clone https://github.com/Padokazzz/minecraft-panel.git
cd minecraft-panel
npm ci --prefix backend
npm ci --prefix frontend
cp -n .env.example .env
```

### 2. Configure a API

Edite o arquivo `.env` na raiz do projeto, criado a partir de [.env.example](.env.example). Gere um segredo para `JWT_SECRET` com `openssl rand -hex 32`.

Para gerar o valor de `ADMIN_PASSWORD_HASH`, execute o bloco em **Bash**, na raiz. A senha fica oculta durante a digitação.

```bash
read -r -s -p 'Senha do painel: ' SENHA
printf '\n'
printf '%s' "$SENHA" | node -e 'const senha = require("node:fs").readFileSync(0, "utf8"); console.log(require("./backend/node_modules/bcryptjs").hashSync(senha, 12))'
unset SENHA
```

| Variáveis | Como preencher |
| --- | --- |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` | Nome do administrador e hash bcrypt completo, incluindo os caracteres `$`. |
| `OPERATOR1_USERNAME`, `OPERATOR1_PASSWORD_HASH` | Conta opcional. Repita a geração do hash para cada senha. Use o prefixo `OPERATOR2_` para a segunda conta. |
| `VPS_IP`, `SSH_USER` | Endereço da VPS e usuário SSH na porta 22. |
| `SSH_KEY_PATH` | Caminho absoluto da chave privada na máquina que executa a API. A alternativa `SSH_KEY` recebe o conteúdo da chave e tem prioridade. |
| `FRONTEND_URL` | Origem permitida pelo CORS. Use `http://localhost:3000` no desenvolvimento. |
| `PANEL_HOST`, `PORT` | O exemplo limita a API à máquina local na porta 3001. |

Mantenha o `.env` e as chaves privadas fora do Git. Para testar com uma VPS real sem liberar comandos ou atualizações, defina **`PANEL_READ_ONLY=1`** no `.env` e `NEXT_PUBLIC_READ_ONLY=1` em `frontend/.env.local`. O bloqueio efetivo é feito pela API.

### 3. Inicie os dois serviços

No primeiro terminal, carregue explicitamente o arquivo da raiz.

```bash
cd backend
node --env-file=../.env --import tsx --watch src/app.ts
```

No segundo terminal, partindo da raiz, inicie a interface.

```bash
cd frontend
npm run dev
```

Abra [localhost:3000](http://localhost:3000). O endpoint [localhost:3001/health](http://localhost:3001/health) confirma que a API responde. Para verificar a conexão SSH, entre no painel e confira o indicador da VPS.

## Preparação da VPS

A configuração atual pressupõe um servidor Bedrock já instalado em Linux. Antes de liberar atualizações, confira os seguintes itens.

- O usuário `ubuntu` executa o jogo em `/home/ubuntu/minecraft` na sessão GNU Screen `minecraft`. O diretório contém `bedrock_server`, um `start.sh` executável e `.bedrock_version` com a versão instalada.
- A coleta usa Python 3, `/proc` e `timeout`. O gerenciamento também usa Bash, `pgrep`, `flock`, `curl`, `tar` e `rclone`.
- Instale o [gerenciador de atualizações](deploy/bedrock_manager.sh) em `/home/ubuntu/minecraft/bedrock_manager.sh`. Publicar a interface e a API não atualiza essa cópia. Confira `BEDROCK_MANAGER_PATH` e `BEDROCK_MANAGER_BASH_PATH`.
- O usuário SSH precisa executar as operações previstas como `ubuntu` via `sudo -n`. Restrinja as permissões aos comandos necessários e proteja o script contra alterações pelo usuário de acesso.
- Configure o destino `Drive:minecraft-backups` do `rclone` para o usuário que executa o script. **O script exclui arquivos com mais de 15 dias nesse destino.** Use uma pasta dedicada e verifique se consegue restaurar um backup.

## Atualizações

1. Copie o link HTTPS oficial do pacote Linux. O formato aceito é `https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server-X.X.X.X.zip`, com quatro números de versão e sem parâmetros.
2. Inicie a atualização pelo painel. A resposta `202` confirma que a tarefa foi aceita. Acompanhe a saída até o resultado final.
3. O gerenciador baixa e valida o pacote antes de parar o jogo. Acompanhe o backup, a instalação, a inicialização e a verificação da porta UDP. Se a inicialização falhar, o script tenta restaurar a versão anterior.
4. Confirme o resultado, a versão e o retorno do jogo. É possível entrar em outro dispositivo e consultar a mesma tarefa.

O estado da última tarefa fica em `.bedrock-panel/` no diretório pessoal do usuário SSH. A API mostra o trecho final da saída, até cerca de 64 KiB. Se receber `409`, já há uma atualização em andamento. Se receber `503` ao iniciar, consulte `GET /api/server/update` antes de tentar novamente. A tarefa pode ter começado mesmo sem confirmação.

Consulte o [diagnóstico de atualização](DIAGNOSTICO-UPDATE.md) para investigar falhas.

## API

O login recebe `username` e `password`. Nas rotas HTTP protegidas, use o cookie de sessão ou `Authorization: Bearer <token>`. O painel usa o cookie para conectar o WebSocket.

| Método | Caminho | Função |
| --- | --- | --- |
| GET | `/health` | Disponibilidade da API |
| POST | `/api/auth/login`, `/api/auth/logout` | Abrir ou encerrar sessão |
| GET | `/api/auth/verify` | Verificar sessão |
| GET | `/api/server/status`, `/api/server/players` | Estado do jogo e jogadores |
| WS | `/api/server/status/ws` | Receber status periódico |
| GET | `/api/server/vps` | Consultar histórico de métricas |
| GET | `/api/server/logs?lines=120` | Ler de 1 a 500 linhas, com padrão de 50 |
| POST | `/api/server/command` | Enviar `{"command":"list"}` como administrador |
| POST | `/api/server/update` | Iniciar instalação com o campo `updateUrl` |
| GET | `/api/server/update` | Consultar a última tarefa |

## Produção e testes

Defina `FRONTEND_URL` com a origem HTTPS da interface. Antes do build, defina `NEXT_PUBLIC_API_URL` em `frontend/.env.local` com a origem HTTPS da API, sem `/api` nem barra final. Configure o proxy para aceitar WebSocket em `/api/server/status/ws`. A partir de outro dispositivo, `localhost` aponta para o próprio dispositivo.

Execute cada serviço em um processo separado, a partir da raiz do projeto.

```bash
(cd backend && npm run build && node --env-file=../.env dist/app.js)
```

```bash
(cd frontend && npm run build && npm start)
```

Para verificar a API e os tipos da interface, execute na raiz.

```bash
(cd backend && node --import tsx --test tests/*.test.ts)
(cd frontend && npx tsc --noEmit --incremental false)
```

Em Linux, use `bash deploy/test-update.sh "$PWD/deploy/bedrock_manager.sh"` para simular a atualização em diretórios temporários.

## Projeto

[Auditoria visual](AUDITORIA-VISUAL.md) · [Licença MIT](LICENSE) · [Leonardo Padilha](https://github.com/Padokazzz)
