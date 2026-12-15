import { LoginRequest, LoginResponse, ServerStatus, CommandResult } from "@/types";

function getApiBaseUrl(): string {
    if (process.env.NEXT_PUBLIC_API_URL) {
        return process.env.NEXT_PUBLIC_API_URL;
    }

    if (typeof window !== 'undefined') {
        return `${window.location.protocol}//${window.location.hostname}:3001`;
    }

    return "http://localhost:3001";
}

const API_BASE_URL = getApiBaseUrl();

export interface UpdateState {
    status: 'idle' | 'running' | 'success' | 'error' | 'interrupted';
    startedAt?: string;
    exitCode?: number | null;
    output?: string;
}

export interface VpsMetrics {
    cores: number;
    load: number[];
    uptime: number;
    memory: number;
    available: number;
    swap: number;
    swapFree: number;
    disk: number;
    used: number;
    free: number;
    cpu: number | null;
    ioWait: number | null;
    download: number | null;
    upload: number | null;
}

export interface VpsReport {
    now: number;
    history: { at: number; metrics: VpsMetrics | null }[];
}

class ApiClient {
    private baseURL: string;

    constructor(baseURL: string) {
        this.baseURL = baseURL;
    }

    private async request<T>(
        endpoint: string,
        options: RequestInit = {}
    ): Promise<T> {
        const url = `${this.baseURL}${endpoint}`;

        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

        const response = await fetch(url, {
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                ...options.headers,
            },
            credentials: 'include',
            ...options,
        });

        if (!response.ok) {
            const body = await response.json().catch(() => null);
            throw new Error(body?.error || `HTTP ${response.status}`);
        }

        return response.json();
    }

    async login(credentials: LoginRequest): Promise<LoginResponse> {
        const result = await this.request<LoginResponse & { token?: string }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials),
        });

        if (result.success && result.token && typeof window !== 'undefined') {
            localStorage.setItem('token', result.token);
            localStorage.setItem('user', JSON.stringify(result.user));
            document.cookie = `auth_token=${result.token}; path=/; max-age=86400; SameSite=Lax`;
        }

        return result;
    }

    async logout(): Promise<void> {
        await this.request<void>('/api/auth/logout', {
            method: 'POST',
        });
        if (typeof window !== 'undefined') {
            localStorage.removeItem('token');
        }
    }

    getVps() {
        return this.request<VpsReport>('/api/server/vps', {
            cache: 'no-store', signal: AbortSignal.timeout(8000),
        });
    }

    async getServerStatus(): Promise<ServerStatus> {
        return this.request<ServerStatus>('/api/server/status');
    }
    
    async executeCommand(command: string): Promise<CommandResult> {
        return this.request<CommandResult>('/api/server/command', {
            method: 'POST',
            body: JSON.stringify({ command }),
        });
    }

    async getLogs(lines: number = 100): Promise<string[]> {
        return this.request<{ logs: string[] }>(`/api/server/logs?lines=${lines}`).then(response => response.logs);
    }

    getUpdate() {
        return this.request<UpdateState>('/api/server/update', { signal: AbortSignal.timeout(20000) });
    }

    async updateBedrock(updateUrl: string) {
        return this.request<UpdateState>('/api/server/update', {
            signal: AbortSignal.timeout(20000),
            method: 'POST',
            body: JSON.stringify({ updateUrl }),
        });
    }
}

export const apiClient = new ApiClient(API_BASE_URL);

export function getServerStatusWebSocketUrl(): string {
    return getApiBaseUrl().replace(/^http/, 'ws') + '/api/server/status/ws';
}
