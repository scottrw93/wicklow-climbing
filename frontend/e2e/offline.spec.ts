import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('the installed guide serves local OSM data after an offline reload', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Service worker response inspection requires Chromium');
  await page.route(/^https:\/\//, (route) => route.abort());
  await page.goto('/#luggala');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  const localMap = page.waitForResponse(
    (response) => response.url().endsWith('.geojson') && response.fromServiceWorker(),
  );
  await page.reload();
  const response = await localMap;
  expect(response.ok()).toBe(true);
  const { features } = await response.json();
  expect(features.some((f: { properties: { kind: string } }) => f.properties.kind === 'path')).toBe(true);
  await expect(page.getByRole('button', { name: 'Offline map' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Terrain', exact: true })).toBeDisabled();
  await expect(page.locator('.map-pin-parking')).toBeVisible();
  await expect(page.locator('.map-note')).toBeVisible();
});
