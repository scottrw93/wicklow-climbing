import { execFileSync } from 'node:child_process';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateGuide } from '../server/validate.js';
import { file } from '../src/editing/patch.js';
import { maxPhotos, maxPhotoBytes, validateUploads } from '../src/editing/uploads.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const publicPrefix = 'frontend/public';

export function checkPaths(paths) {
  if (
    !paths.includes(file) ||
    paths.length > maxPhotos + 1 ||
    paths.some(
      (path) => path !== file && !/^frontend\/public\/photos\/uploads\/[a-f0-9]{64}\.webp$/.test(path),
    )
  )
    throw new Error('Guide previews only accept the guide JSON and uploaded WebPs.');
}

export function changedLinks(base, guide) {
  const links = [];
  // Only validated URL IDs enter the GitHub comment. Contributor text stays inside React.
  function visit(before, after, prefix) {
    for (const entry of after) {
      const old = before.find((item) => item.id === entry.id);
      if (JSON.stringify(old) === JSON.stringify(entry)) continue;
      const path = prefix + '/' + entry.id;
      const children = entry.sectors ?? entry.climbs;
      if (old && children) visit(old.sectors ?? old.climbs, children, path);
      links.push(path.slice(1));
    }
  }
  visit(base.crags, guide.crags, '');
  return links;
}

export async function preparePreview(base, revision, pr) {
  if (!/^[a-f0-9]{40}$/.test(base) || !/^[a-f0-9]{40}$/.test(revision) || !/^\d+$/.test(pr))
    throw new Error('Expected base and preview commit IDs and a pull request number.');
  const git = (args, maxBuffer = 1024 * 1024) => execFileSync('git', args, { cwd: root, maxBuffer });
  const paths = git(['diff', '--no-renames', '--name-only', '-z', base, revision])
    .toString()
    .split('\0')
    .filter(Boolean);
  checkPaths(paths);
  const original = JSON.parse(git(['show', base + ':' + file], 16 * 1024 * 1024).toString());
  const content = git(['show', revision + ':' + file], 16 * 1024 * 1024);
  const guide = JSON.parse(content.toString());
  validateGuide(guide);
  const images = paths
    .filter((path) => path !== file)
    .map((path) => ({
      src: path.slice(publicPrefix.length),
      data: git(['show', revision + ':' + path], maxPhotoBytes).toString('base64'),
    }));
  await validateUploads(original, guide, images);
  const target = resolve(root, 'build/preview-input');
  await rm(target, { recursive: true, force: true });
  await cp(resolve(root, publicPrefix), target, { recursive: true });
  await writeFile(resolve(target, 'wicklow.json'), content);
  for (const image of images) {
    const path = resolve(target, image.src.slice(1));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(image.data, 'base64'));
  }
  const url = 'https://guide-pr-' + pr + '.wicklow-climbing.pages.dev/';
  const links = changedLinks(original, guide)
    .slice(0, 12)
    .map((path) => '- [' + path + '](' + url + '#' + path + ')');
  await writeFile(
    resolve(root, 'build/preview-comment.md'),
    [
      '**[Open the guide preview](' + url + ')**',
      '',
      'Read-only preview of the proposed guide. The published guide is unchanged.',
      '',
      ...links,
    ].join('\n'),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await preparePreview(...process.argv.slice(2));
