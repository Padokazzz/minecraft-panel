import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { updateCommand } from '../src/services/updateJob';

test('detached update, concurrent start, failure, interruption and recovery', async t => {
    const home = mkdtempSync(join(tmpdir(), 'panel-'));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const query = (args?: string[]) => JSON.parse(execSync(updateCommand(args), {
        env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 4000
    }));
    async function finish() {
        for (let i = 0; i < 40; i++) {
            const state = query();
            if (state.status !== 'running') return state;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        assert.fail('timeout');
    }
    assert.equal(query().status, 'idle');
    const job = query(['sh', '-c', "echo 'backup'; sleep 1; echo failure >&2; exit 7"]);
    assert.equal(job.status, 'running');
    assert.equal(query().status, 'running');
    assert.equal(query(['true']).status, 'busy');
    const failed = await finish();
    assert.equal(failed.id, job.id);
    assert.equal(failed.status, 'error');
    assert.equal(failed.exitCode, 7);
    assert.match(failed.output, /backup\nfailure/);
    unlinkSync(join(home, '.bedrock-panel', job.id, 'result'));
    assert.equal(query().status, 'interrupted');
    query(['echo', "it's https://example.org/file.zip?token=secret"]);
    const done = await finish();
    assert.equal(done.status, 'success');
    assert.match(done.output, /it's \[URL\]/);
    assert.doesNotMatch(done.output, /secret/);
});
