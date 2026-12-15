'use client';

import { useState, useEffect, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import './dashboard.css';
import { ThemeMenu } from '@/components/theme-menu';
import { VpsMonitor } from '@/components/vps-monitor';
import { ServerStatus } from '@/components/server-status';
import { ServerTerminal } from '@/components/server-terminal';
import { ServerUpdate } from '@/components/server-update';
import { LogOut, ShieldCheck } from 'lucide-react';
import { logout, getUserRole, hasPermission } from '@/lib/auth';
import { toast } from 'sonner';


function subscribeRole(notify: () => void) {
  window.addEventListener('storage', notify);
  return () => window.removeEventListener('storage', notify);
}

export default function DashboardPage() {
  const [selectedTab, setActiveTab] = useState<'overview' | 'terminal'>('overview');
  const role = useSyncExternalStore(subscribeRole, getUserRole, () => null);
  const logsAllowed = role && hasPermission('logs');
  const canSendCommands = hasPermission('terminal');
  const activeTab = logsAllowed ? selectedTab : 'overview';
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }
  }, [router]);

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Logout realizado com sucesso!');
    } catch {
      toast.error('Erro ao fazer logout');
    }
  };

  const tabs = [
    { id: 'overview' as const, label: 'Visão geral' },
    ...(logsAllowed ? [{ id: 'terminal' as const, label: canSendCommands ? 'Terminal' : 'Logs' }] : []),
  ];

  return (
    <div className="dashboard">
      <header className="mast">
        <div className="shell mast-inner">
          <div className="wordmark">Bedrock</div>
          {logsAllowed && <nav aria-label="Painel">
            {tabs.map(({ id, label }) => (
              <button key={id} aria-pressed={activeTab === id} onClick={() => setActiveTab(id)}>
                {label}
              </button>
            ))}
          </nav>}
          <div className="account">
            {process.env.NEXT_PUBLIC_READ_ONLY === '1' && <span className="preview"><ShieldCheck size={14} /> Somente leitura</span>}
            <span className="role-label">{role === 'admin' ? 'Admin' : 'Operador'}</span>
            <ThemeMenu />
            <button onClick={handleLogout} aria-label="Sair" title="Sair"><LogOut size={16} /></button>
          </div>
        </div>
      </header>
      <main className="shell">
        {role && hasPermission('status') && <>
          <ServerStatus />
          {activeTab === 'terminal' && <ServerTerminal canSendCommands={canSendCommands} />}
          <VpsMonitor compact={activeTab === 'terminal'} />
          {hasPermission('update') && <ServerUpdate />}
        </>}
      </main>
    </div>
  );
}
