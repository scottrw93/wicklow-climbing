import { fileURLToPath } from 'node:url';

export async function cleanupPreview(pr, request) {
  if (!/^[1-9]\d*$/.test(pr)) throw new Error('Invalid PR number');
  const branch = 'guide-pr-' + pr;
  const project = await request('');
  if (project.result.production_branch !== 'main') throw new Error('Unexpected production branch');

  // Collect every page before deleting anything so pagination stays stable.
  const ids = new Set();
  for (let page = 1; ; page++) {
    const { result, result_info: info } = await request('/deployments?env=preview&per_page=25&page=' + page);
    for (const deployment of result) {
      if (deployment.environment !== 'preview' || deployment.deployment_trigger?.metadata?.branch !== branch)
        continue;
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(deployment.id))
        throw new Error('Invalid deployment ID');
      ids.add(deployment.id);
    }
    if (page >= info.total_pages || !result.length) break;
  }
  // The current branch alias also needs to be removed.
  for (const id of ids) await request('/deployments/' + id + '?force=true', 'DELETE');
  return ids.size;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
  if (!token || !account) throw new Error('Missing Cloudflare credentials');
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/pages/projects/wicklow-climbing';
  const count = await cleanupPreview(process.argv[2], async (path, method = 'GET') => {
    const response = await fetch(url + path, {
      method,
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
    });
    const data = await response.json();
    if (!response.ok || !data.success)
      throw new Error('Cloudflare ' + method + ' failed, HTTP ' + response.status);
    return data;
  });
  console.log('Deleted %d preview deployments for PR #%s', count, process.argv[2]);
}
