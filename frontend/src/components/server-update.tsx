'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient, type UpdateState } from '@/lib/api';
import { toast } from 'sonner';
import { RefreshCw, ArrowUpCircle } from 'lucide-react';

const labels = {
  idle: 'Nenhum registro de atualização',
  running: 'Atualização em andamento',
  success: 'Script concluído. Confira se o servidor voltou a ficar online.',
  error: 'Falha na atualização',
  interrupted: 'Execução interrompida sem código de saída',
};

export function ServerUpdate() {
  const [updateUrl, setUpdateUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [job, setJob] = useState<UpdateState>();
  const [warning, setWarning] = useState('');
  const isUpdating = process.env.NEXT_PUBLIC_READ_ONLY === '1' || sending || !job || !!warning || job.status === 'running';

  const lastStage = job?.output?.split('\n').reverse().find(line => /^\[\d{4}-/.test(line));

  useEffect(() => {
    if (sending) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await apiClient.getUpdate();
        if (!active) return;
        setJob(result);
        setWarning('');
        timer = setTimeout(poll, result.status === 'running' ? 3000 : 15000);
      } catch (error) {
        if (!active) return;
        setWarning(error instanceof Error ? error.message : 'Sem conexão');
        timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sending]);

  const handleUpdateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isUpdating) return;
    if (!updateUrl.trim()) return toast.error('Cole o link da atualização');
    setSending(true);
    try {
      setJob(await apiClient.updateBedrock(updateUrl.trim()));
      setUpdateUrl('');
      toast.success('Solicitação aceita pela VPS');
    } catch (error) {
      setJob(undefined);
      toast.error(error instanceof Error ? error.message : 'Início não confirmado');
    } finally {
      setSending(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3 sm:pb-4">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
          <ArrowUpCircle className="w-4 h-4 sm:w-5 sm:h-5" />
          Atualização do Bedrock
        </CardTitle>
        <CardDescription className="text-xs sm:text-sm">
          Cole o link oficial do ZIP do Bedrock para Linux com a versão no nome
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleUpdateSubmit} className="space-y-3 sm:space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              aria-label="Link oficial do ZIP do Bedrock"
              value={updateUrl}
              onChange={(event) => setUpdateUrl(event.target.value)}
              placeholder="https://www.minecraft.net/…/bedrock-server.zip"
              disabled={isUpdating}
              className="h-11 min-w-0 text-sm"
            />
            <Button 
              type="submit" 
              disabled={isUpdating} 
              className="w-full h-11 action-button sm:w-auto sm:flex-none"
            >
              {sending || job?.status === 'running' ? (
                <RefreshCw className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <ArrowUpCircle className="w-4 h-4 mr-2" />
              )}
              Atualizar
            </Button>
          </div>

          <div className="space-y-2 text-sm text-[var(--subtle)]">
            {warning && <p role="alert" className="text-[var(--danger)]">
              {warning}. Tentando reconectar. Os dados anteriores podem estar desatualizados.
            </p>}
            <p role="status" className={warning || job?.status === 'error' || job?.status === 'interrupted' ? 'font-semibold text-[var(--danger)]' : undefined}>{sending ? 'Enviando solicitação…' : job ? labels[job.status] : 'Consultando a VPS…'}</p>
            {job?.startedAt && <p className="text-xs text-muted-foreground">
              Início em {new Date(job.startedAt).toLocaleString('pt-BR')}
              {job.exitCode != null && ` · Saída ${job.exitCode}`}
            </p>}
            {lastStage && <p className="break-all text-xs">Última etapa registrada · {lastStage}</p>}
            {job?.output && <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-3 text-xs">
              {job.output}
            </pre>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
