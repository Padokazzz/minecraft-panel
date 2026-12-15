import { createMonitor } from '@/services/vpsMonitor';
import { updateCommand } from '@/services/updateJob';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { authenticateToken, requirePermission } from '@/middleware/auth';
import { sshService } from '@/services/sshService';
import { logger } from '@/utils/logger';
import { ServerStatus, Player, CommandResult, JWTPayload } from '@/types';


function getBedrockManagerPath(): string {
  return process.env.BEDROCK_MANAGER_PATH || '/home/ubuntu/minecraft/bedrock_manager.sh';
}

function getBedrockManagerBashPath(): string {
  return process.env.BEDROCK_MANAGER_BASH_PATH || '/usr/bin/bash';
}

function validateBedrockUpdateUrl(updateUrl: string): string {
  const trimmedUrl = updateUrl.trim();
  const parsedUrl = new URL(trimmedUrl);

  if (!/^https:\/\/(www\.)?minecraft\.net\/bedrockdedicatedserver\/bin-linux\/bedrock-server-\d+\.\d+\.\d+\.\d+\.zip$/.test(trimmedUrl)) {
    throw new Error('Link oficial do Bedrock Linux inválido');
  }

  return parsedUrl.toString();
}

function parsePlayerNamesFromLogs(output: string): string[] {
  const activePlayers = new Set<string>();
  const lines = output.replace(/\r/g, '\n').split('\n');

  for (const line of lines) {
    const connectedMatch =
      line.match(/Player connected:\s*([^,]+)/i) ||
      line.match(/Player Spawned:\s*([^\s,]+)/i);

    if (connectedMatch) {
      activePlayers.add(connectedMatch[1].trim());
    }

    const disconnectedMatch =
      line.match(/Player disconnected:\s*([^,]+)/i) ||
      line.match(/Player left:\s*([^,]+)/i);

    if (disconnectedMatch) {
      activePlayers.delete(disconnectedMatch[1].trim());
    }
  }

  return [...activePlayers];
}

function parseListOutput(output: string): { playerCount: number; maxPlayers: number; playerNames: string[] } | null {
  const normalizedOutput = output.replace(/\r/g, '\n');
  const matches = [
    ...normalizedOutput.matchAll(/There are\s+(\d+)\s+of\s+a\s+max\s+of\s+(\d+)\s+players online:\s*([^\n]*)/gi),
    ...normalizedOutput.matchAll(/There are\s+(\d+)\/(\d+)\s+players online:\s*([^\n]*)/gi),
  ].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

  const latestMatch = matches.at(-1);

  if (!latestMatch) {
    return null;
  }

  const playerCount = parseInt(latestMatch[1], 10);
  const maxPlayers = parseInt(latestMatch[2], 10);
  let playerNames = (latestMatch[3] || '')
    .split(',')
    .map(name => name.trim())
    .filter(Boolean);

  if (playerCount > 0 && playerNames.length === 0) {
    playerNames = parsePlayerNamesFromLogs(normalizedOutput).slice(-playerCount);
  }

  return {
    playerCount,
    maxPlayers,
    playerNames,
  };
}

async function getMinecraftStatus(): Promise<ServerStatus> {
  const screenResult = await sshService.executeCommand(
    `if pgrep -u ubuntu -x bedrock_server >/dev/null; then
       echo running
     elif [ "$?" = 1 ]; then
       echo stopped
     else exit 1; fi
     sudo -n -u ubuntu cat /home/ubuntu/minecraft/.bedrock_version 2>/dev/null || true`
  );

  if (!screenResult.success) {
    throw new Error(screenResult.error || 'Failed to check Bedrock process');
  }

  const [state, version = '—'] = screenResult.output.trim().split('\n');
  const isOnline = state === 'running';

  if (!isOnline) {
    return {
      online: false,
      players: {
        online: 0,
        max: 20,
        list: []
      },
      version,
      motd: 'Minecraft Server'
    };
  }

  let players: Player[] = [];
  let playerCount = 0;
  let maxPlayers = 20;

  // Keep the command and carriage return in the same screen write.
  const listResult = await sshService.executeCommand(
    "sudo -n -u ubuntu screen -S minecraft -p 0 -X stuff \"list$(printf '\\r')\" && sleep 1 && sudo -n -u ubuntu screen -S minecraft -p 0 -X hardcopy /tmp/mc_list.txt && sudo -n -u ubuntu cat /tmp/mc_list.txt"
  );

  if (listResult.success) {
    const parsedList = parseListOutput(listResult.output);

    if (parsedList) {
      playerCount = parsedList.playerCount;
      maxPlayers = parsedList.maxPlayers;

      players = parsedList.playerNames.map(name => ({
        name,
        uuid: '',
        online: true
      }));
    }
  }

  return {
    online: true,
    players: {
      online: playerCount,
      max: maxPlayers,
      list: players
    },
    version,
    motd: 'Minecraft Server'
  };
}

export async function serverRoutes (fastify: FastifyInstance){

    const monitor = createMonitor();
    let stopMonitor: (() => Promise<void>) | undefined;
    fastify.addHook('onReady', async () => { stopMonitor = monitor.start(); });
    fastify.addHook('onClose', async () => { await stopMonitor?.(); });
    fastify.get('/vps', { preHandler: requirePermission('status') }, async (_, reply) => {
        return reply.header('Cache-Control', 'no-store').send(monitor.snapshot());
    });

    fastify.get('/status', {
        preHandler: requirePermission('status'),
    }, async (request: FastifyRequest, reply: FastifyReply) => {
        try {
            const serverStatus = await getMinecraftStatus();
            return reply.send(serverStatus);
        } catch (error) {
            logger.error('Error getting server status:', error);
            return reply.code(500).send({ error: 'Failed to get server status' });
        }
    })

    fastify.get('/players', {
        preHandler: requirePermission('players'),
    }, async (request: FastifyRequest, reply: FastifyReply) => {
        try {
            const status = await getMinecraftStatus();
            return reply.send({
                online: status.players.online,
                max: status.players.max,
                list: status.players.list,
            });
        } catch (error) {
            logger.error('Error getting players:', error);
            return reply.code(500).send({ error: 'Failed to get players' });
        }
    })

    fastify.get('/status/ws', { websocket: true }, (socket, request) => {
        try {
            const url = new URL(request.url, `http://${request.headers.host}`);
            const token = url.searchParams.get('token') || request.cookies.token;

            if (!token) {
                socket.close(1008, 'Token nao fornecido');
                return;
            }

            jwt.verify(token, process.env.JWT_SECRET!) as JWTPayload;
        } catch (error) {
            socket.close(1008, 'Token invalido');
            return;
        }

        let interval: NodeJS.Timeout | null = null;

        const sendStatus = async () => {
            try {
                const status = await getMinecraftStatus();

                if (socket.readyState === socket.OPEN) {
                    socket.send(JSON.stringify({
                        type: 'server-status',
                        data: status,
                    }));
                }
            } catch (error) {
                logger.error('Error sending websocket status:', error);

                if (socket.readyState === socket.OPEN) {
                    socket.send(JSON.stringify({
                        type: 'error',
                        message: 'Failed to get server status',
                    }));
                }
            }
        };

        sendStatus();
        interval = setInterval(sendStatus, 5000);

        socket.on('close', () => {
            if (interval) {
                clearInterval(interval);
            }
        });
    });

    fastify.post('/command', {
        preHandler: requirePermission('terminal')
    }, async (request: FastifyRequest, reply: FastifyReply) => {
        
        try{
            const { command } = request.body as { command: string };
            
            const sanitizedCommand = command.replace(/[;&|`$(){}[\]"]/g, '').trim();
            
            if (!sanitizedCommand) {
                return reply.status(400).send({
                    error: 'Comando inválido',
                });
            }

            const result = await sshService.executeCommand(
                `sudo -n -u ubuntu screen -S minecraft -p 0 -X stuff "${sanitizedCommand}" && sudo -n -u ubuntu screen -S minecraft -p 0 -X stuff "$(printf '\\r')"`
            );

            const response: CommandResult = {
                success: result.success,
                output: result.success ? 'Comando enviado com sucesso' : 'Falha ao enviar comando',
                error: result.error,
            };

            logger.info(`Command executed by ${request.user?.username}: ${sanitizedCommand}`);
          return reply.send(response);
        } catch (error) {
            logger.error('Error executing command:', error);
            reply.code(500).send({ error: 'Failed to execute command' });
        }

    })

    async function queryUpdate(manager?: string[]) {
        const result = await sshService.executeCommand(updateCommand(manager));
        if (!result.success) throw new Error(result.error || 'SSH sem resposta');
        return JSON.parse(result.output);
    }

    fastify.get('/update', {
        preHandler: requirePermission('update')
    }, async (_, reply) => {
        reply.header('Cache-Control', 'no-store');
        try {
            return await queryUpdate();
        } catch (error) {
            logger.error('Update status unavailable', error);
            return reply.code(503).send({ error: 'Sem retorno da VPS' });
        }
    });

    fastify.post('/update', {
        preHandler: requirePermission('update')
    }, async (request, reply) => {
        let url: string;
        try {
            url = validateBedrockUpdateUrl((request.body as { updateUrl: string }).updateUrl);
        } catch {
            return reply.code(400).send({ error: 'Use o link oficial do ZIP Linux do Minecraft com a versão' });
        }
        try {
            const job = await queryUpdate(['sudo', '-n', '-u', 'ubuntu', getBedrockManagerBashPath(),
                getBedrockManagerPath(), 'update', url]);
            if (job.status === 'busy') {
                return reply.code(409).send({ error: 'Já existe uma atualização em andamento' });
            }
            logger.info(`Bedrock update ${job.id} requested by ${request.user?.username}`);
            return reply.code(202).send(job);
        } catch (error) {
            logger.error('Update launch unconfirmed', error);
            return reply.code(503).send({ error: 'Início não confirmado. Confira o registro antes de repetir.' });
        }
    });

    fastify.get('/logs', {
        preHandler: requirePermission('logs'),
    }, async (request: FastifyRequest, reply: FastifyReply) => {
        try {
            const { lines = '50' } = request.query as { lines?: string };
            if (typeof lines !== 'string' || !/^[1-9]\d{0,2}$/.test(lines) || Number(lines) > 500) {
                return reply.code(400).send({ error: 'Informe de 1 a 500 linhas' });
            }
            
            const result = await sshService.executeCommand(
                `sudo -n -u ubuntu screen -S minecraft -p 0 -X hardcopy /tmp/mc_logs.txt && sudo -n -u ubuntu cat /tmp/mc_logs.txt | tail -n 500`
            );
            
            if (result.success) {
                return reply.send({
                    logs: result.output.trimEnd().split('\n').slice(-Number(lines)).filter(line => line.trim()),
                });
            }
            
            return reply.status(500).send({
                error: 'Erro ao obter logs',
            });
        } catch (error) {
            logger.error('Error getting logs:', error);
            return reply.status(500).send({
                error: 'Erro ao obter logs',
            });
        }
    })
}
