import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Guide } from '../src/guide/types.ts';

const guide: Guide = JSON.parse(readFileSync('public/wicklow.json', 'utf8'));
const scalp = guide.crags.find((c) => c.id === 'the-scalp')!;
const sector = scalp.sectors.find((s) => s.id === 'rotherys-rocks')!;
const path = '/#' + scalp.id + '/' + sector.id;
const [first, second] = sector.climbs;

test.beforeEach(async ({ page }) => {
  // Exercise the real map without relying on third-party tiles.
  await page.route(/^https:\/\//, (route) => route.abort());
});

test('retry loading and search for a climb', async ({ page }) => {
  await page.route('**/wicklow.json', (route) => route.fulfill({ status: 503, body: 'Unavailable' }), {
    times: 1,
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('searchbox').fill(first.name);
  await page.locator('a.card[href="' + path.slice(1) + '/' + first.id + '"]').click();
  await expect(page.locator('h1')).toContainText(first.name);
  await expect(page.locator('#entry-topo img').last()).toBeVisible();
});

test('switch topo views, open a climb and navigate to the next climb', async ({ page }, info) => {
  await page.goto(path);
  const tabs = page.locator('.face-picker button');
  await expect(tabs.first()).toContainText(sector.rocks![0].name);
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-pressed', 'true');
  // The new topo can change the height of the page above the route list.
  await page
    .locator('#entry-topo img')
    .last()
    .evaluate((img: HTMLImageElement) => img.decode());
  const route = page.locator('a.sector-climb[href="' + path.slice(1) + '/' + first.id + '"]');
  if (info.project.name === 'mobile') await route.tap();
  else await route.click();
  await expect(page.locator('h1')).toContainText(first.name);
  if (info.project.name === 'desktop') {
    await page.keyboard.press('ArrowRight');
  } else {
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
    await page.locator('.climb-detail').evaluate((el) => {
      for (const [type, x] of [
        ['touchstart', 280],
        ['touchend', 90],
      ] as const) {
        const event = new Event(type, { bubbles: true, cancelable: true });
        const point = { clientX: x, clientY: 240 };
        el.dispatchEvent(Object.assign(event, { touches: [point], changedTouches: [point] }));
      }
    });
  }
  await expect(page.locator('h1')).toContainText(second.name);
  await expect(page.locator('#entry-topo img').last()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test('only desktop allows editing and saves boulder pins', async ({ page }, info) => {
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(path);
  if (info.project.name === 'mobile') {
    await expect(page.locator('.sector-climb').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
    return;
  }
  await click('Edit');
  await click('Start editing');
  await page.reload();
  await click('+ Add boulder');
  await page.getByLabel('Boulder name').fill('Test boulder');
  await click('Save & place on map');
  await expect(page.locator('.map-editor-panel strong')).toHaveText('Test boulder');
  await page.locator('.maplibregl-canvas').click({ position: { x: 550, y: 390 } });
  const inputs = page.locator('.coordinate-fields input');
  await expect(inputs.first()).not.toHaveValue('');
  const coords = await inputs.evaluateAll((nodes) => nodes.map((el) => (el as HTMLInputElement).value));
  await click('Save location');
  await expect(page.getByText('Location saved.')).toBeVisible();
  await page.reload();
  await click('Place Test boulder on map');
  await expect(inputs.first()).toHaveValue(coords[0]);
  await expect(inputs.last()).toHaveValue(coords[1]);
});

test('North Gully gallery stays on the sector when navigating to a topo-only climb', async ({
  page,
}, info) => {
  const sectorPath = '/#luggala/north-gully';
  const climbPath = sectorPath + '/the-selfish-giant';
  const gallery = page.locator('section.gallery');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(sectorPath);
  await expect(gallery).toHaveCount(1);
  if (info.project.name === 'desktop') {
    await click('Edit');
    await click('Start editing');
    await expect(page.getByRole('button', { name: 'Add photos', exact: true })).toBeVisible();
    await expect(gallery).toHaveCount(1);
  }
  await page.locator('a.sector-climb[href="' + climbPath.slice(1) + '"]').click();
  await expect(page).toHaveURL(new RegExp('the-selfish-giant$'));
  await expect(page.locator('.climb-detail')).toBeVisible();
  await expect(page.locator('#entry-topo img').last()).toBeVisible();
  await expect(gallery).toHaveCount(0, { timeout: 1000 });
  await page.goBack();
  await expect(page.locator('.sector-climb').first()).toBeVisible();
  await expect(gallery).toHaveCount(1);
  if (info.project.name === 'desktop') {
    await click('Editing');
    await click('View published guide');
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
    await expect(gallery).toHaveCount(1);
  }
  await page.goto(climbPath);
  await expect(page.locator('h1')).toContainText('The Selfish Giant');
  await expect(gallery).toHaveCount(0);
});

test('guide checks only appear during desktop editing and open the correct map pin', async ({
  page,
}, info) => {
  const data = structuredClone(guide);
  const target = data.crags.find((c) => c.id === scalp.id)!.sectors.find((s) => s.id === sector.id)!;
  const rock = target.rocks![0];
  delete rock.latitude;
  delete rock.longitude;
  await page.route('**/wicklow.json', (route) => route.fulfill({ json: data }));
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(page.locator('.crag-cards')).toBeVisible();
  await expect(button('Guide checks')).toHaveCount(0);
  if (info.project.name === 'mobile') return;
  await button('Edit').click();
  await button('Start editing').click();
  await button('Guide checks').click();
  const panel = page.getByRole('dialog', { name: 'Guide checks' });
  await panel.getByText('Missing coordinates').click();
  await panel.getByLabel('Filter by crag').selectOption(scalp.id);
  await panel.getByLabel('Search findings').fill(rock.name);
  await panel.locator('.quality-results button').filter({ hasText: rock.name }).first().click();
  await expect(page.locator('.map-editor-panel strong')).toHaveText(rock.name);
  await button('Editing').click();
  await button('View published guide').click();
  await expect(button('Guide checks')).toHaveCount(0);
});

test('draw the first line on an existing shared topo photo', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Editing is desktop only');
  const data = structuredClone(guide);
  const routes = data.crags
    .find((c) => c.id === 'luggala')!
    .sectors.find((s) => s.id === 'north-gully')!.climbs;
  for (const route of routes) {
    for (const photo of route.photos ?? []) {
      delete photo.topo;
      photo.isTopo = true;
    }
  }
  await page.route('**/wicklow.json', (route) => route.fulfill({ json: data }));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const url = '/#luggala/north-gully/';
  await page.goto(url + routes[0].id);
  await expect(page.locator('#entry-topo img').last()).toBeVisible();
  await expect(button('Draw line')).toHaveCount(0);
  await button('Edit').click();
  await button('Start editing').click();
  await button('Draw line').click();
  const area = page.locator('#entry-topo .topo-hit-area');
  await area.click({ position: { x: 90, y: 180 } });
  await expect(button('Save topo')).toBeDisabled();
  await area.click({ position: { x: 110, y: 50 } });
  await button('Save topo').click();
  await expect(button('Edit line')).toBeVisible();
  await page.reload();
  await button('Edit line').click();
  await expect(page.locator('#entry-topo .topo-handle')).toHaveCount(2);
  await button('Cancel').click();
  await page.goto(url + routes[1].id);
  await expect(button('Draw line')).toBeVisible();
  await button('Review').click();
  await button('View published guide').click();
  await page.reload();
  await expect(button('Draft')).toBeVisible();
  await expect(button('Draw line')).toHaveCount(0);
  await button('Draft').click();
  await button('Resume editing').click();
  await expect(button('Draw line')).toBeVisible();
});

test('desktop book settings persist in the guide draft', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop editor only');
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Book settings')).toHaveCount(0);
  await button('Edit').click();
  await button('Start editing').click();
  await button('Book settings').click();
  await page.getByLabel('Book title').fill('Guide proof');
  await page.getByLabel('Website for QR codes').fill('https://example.org/#bad');
  await button('Save book settings').click();
  await expect(page.getByRole('alert')).toContainText('HTTPS');
  await page.getByLabel('Website for QR codes').fill('https://example.org/');
  await page.getByRole('combobox', { name: 'Front cover' }).selectOption({ index: 1 });
  await button('Save book settings').click();
  await page.reload();
  await button('Book settings').click();
  await expect(page.getByLabel('Book title')).toHaveValue('Guide proof');
  await expect(page.getByLabel('Website for QR codes')).toHaveValue('https://example.org/');
  await expect(page.getByAltText('Front preview')).toBeVisible();
});
