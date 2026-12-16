import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

async function openReference(page: Page, screen = '001', title = 'Welcome back.') {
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
  await page.route('**/canonical-ui-001.html', async (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: await readFile(resolve(process.cwd(), '../../design-reference/index.html'), 'utf8'),
    }),
  );
  await page.goto('/canonical-ui-001.html#' + screen);
  await expect(page.locator('#app .auth-form h2')).toHaveText(title);
  // The approved review HTML reserves 50px for its own toolbar even when it is hidden.
  // Compare application viewports, not the review container. Keep the canonical file unchanged.
  await page.addStyleTag({
    content:
      '#review,.preview-notice{display:none!important}' +
      '.auth-shell{min-height:100svh!important}' +
      '@media(max-width:1023px){.auth-main{min-height:100svh!important}}',
  });
  await page.evaluate(() => document.fonts.ready);
}

// Whole-screen placement, not just declarations such as min-height or padding.
// Capture every visible region with its absolute bounding rectangle, including the brand panel.
const placementSelectors = [
  ['shell', '.auth-shell', '.mudra-auth-shell'],
  ['brand panel', '.auth-art', '.mudra-auth-art'],
  ['brand wordmark', '.auth-art .brand', '.mudra-auth-art .mudra-auth-brand'],
  ['art copy', '.art-head', '.mudra-auth-art-head'],
  ['art eyebrow', '.art-head .eyebrow', '.mudra-auth-art-head .mudra-type--eyebrow'],
  ['art headline', '.art-head h1', '.mudra-auth-art-title'],
  ['art description', '.art-head p:last-child', '.mudra-auth-art-head p:last-child'],
  ['art illustration', '.auth-art .art svg', '.mudra-auth-illustration'],
  ['art footer', '.art-footer', '.mudra-auth-art-footer'],
  ['main', '.auth-main', '.mudra-auth-main'],
  ['top navigation', '.auth-top', '.mudra-auth-top'],
  ['mobile brand', '.auth-top .brand', '.mudra-auth-top .mudra-auth-brand'],
  ['top account', '.auth-top .account', '.mudra-auth-top > span:last-child'],
  ['form', '.auth-form', '.mudra-auth-form'],
  ['eyebrow', '.auth-form > .eyebrow', '.mudra-auth-form > .mudra-type--eyebrow'],
  ['heading', '.auth-form h2', '.mudra-auth-form h1'],
  ['description', '.auth-form > p:visible', '.mudra-auth-subtitle'],
  ['google', '.google', '.mudra-auth-form > .mudra-button'],
  ['divider', '.or', '.mudra-auth-divider'],
  [
    'email field',
    '.auth-form .field:has(input[type=email])',
    '.mudra-auth-form .mudra-field:has(input[type=email])',
  ],
  ['email input', '.auth-form input[type=email]', '.mudra-auth-form input[type=email]'],
  [
    'password field',
    '.auth-form .field:has(input[type=password])',
    '.mudra-auth-form .mudra-field:has(input[type=password])',
  ],
  ['password input', '.auth-form input[type=password]', '.mudra-auth-form input[type=password]'],
  ['forgot link', '.password-label a', '.mudra-field-label-row a'],
  ['submit', '.auth-form .submit', '.mudra-auth-form form > .mudra-button'],
  ['footer', '.auth-bottom', '.mudra-auth-bottom'],
] as const;

async function optionalBox(page: Page, selector: string) {
  const locator = page.locator(selector).first();
  // Some screen-specific controls do not exist in other auth screens.
  return (await locator.count()) === 0 ? null : locator.boundingBox();
}

async function placement(reference: Page, page: Page) {
  return Promise.all(
    placementSelectors.map(async ([label, refSelector, implSelector]) => ({
      label,
      reference: await optionalBox(reference, refSelector),
      implementation: await optionalBox(page, implSelector),
    })),
  );
}

const comparisons = [
  ['form width', '.auth-form', '.mudra-auth-form', 'width'],
  ['form padding', '.auth-form', '.mudra-auth-form', 'paddingTop'],
  ['main left padding', '.auth-main', '.mudra-auth-main', 'paddingLeft'],
  ['main top padding', '.auth-main', '.mudra-auth-main', 'paddingTop'],
  ['heading size', '.auth-form h2', '.mudra-auth-form h1', 'fontSize'],
  ['heading margin', '.auth-form h2', '.mudra-auth-form h1', 'marginBottom'],
  ['subtitle gap', '.auth-form > p', '.mudra-auth-subtitle', 'marginBottom'],
  ['google minimum height', '.google', '.mudra-auth-form > .mudra-button', 'minHeight'],
  ['divider gap', '.or', '.mudra-auth-divider', 'marginTop'],
  [
    'input minimum height',
    '.auth-form input[type=email]',
    '.mudra-auth-form input[type=email]',
    'minHeight',
  ],
  [
    'input padding',
    '.auth-form input[type=email]',
    '.mudra-auth-form input[type=email]',
    'paddingLeft',
  ],
  ['field gap', '.auth-form .field', '.mudra-auth-form .mudra-field', 'marginBottom'],
  ['eye position', '.eye', '.mudra-field-control-row--reveal > .mudra-button', 'position'],
  ['eye width', '.eye', '.mudra-field-control-row--reveal > .mudra-button', 'width'],
  [
    'eye icon width',
    '.eye svg',
    '.mudra-field-control-row--reveal > .mudra-button .mudra-icon',
    'width',
  ],
  [
    'eye icon height',
    '.eye svg',
    '.mudra-field-control-row--reveal > .mudra-button .mudra-icon',
    'height',
  ],
  [
    'password clearance',
    '.password-wrap input',
    '.mudra-field-control-row--reveal input',
    'paddingRight',
  ],
  ['submit margin', '.auth-form .submit', '.mudra-auth-form form > .mudra-button', 'marginTop'],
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
for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 1280, height: 900 },
  { width: 1024, height: 900 },
  { width: 768, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 844 },
]) {
  test('UI-001 canonical comparison at ' + viewport.width + 'px', async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    const reference = await page.context().newPage();
    await reference.setViewportSize(viewport);
    try {
      await openReference(reference);
      await page.goto('/iframe.html?id=identity-sign-in--default');
      await expect(page.getByRole('heading', { name: 'Welcome back.', exact: true })).toBeVisible();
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
      const positions = await placement(reference, page);
      for (const item of positions) {
        if (
          [
            'shell',
            'main',
            'form',
            'heading',
            'description',
            'google',
            'divider',
            'email input',
            'password input',
            'forgot link',
            'submit',
            'footer',
          ].includes(item.label)
        ) {
          expect(item.reference, item.label + ' reference present').not.toBeNull();
          expect(item.implementation, item.label + ' implementation present').not.toBeNull();
        }
      }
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
          'Reference review toolbar and preview-only notice hidden; removed its reserved 50px from the reference viewport only; fonts pinned. Real footer omits design-reference metadata; native accessibility retained. Reference eye width is recorded unmodified; the declared 44px target and non-overlapping input hit area are checked separately. No pixel-difference acceptance threshold; all differences remain visible.',
      };
      await writeFile(
        testInfo.outputPath('measurements.json'),
        JSON.stringify(report, null, 2) + '\n',
      );
      console.log('UI-001 VISUAL COMPARISON ' + JSON.stringify(report));
      for (const item of measurements) {
        if (item.label === 'eye width') {
          // The canonical .eye rule declares 44px, but the prototype cascade stretches the button
          // over the entire password field. Preserve the declared target and report both values.
          expect.soft(item.implementation, 'declared 44px password toggle').toBe('44px');
        } else {
          expect.soft(item.implementation, item.label).toBe(item.reference);
        }
      }
      // These structural regions must match to within 2 CSS pixels (rounding only).
      // Record all remaining element deltas unmasked for the next correction; never infer parity.
      for (const item of positions) {
        if (item.label === 'eyebrow') continue;
        expect
          .soft(Boolean(item.implementation), item.label + ' visibility')
          .toBe(Boolean(item.reference));
        if (!item.reference || !item.implementation) continue;
        for (const axis of ['x', 'y', 'width', 'height'] as const) {
          expect
            .soft(
              Math.abs(item.implementation[axis] - item.reference[axis]),
              item.label + ' ' + axis,
            )
            .toBeLessThanOrEqual(2);
        }
      }
      const password = page.locator('.mudra-field-control-row--reveal input');
      const toggle = page.getByRole('button', { name: 'Show password' });
      const inputBox = await password.boundingBox();
      const toggleBox = await toggle.boundingBox();
      expect(inputBox).not.toBeNull();
      expect(toggleBox).not.toBeNull();
      expect(toggleBox!.x).toBeGreaterThan(inputBox!.x + inputBox!.width / 2);
      await password.click({ position: { x: 12, y: 12 } });
      await expect(password).toBeFocused();
      await toggle.click();
      await expect(password).toHaveAttribute('type', 'text');
    } finally {
      await reference.close();
    }
  });
}

// Capture the recovery screens with the same reference, fonts, and viewports.
// Security-driven state/copy differences are retained, not masked.
for (const item of [
  { id: '002', title: 'Make it yours.', story: 'identity-register--default' },
  { id: '003', title: 'Check your inbox.', story: 'identity-recovery--verify' },
  { id: '004', title: 'Reset your password.', story: 'identity-recovery--forgot' },
  { id: '005', title: 'A fresh start.', story: 'identity-recovery--reset' },
]) {
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    test('UI-' + item.id + ' canonical review at ' + width + 'px', async ({ page }, testInfo) => {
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
        const positions = await placement(reference, page);
        const measurements = await Promise.all(
          comparisons.slice(0, 7).map(async ([label, refSelector, implSelector, property]) => ({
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
              positions,
              limitations:
                'Full unmasked screenshot pair; security states and required password guidance retained; no visual acceptance inferred.',
            },
            null,
            2,
          ) + '\n',
        );
        for (const measurement of measurements)
          expect.soft(measurement.implementation, measurement.label).toBe(measurement.reference);
        // Different approved recovery states can change vertical form height. Report all
        // absolute rectangles; assert shared horizontal structure and panel visibility.
        for (const position of positions) {
          if (!['brand panel', 'main', 'form', 'heading', 'description'].includes(position.label))
            continue;
          expect
            .soft(Boolean(position.implementation), position.label + ' visibility')
            .toBe(Boolean(position.reference));
          if (!position.reference || !position.implementation) continue;
          for (const axis of ['x', 'width'] as const)
            expect
              .soft(
                Math.abs(position.implementation[axis] - position.reference[axis]),
                position.label + ' ' + axis,
              )
              .toBeLessThanOrEqual(2);
        }
      } finally {
        await reference.close();
      }
    });
  }
}
