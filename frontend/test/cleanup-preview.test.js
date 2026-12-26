import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanupPreview } from '../scripts/cleanup-preview.mjs';

test('cleanup selects only the exact preview branch across all pages before deleting', async () => {
  const deployment = (n, branch, environment = 'preview') => ({
    id: '00000000-0000-0000-0000-00000000000' + n,
    environment,
    deployment_trigger: { metadata: { branch } },
  });
  const pages = [
    [deployment(1, 'guide-pr-8'), deployment(2, 'guide-pr-80'), deployment(3, 'guide-pr-8', 'production')],
    [deployment(4, 'main'), deployment(5, 'guide-pr-8'), { environment: 'preview' }],
  ];
  const deleted = [];
  const count = await cleanupPreview('8', async (path, method) => {
    if (!path) return { result: { production_branch: 'main' } };
    if (method === 'DELETE') return deleted.push(path);
    assert.deepEqual(deleted, []);
    const page = Number(new URL(path, 'https://example.com').searchParams.get('page'));
    return { result: pages[page - 1], result_info: { total_pages: 2 } };
  });
  assert.equal(count, 2);
  assert.deepEqual(
    deleted,
    [pages[0][0], pages[1][1]].map((d) => '/deployments/' + d.id + '?force=true'),
  );
});

test('cleanup fails closed for invalid targets and tolerates a missing preview', async () => {
  await assert.rejects(cleanupPreview('8/../main', assert.fail), /Invalid PR/);
  await assert.rejects(
    cleanupPreview('8', async () => ({ result: { production_branch: 'guide-pr-8' } })),
    /production/,
  );
  assert.equal(
    await cleanupPreview('8', async (path) =>
      path ? { result: [], result_info: { total_pages: 0 } } : { result: { production_branch: 'main' } },
    ),
    0,
  );
});
