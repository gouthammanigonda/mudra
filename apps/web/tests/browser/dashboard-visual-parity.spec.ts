import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

async function openReference(page: Page, screen = '006', title = 'Dashboard') {
  // Render the canonical source, excluding only the reference review toolbar.
  // Use the same pinned font assets as the React build to eliminate remote-font variance.
  const fonts = await Promise.all(
    [
      ...[400, 500, 600, 700].map((weight) => ({
        family: 'Inter',
        weight,
        file: 'inter/files/inter-latin-' + weight + '-normal.woff2',
      })),
      {
        family: 'Archivo Black',
        weight: 400,
        file: 'archivo-black/files/archivo-black-latin-400-normal.woff2',
      },
    ].map(async ({ family, weight, file }) => {
      const bytes = await readFile(resolve(process.cwd(), 'node_modules/@fontsource', file));
      return (
        '@font-face{font-family:"' +
        family +
        '";font-weight:' +
        weight +
        ';font-style:normal;src:url(data:font/woff2;base64,' +
        bytes.toString('base64') +
        ') format("woff2")}'
      );
    }),
  );
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ contentType: 'text/css', body: fonts.join('\n') }),
  );
  await page.route('**/canonical-ui-006.html', async (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: await readFile(resolve(process.cwd(), '../../design-reference/index.html'), 'utf8'),
    }),
  );
  await page.goto('/canonical-ui-006.html#' + screen);
  const titleSelector =
    screen === '021' || screen === '025' ? '#app .focused-head .head-title' : '#app .page-title';
  await expect(page.locator(titleSelector)).toHaveText(title);
  await page.addStyleTag({ content: '#review{display:none!important}' });
  await page.evaluate(() => document.fonts.ready);
}
// Record absolute layout anchors for the real React shell and the canonical review.
async function workspacePlacement(reference: Page, page: Page) {
  const selectors = [
    ['header', '.app-head', '.mudra-workspace-header'],
    ['brand', '.app-head .brand', '.mudra-workspace-header .mudra-wordmark'],
    ['account name', '.app-head .right .quiet', '.mudra-account-name'],
    ['sidebar', '.app-nav', '.mudra-workspace-sidebar'],
    ['navigation', '.app-nav nav', '.mudra-workspace-sidebar nav'],
    ['main', '.page', '.mudra-workspace-main'],
    ['page heading', '.page-head', '.mudra-workspace-main header'],
    ['page title', '.page-title', '.mudra-workspace-main h1'],
    ['summary', '.summary-grid', '.mudra-dashboard-metrics'],
    ['action tile', '.summary-tile.action', '.mudra-dashboard-metric--action'],
    [
      'summary small tiles',
      '.summary-tile:not(.action)',
      '.mudra-dashboard-small-metrics .mudra-dashboard-metric',
    ],
    [
      'first panel',
      '.page .panel',
      '.mudra-workspace-main :is(.mudra-dashboard-recent,.mudra-documents-panel,.mudra-detail-panel)',
    ],
  ] as const;
  async function box(target: Page, selector: string) {
    const locator = target.locator(selector).first();
    return (await locator.count()) === 0 ? null : locator.boundingBox();
  }
  return Promise.all(
    selectors.map(async ([label, refSelector, implSelector]) => ({
      label,
      reference: await box(reference, refSelector),
      implementation: await box(page, implSelector),
    })),
  );
}

const comparisons = [
  ['header padding', '.app-head', '.mudra-workspace-header', 'paddingLeft'],
  ['page gutter', '.page', '.mudra-workspace-main', 'paddingLeft'],
  [
    'heading action alignment',
    '.page-head',
    '.mudra-dashboard-content > .mudra-dashboard-heading',
    'alignItems',
  ],
  ['title bottom margin', '.page-title', '.mudra-dashboard-content h1', 'marginBottom'],
  ['summary gap', '.summary-grid', '.mudra-dashboard-metrics', 'columnGap'],
  [
    'summary padding',
    '.summary-tile:not(.action)',
    '.mudra-dashboard-small-metrics .mudra-dashboard-metric',
    'paddingTop',
  ],
  [
    'summary fill',
    '.summary-tile:not(.action)',
    '.mudra-dashboard-small-metrics .mudra-dashboard-metric',
    'backgroundColor',
  ],
  [
    'action radius',
    '.summary-tile.action',
    '.mudra-dashboard-metric--action',
    'borderTopLeftRadius',
  ],
  ['action min height', '.summary-tile.action', '.mudra-dashboard-metric--action', 'minHeight'],
  [
    'action count font',
    '.summary-tile.action .metric',
    '.mudra-dashboard-metric--action .mudra-type--metric',
    'fontSize',
  ],
  ['art position', '.action-art', '.mudra-dashboard-art', 'position'],
  ['art max width', '.action-art', '.mudra-dashboard-art', 'maxWidth'],
  ['recent panel padding', '.page > .panel', '.mudra-dashboard-recent', 'paddingTop'],
  ['file icon width', '.doc-row .file-icon', '.mudra-dashboard-file-icon', 'width'],
  ['file icon height', '.doc-row .file-icon', '.mudra-dashboard-file-icon', 'height'],
] as const;
async function style(page: Page, selector: string, key: string) {
  return page
    .locator(selector + ':visible')
    .first()
    .evaluate(
      (element, key) => (getComputedStyle(element) as unknown as Record<string, string>)[key] ?? '',
      key,
    );
}
async function gap(page: Page, first: string, second: string) {
  const a = await page.locator(first).boundingBox(),
    b = await page.locator(second).boundingBox();
  if (!a || !b) throw new Error('Missing layout anchor');
  return Math.round((b.y - a.y - a.height) * 100) / 100;
}

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
]) {
  test('UI-006 canonical comparison at ' + viewport.width + 'px', async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    const reference = await page.context().newPage();
    await reference.setViewportSize(viewport);
    try {
      await openReference(reference);
      await page.goto('/iframe.html?id=screens-ui-006-dashboard--populated');
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const expected = await reference.screenshot({
        animations: 'disabled',
        fullPage: true,
        path: testInfo.outputPath('reference.png'),
      });
      const actual = await page.screenshot({
        animations: 'disabled',
        fullPage: true,
        path: testInfo.outputPath('implementation.png'),
      });
      const measurements: {
        label: string;
        property: string;
        reference: string;
        implementation: string;
      }[] = await Promise.all(
        comparisons.map(async ([label, refSelector, implSelector, property]) => ({
          label,
          property,
          reference: await style(reference, refSelector, property),
          implementation: await style(page, implSelector, property),
        })),
      );
      measurements.push({
        label: 'heading-to-summary gap',
        property: 'geometry',
        reference: String(await gap(reference, '.page-head', '.summary-grid')),
        implementation: String(
          await gap(
            page,
            '.mudra-dashboard-content > .mudra-dashboard-heading',
            '.mudra-dashboard-metrics',
          ),
        ),
      });
      const diff = await page.evaluate(
        async ({ a, b }) => {
          const load = (data: string) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const image = new Image();
              image.onload = () => resolve(image);
              image.onerror = () => reject(new Error('Image decode failed'));
              image.src = 'data:image/png;base64,' + data;
            });
          const [first, second] = await Promise.all([load(a), load(b)]);
          const width = Math.max(first.width, second.width),
            height = Math.max(first.height, second.height);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d')!;
          ctx.drawImage(first, 0, 0);
          const x = ctx.getImageData(0, 0, width, height);
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(second, 0, 0);
          const y = ctx.getImageData(0, 0, width, height);
          const out = ctx.createImageData(width, height);
          let changed = 0,
            visibleChanged = 0;
          for (let i = 0; i < out.data.length; i += 4) {
            const delta = Math.max(
              Math.abs(x.data[i]! - y.data[i]!),
              Math.abs(x.data[i + 1]! - y.data[i + 1]!),
              Math.abs(x.data[i + 2]! - y.data[i + 2]!),
              Math.abs(x.data[i + 3]! - y.data[i + 3]!),
            );
            if (delta > 0) changed++;
            if (delta > 10) visibleChanged++;
            out.data[i] = delta > 10 ? 230 : y.data[i]!;
            out.data[i + 1] = delta > 10 ? 35 : y.data[i + 1]!;
            out.data[i + 2] = delta > 10 ? 100 : y.data[i + 2]!;
            out.data[i + 3] = 255;
          }
          ctx.putImageData(out, 0, 0);
          return {
            width,
            height,
            referenceSize: [first.width, first.height],
            implementationSize: [second.width, second.height],
            changed,
            visibleChanged,
            pixels: width * height,
            png: canvas.toDataURL('image/png').split(',')[1]!,
          };
        },
        { a: expected.toString('base64'), b: actual.toString('base64') },
      );
      await writeFile(testInfo.outputPath('difference.png'), Buffer.from(diff.png, 'base64'));
      const positions = await workspacePlacement(reference, page);
      const report = {
        viewport,
        measurements,
        positions,
        pixelComparison: {
          width: diff.width,
          height: diff.height,
          referenceSize: diff.referenceSize,
          implementationSize: diff.implementationSize,
          changed: diff.changed,
          visibleChanged: diff.visibleChanged,
          pixels: diff.pixels,
        },
        limitations:
          'Reference review toolbar hidden; fonts pinned. No pixel-difference acceptance threshold; all differences remain visible.',
      };
      await writeFile(
        testInfo.outputPath('measurements.json'),
        JSON.stringify(report, null, 2) + '\n',
      );
      console.log('UI-006 VISUAL COMPARISON ' + JSON.stringify(report));
      for (const item of measurements)
        expect.soft(item.implementation, item.label).toBe(item.reference);
    } finally {
      await reference.close();
    }
  });
}

for (const item of [
  {
    id: '007',
    title: 'Documents',
    story: 'screens-ui-007-documents--populated',
    panel: '.mudra-documents-panel',
  },
  {
    id: '008',
    title: 'Service agreement',
    story: 'screens-ui-008-document-details--active',
    panel: '.mudra-detail-panel',
  },
]) {
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    test('UI-' + item.id + ' canonical layout review at ' + width, async ({ page }, testInfo) => {
      const viewport = { width, height: 900 };
      await page.setViewportSize(viewport);
      const reference = await page.context().newPage();
      await reference.setViewportSize(viewport);
      try {
        await openReference(reference, item.id, item.title);
        await page.goto('/iframe.html?id=' + item.story);
        await expect(page.getByRole('heading', { name: item.title, exact: true })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await reference.screenshot({
          fullPage: true,
          animations: 'disabled',
          path: testInfo.outputPath('reference.png'),
        });
        await page.screenshot({
          fullPage: true,
          animations: 'disabled',
          path: testInfo.outputPath('implementation.png'),
        });
        const selected = [
          ...comparisons.slice(0, 4),
          ['panel padding', '.page .panel', item.panel, 'paddingTop'],
          ['panel radius', '.page .panel', item.panel, 'borderTopLeftRadius'],
          ['panel shadow', '.page .panel', item.panel, 'boxShadow'],
        ] as const;
        const measurements = await Promise.all(
          selected.map(async ([label, refSelector, implSelector, property]) => ({
            label,
            property,
            reference: await style(reference, refSelector, property),
            implementation: await style(page, implSelector, property),
          })),
        );
        await writeFile(
          testInfo.outputPath('measurements.json'),
          JSON.stringify(
            {
              viewport,
              screen: item.id,
              measurements,
              positions: await workspacePlacement(reference, page),
              limitations:
                'Synthetic fixture content differs. Approved restricted recipient metadata and mobile filter usability take precedence. UI-008 retains the single-column tablet layout until real PDF preview reflow is verified. Full screenshot pairs retained.',
            },
            null,
            2,
          ) + '\n',
        );
        for (const measurement of measurements)
          expect.soft(measurement.implementation, measurement.label).toBe(measurement.reference);
      } finally {
        await reference.close();
      }
    });
  }
}

for (const item of [
  {
    id: '021',
    title: 'Service agreement',
    story: 'screens-ui-021-read-only-viewer--agreement',
    ready: '.mudra-viewer-layout',
    refPanel: '.sign-layout > .panel',
    actualPanel: '.mudra-viewer-layout > .mudra-card',
  },
  {
    id: '022',
    title: 'Settings',
    story: 'screens-ui-022-appearance-settings--populated',
    ready: '.mudra-appearance',
    refPanel: '.theme-tiles',
    actualPanel: '.mudra-theme-grid',
  },
  {
    id: '023',
    title: 'Theme Studio',
    story: 'screens-ui-023-theme-studio--connected',
    ready: '.mudra-studio',
    refPanel: '.studio-panel',
    actualPanel: '.mudra-studio',
  },
  {
    id: '024',
    title: 'Developer showcase',
    story: 'screens-ui-024-developer-showcase--catalog',
    ready: '.mudra-showcase',
    refPanel: '.page .hero',
    actualPanel: '.mudra-showcase-hero',
  },
  {
    id: '025',
    title: 'Document access',
    story: 'screens-ui-016-recipient-access--wrong-account',
    ready: '.mudra-recipient-card--access',
    refPanel: '.success-wrap',
    actualPanel: '.mudra-recipient-card--access',
  },
  {
    id: '026',
    title: 'Shared states',
    story: 'screens-ui-026-shared-states--examples',
    ready: '.mudra-shared-states',
    refPanel: '.state-examples > .panel',
    actualPanel: '.mudra-shared-states > .mudra-card',
  },
]) {
  for (const width of [390, 1440]) {
    test(
      'UI-' + item.id + ' canonical screenshot evidence at ' + width,
      async ({ page }, testInfo) => {
        const viewport = { width, height: 900 };
        await page.setViewportSize(viewport);
        const reference = await page.context().newPage();
        await reference.setViewportSize(viewport);
        try {
          await openReference(reference, item.id, item.title);
          await page.goto('/iframe.html?id=' + item.story);
          if (item.id === '023') {
            await page.getByRole('button', { name: 'Create theme', exact: true }).click();
            const dialog = page.getByRole('dialog', { name: 'Create theme' });
            await dialog.getByRole('textbox', { name: 'Theme name' }).fill('Visual review');
            await dialog.getByRole('combobox', { name: 'Base preset' }).selectOption('Light');
            await dialog.getByRole('button', { name: 'Open Theme Studio' }).click();
          }
          await expect(page.locator(item.ready).first()).toBeVisible();
          if (item.id === '021') {
            await expect(page.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
            await expect(page.getByText('Successful local display events: 1')).toBeVisible();
          }
          await page.evaluate(() => document.fonts.ready);
          await reference.screenshot({
            fullPage: true,
            animations: 'disabled',
            path: testInfo.outputPath('reference.png'),
          });
          await page.screenshot({
            fullPage: true,
            animations: 'disabled',
            path: testInfo.outputPath('implementation.png'),
          });
          const report = {
            viewport,
            reference: await reference.locator(item.refPanel).first().boundingBox(),
            implementation: await page.locator(item.actualPanel).first().boundingBox(),
            limitations:
              'Evidence only: synthetic content, approved behavior and component catalog extensions may differ. No visual acceptance inferred.',
          };
          await writeFile(
            testInfo.outputPath('measurements.json'),
            JSON.stringify(report, null, 2) + '\n',
          );
        } finally {
          await reference.close();
        }
      },
    );
  }
}
