import { readFileSync } from 'node:fs';
import { Client } from 'ssh2';
import { logger } from '../utils/logger';
import { CommandResult } from '../types';


export class SSHService {

    private ssh: Client | null = null;
    private connected: boolean = false;

    private pending?: Promise<void>;

    async connect(): Promise<void> {
        if (this.connected && this.ssh) return;
        if (this.pending) return this.pending;
        const { SSH_KEY, SSH_KEY_PATH, VPS_IP: host, SSH_USER: username } = process.env;
        const privateKey = SSH_KEY || (SSH_KEY_PATH && readFileSync(SSH_KEY_PATH));
        if (!privateKey || !host || !username) throw new Error('Missing SSH_KEY or SSH_KEY_PATH, VPS_IP or SSH_USER');

        const client = new Client();
        this.ssh = client;
        this.pending = new Promise<void>((resolve, reject) => {
            const reset = (error = new Error('SSH disconnected')) => {
                if (this.ssh === client) {
                    this.connected = false;
                    this.ssh = null;
                }
                reject(error);
            };
            client.once('ready', () => {
                if (this.ssh !== client) return reset();
                this.connected = true;
                resolve();
            });
            client.on('error', error => {
                reset(error);
                logger.error('SSH connection error', error);
                client.destroy();
            });
            client.once('end', reset);
            client.once('close', () => reset());
            client.connect({ host, port: 22, username, privateKey,
                readyTimeout: 15000, keepaliveInterval: 5000, keepaliveCountMax: 3 });
        });
        try {
            await this.pending;
        } finally {
            this.pending = undefined;
        }
    }

    async executeCommand(command: string): Promise<CommandResult> {
        await this.connect();
        const client = this.ssh;
        if (!client) throw new Error('SSH disconnected');
        return new Promise((resolve, reject) => {
            const closed = () => reject(new Error('SSH disconnected'));
            client.once('close', closed);
            try {
                client.exec(command, (err, stream) => {
                    if (err) {
                        client.off('close', closed);
                        return reject(err);
                    }
                    let output = '';
                    let stderr = '';
                    stream.setEncoding('utf8');
                    stream.stderr.setEncoding('utf8');
                    stream.on('data', (chunk: string) => { output += chunk; });
                    stream.stderr.on('data', (chunk: string) => { stderr += chunk; });
                    stream.on('error', reject);
                    stream.on('close', (code: number) => {
                        client.off('close', closed);
                        resolve({ success: code === 0, output, error: code === 0 ? undefined : stderr });
                    });
                });
            } catch (error) {
                client.off('close', closed);
                client.destroy();
                reject(error);
            }
        });
    }

    async disconnect(): Promise<void>{
        if(this.ssh){
            this.ssh.end();
            this.ssh = null;
            this.connected = false;
            logger.info('SSH connection closed');
        }
    }

    isConnected(): boolean {
        return this.connected;
    }
    
}

export const sshService = new SSHService();
export const connectSSH = () => sshService.connect();
