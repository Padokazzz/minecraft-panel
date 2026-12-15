import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'ssh2';
import { sshService } from '../src/services/sshService';

test('concurrent callers share a connection and reconnect after a drop', async t => {
    process.env.SSH_KEY = process.env.VPS_IP = process.env.SSH_USER = 'test';
    const clients: Client[] = [];
    t.mock.method(Client.prototype, 'connect', function(this: Client) {
        clients.push(this);
        queueMicrotask(() => this.emit('ready'));
        return this;
    });
    await Promise.all([sshService.connect(), sshService.connect()]);
    assert.equal(clients.length, 1);
    clients[0].emit('end');
    assert.equal(sshService.isConnected(), false);
    await sshService.connect();
    assert.equal(clients.length, 2);
    clients[0].emit('close');
    assert.equal(sshService.isConnected(), true);
    clients[1].emit('close');
    assert.equal(sshService.isConnected(), false);
});
