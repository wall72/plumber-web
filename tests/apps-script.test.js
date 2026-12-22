const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', score: 190, pipes: 23 };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', score: 190, pipes: 23 });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard', score: 0, pipes: 0 }));
    assert.ok(sandbox.validateSubmission_({ ...valid, score: 100000, pipes: 200 }));
});

test('validateSubmission_ rejects bad modes, scores and pipes', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined },
        { score: -1 }, { score: 100001 }, { score: 12.5 }, { score: '190' }, { score: undefined },
        { pipes: -1 }, { pipes: 201 }, { pipes: 1.5 }, { pipes: '23' }, { pipes: undefined }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by score desc, pipes desc, newest first, per mode, keeps 20', () => {
    const row = (timestamp, name, mode, score, pipes) => [timestamp, name, mode, score, pipes];
    const rows = [row(1, 'a', 'normal', 100, 10), row(2, 'b', 'normal', 120, 9),
        row(3, 'c', 'normal', 120, 12), row(4, 'd', 'normal', 120, 12),
        row(5, 'h', 'hard', 50, 5), row(6, 'x', 'easy', 999, 9),
        row(7, 'y', 'normal', -1, 9), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['d', 'c', 'b', 'a', 'h']);
    assert.equal(result[0].score, 120);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', i, i));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'highest score first');
});
