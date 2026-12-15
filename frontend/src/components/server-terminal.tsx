'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api';
import { toast } from 'sonner';
import { Download, RefreshCw, Save, Send, Square, Terminal, Users } from 'lucide-react';

// Collapse only consecutive, identical player-count replies. Keep the raw
// output for inspection and download, including intervening server events.
function groupLogs(lines: string[]) {
  const groups: { line: string; repeats: number; reply?: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1];
    const match = line.trim() === 'list' && next?.match(/^\[[^\]]+ INFO\] (There are \d+\/\d+ players online:?)\s*$/);
    if (!match) {
      groups.push({ line, repeats: 1 });
      continue;
    }
    i++;
    const previous = groups.at(-1);
    if (previous?.reply === match[1]) {
      previous.line = next;
      previous.repeats++;
    } else {
      groups.push({ line: next, repeats: 1, reply: match[1] });
    }
  }
  return groups;
}

export function ServerTerminal({ canSendCommands }: { canSendCommands: boolean }) {
  const [logs, setLogs] = useState<string[]>([]);
  const [raw, setRaw] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const entries = raw ? logs.map(line => ({ line, repeats: 1 })) : groupLogs(logs);
  const [command, setCommand] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);
  const [sending, setIsSending] = useState(false);
  const isSending = sending || process.env.NEXT_PUBLIC_READ_ONLY === '1';
  const [autoRefresh, setAutoRefresh] = useState(true);
  const logsContainer = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const quickCommands = [
    { label: 'Jogadores', command: 'list', icon: Users },
    { label: 'Salvar', command: 'save-all', icon: Save },
    { label: 'Parar', command: 'stop', icon: Square },
  ];

  const fetchLogs = async () => {
    try {
      const logsData = await apiClient.getLogs(120);
      setUnavailable(false);
      setLogs(logsData);
    } catch (error) {
      setUnavailable(true);
      console.error('Error fetching logs:', error);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      void fetchLogs();
    }, 0);

    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(fetchLogs, 5000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh]);

  useEffect(() => {
    const container = logsContainer.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [logs, raw]);

  const sendCommand = async (commandToSend: string) => {
    if (!canSendCommands || isSending) return;
    const trimmedCommand = commandToSend.trim();

    if (!trimmedCommand) {
      toast.error('Digite um comando');
      return;
    }

    setIsSending(true);

    try {
      const result = await apiClient.executeCommand(trimmedCommand);

      if (result.success) {
        toast.success('Comando enviado');
        setCommandHistory((history) => [trimmedCommand, ...history.filter(item => item !== trimmedCommand)].slice(0, 8));
        setCommand('');
        await fetchLogs();
      } else {
        toast.error('Falha ao enviar comando');
      }
    } catch (error) {
      toast.error('Erro ao enviar comando');
      console.error('Error sending command:', error);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendCommand(command);
  };

  const downloadLogs = () => {
    const logContent = logs.join('\n');
    const blob = new Blob([logContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `minecraft-logs-${new Date().toISOString()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success('Logs baixados com sucesso!');
  };

  return (
    <Card>
      <CardHeader className="pb-3 sm:pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Terminal className="w-4 h-4 sm:w-5 sm:h-5" />
              {canSendCommands ? 'Terminal' : 'Logs do Minecraft'}
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {canSendCommands ? 'Saída do Minecraft' : 'Somente leitura'} · {autoRefresh ? 'leitura a cada 5 s' : 'leitura pausada'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" aria-pressed={raw}
              onClick={() => setRaw(value => !value)} className="text-xs">
              {raw ? 'Agrupar consultas' : 'Ver registro original'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAutoRefresh((value) => !value)}
              className={`h-8 text-xs ${autoRefresh ? 'bg-green-50 border-green-200 dark:bg-emerald-900/50 dark:border-emerald-700' : ''}`}
            >
              {autoRefresh ? 'Pausar leitura' : 'Retomar leitura'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Recarregar registros" title="Recarregar registros" onClick={() => void fetchLogs()}
              disabled={isLoadingLogs}
              className="h-8 px-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLogs ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Baixar registros" title="Baixar registros" onClick={downloadLogs}
              disabled={logs.length === 0}
              className="h-8 px-2"
            >
              <Download className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 sm:space-y-4">

        {canSendCommands && (
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {quickCommands.map((quick) => {
              const Icon = quick.icon;

              return (
                <Button
                  key={quick.command}
                  variant="outline"
                  size="sm"
                  onClick={() => void sendCommand(quick.command)}
                  disabled={isSending}
                  className="flex items-center gap-1.5 h-8 text-xs"
                >
                  <Icon className="w-3.5 h-3.5" />
                  {quick.label}
                </Button>
              );
            })}
          </div>
        )}

        {unavailable && <p className="stale text-sm" role="status">
          Console indisponível. {logs.length > 0 && 'Exibindo a última leitura. '}As métricas da VPS continuam abaixo.
        </p>}
        <div className="console rounded-md overflow-hidden">
          <div ref={logsContainer} className="h-[240px] sm:h-[300px] overflow-y-auto p-3 sm:p-4 font-mono text-xs sm:text-sm">
            {isLoadingLogs ? (
              <div className="flex h-full items-center justify-center text-gray-400">
                <RefreshCw className="w-5 h-5 animate-spin" />
              </div>
            ) : entries.length === 0 ? (
              <p className="text-gray-500">Nenhum registro disponível</p>
            ) : (
              <div className="space-y-1">
                {entries.map(({ line, repeats }, index) => (
                  <div key={`${index}-${line}`} className="break-words text-gray-300">
                    {line}
                    {repeats > 1 && <span className="ml-2 text-emerald-300">×{repeats}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {canSendCommands && (
            <form onSubmit={handleSubmit} className="border-t border-white/15 p-2.5 sm:p-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs sm:text-sm text-green-400">&gt;</span>
                <Input
                  value={command}
                  onChange={(event) => setCommand(event.target.value)}
                  aria-label="Comando do Minecraft" placeholder={process.env.NEXT_PUBLIC_READ_ONLY === '1' ? 'Comandos desativados nesta prévia' : 'Digite um comando'}
                  disabled={isSending}
                  className="h-9 sm:h-10 flex-1 border-gray-700 bg-gray-950 font-mono text-xs sm:text-sm text-gray-100 placeholder:text-gray-500"
                />
                <Button type="submit" aria-label="Enviar comando" disabled={isSending} className="h-9 w-9 sm:h-10 sm:w-10 action-button flex-shrink-0">
                  {sending ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>

        {canSendCommands && commandHistory.length > 0 && (
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {commandHistory.map((historyCommand) => (
              <Button
                key={historyCommand}
                variant="secondary"
                size="sm"
                onClick={() => setCommand(historyCommand)}
                className="h-7 text-xs"
              >
                {historyCommand}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
