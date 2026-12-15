import test from 'node:test';
import assert from 'node:assert/strict';
import fastify from 'fastify';
import cookie from '@fastify/cookie';
import jwt from 'jsonwebtoken';
import { SSHService, sshService } from '../src/services/sshService';
import { serverRoutes } from '../src/routes/server';
import { probe } from '../src/services/vpsMonitor';

test('logs require login and only admins can send commands', async t => {
    const secret = 'local-test-only';
    process.env.JWT_SECRET = secret;
    const app = fastify();
    t.after(() => app.close());
    t.mock.method(SSHService.prototype, 'executeCommand', async (cmd: string) => ({
        success: true, output: cmd === probe ? JSON.stringify({ boot: 'test', memory: 1, disk: 1, load: [] }) : ''
    }));
    const ssh = t.mock.method(sshService, 'executeCommand', async () => ({
        success: true, output: 'first\nlast\n'
    }));
    await app.register(cookie);
    await app.register(serverRoutes, { prefix: '/api/server' });
    const headers = (role: string) => ({ authorization: 'Bearer ' + jwt.sign({ role }, secret) });
    const url = '/api/server/logs';
    const command = { method: 'POST' as const, url: '/api/server/command', payload: { command: 'list' } };
    assert.equal((await app.inject({ url })).statusCode, 401);
    assert.equal((await app.inject({ ...command, headers: headers('operator') })).statusCode, 403);
    for (const lines of ['0', '501', 'all', '1.5']) {
        assert.equal((await app.inject({ url: url + '?lines=' + lines, headers: headers('operator') })).statusCode, 400);
    }
    assert.equal(ssh.mock.callCount(), 0);
    for (const role of ['admin', 'operator']) {
        const result = await app.inject({ url: url + '?lines=1', headers: headers(role) });
        assert.equal(result.statusCode, 200);
        assert.deepEqual(result.json().logs, ['last']);
    }
    assert.equal((await app.inject({ ...command, headers: headers('admin') })).statusCode, 200);
    assert.equal(ssh.mock.callCount(), 3);
});
