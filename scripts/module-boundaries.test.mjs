import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import { violation } from './module-boundaries.mjs';

test('frontend layers permit downward imports and reject reverse or cross-feature imports', () => {
  const feature = 'apps/web/src/features/auth/page.tsx';
  assert.equal(violation(feature, '../../shared/ui/button.js'), null);
  assert.equal(violation(feature, './model.js'), null);
  assert.ok(violation(feature, '../../app/App.js'));
  assert.ok(violation(feature, '../documents/index.js'));
  assert.ok(violation('apps/web/src/shared/ui/button.ts', '../../features/auth/index.js'));
  assert.ok(violation('apps/web/src/app/App.tsx', '../features/auth/internal.js'));
  assert.equal(violation('apps/web/src/app/App.tsx', '../features/auth/index.js'), null);
});
test('central API boundaries keep transport independent and expose domain entry points', () => {
  const feature = 'apps/web/src/features/auth/page.tsx';
  assert.equal(violation(feature, '../../api/auth/index.js'), null);
  assert.ok(violation(feature, '../../api/auth/signIn.api.js'));
  assert.ok(violation(feature, './api/signIn.api.js'));
  assert.ok(violation('apps/web/src/shared/ui/button.ts', '../../api/auth/index.js'));
  assert.ok(violation('apps/web/src/api/auth/signIn.api.ts', '../../features/auth/index.js'));
  assert.ok(violation('apps/web/src/api/auth/signIn.api.ts', '../../app/App.js'));
  assert.equal(violation('apps/web/src/api/auth/signIn.api.ts', '../apiClient.js'), null);
});
test('workspace and domain boundaries', () => {
  assert.ok(violation('packages/contracts/src/index.ts', '../../../apps/server/src/app/config.js'));
  assert.ok(violation('apps/web/src/main.tsx', '../../server/src/app/config.js'));
  assert.ok(violation('apps/web/src/main.tsx', '@mudra/contracts/src/index.js'));
  assert.equal(violation('apps/web/src/main.tsx', '@mudra/contracts'), null);
  const source = 'apps/server/src/modules/documents/service.ts';
  assert.ok(violation(source, '../identity/repository.js'));
  assert.equal(violation(source, '../identity/index.js'), null);
});
test('actual ESLint integration rejects static and dynamic invalid imports', async () => {
  const eslint = new ESLint();
  const [result] = await eslint.lintText(
    "import '../../app/App.js';\nvoid import('../documents/index.js');",
    { filePath: 'apps/web/src/features/auth/synthetic.ts' },
  );
  assert.equal(result.messages.filter((message) => message.ruleId === 'mudra/module-boundaries').length, 2);
});
