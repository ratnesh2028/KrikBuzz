import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdmin } from '../src/lib/roles.js';

function run(role, hasUser = true) {
  let nextCalled = false;
  let status = null;
  let body = null;
  const req = hasUser ? { user: { role } } : {};
  const res = {
    status(code) { status = code; return this; },
    json(payload) { body = payload; return this; },
  };
  requireAdmin(req, res, () => { nextCalled = true; });
  return { nextCalled, status, body };
}

test('role check: anonymous 401, fan 403, admin allowed', () => {
  assert.equal(run(null, false).status, 401);
  const fan = run('fan');
  assert.equal(fan.status, 403);
  assert.equal(fan.nextCalled, false);
  assert.match(fan.body.error, /Admin/);
  const admin = run('admin');
  assert.equal(admin.status, null);
  assert.equal(admin.nextCalled, true);
});
