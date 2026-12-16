import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const route = '/iframe.html?id=screens-ui-024-developer-showcase--catalog';
const presets = ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow'] as const;
const densities = [
  { name: 'Compact', control: '2rem', row: '2.5rem' },
  { name: 'Default', control: '2.5rem', row: '3rem' },
  { name: 'Comfortable', control: '3rem', row: '3.5rem' },
] as const;
const widths = [320, 390, 768, 1024, 1280, 1440] as const;

async function openCanonical(page: Page) {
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
      {
        family: 'Allura',
        weight: 400,
        file: 'allura/files/allura-latin-400-normal.woff2',
      },
      {
        family: 'Dancing Script',
        weight: 600,
        file: 'dancing-script/files/dancing-script-latin-600-normal.woff2',
      },
      {
        family: 'Caveat',
        weight: 600,
        file: 'caveat/files/caveat-latin-600-normal.woff2',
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
  await page.route('**/canonical-components.html', async (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: await readFile(
        resolve(process.cwd(), '../../design-reference/design-system.html'),
        'utf8',
      ),
    }),
  );
  await page.goto('/canonical-components.html');
  // Remove sticky review chrome occlusion from element screenshots; preserve layout and specimens.
  await page.addStyleTag({ content: 'body > header { position: static !important; }' });
  await expect(page.locator('#cmp-01')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

// Every family visits every theme/density pair. Rotated width allocation means each
// family also visits all six approved widths, without claiming the 3,240-case full cross product.
// Light/Default captures one baseline reference/specimen pair and a scoped axe scan per family.
for (const [presetIndex, preset] of presets.entries()) {
  for (const [densityIndex, density] of densities.entries()) {
    for (let group = 0; group < 6; group++) {
      const width =
        widths[(group + presetIndex * densities.length + densityIndex) % widths.length]!;
      test(
        'component matrix ' +
          preset +
          ' ' +
          density.name +
          ' group ' +
          (group + 1) +
          ' at ' +
          width,
        async ({ page }, testInfo) => {
          test.setTimeout(120_000);
          const baseline = preset === 'Light' && density.name === 'Default';
          const viewport = { width, height: 900 };
          await page.setViewportSize(viewport);
          const errors: string[] = [];
          page.on('pageerror', (error) => errors.push(error.message));
          const evidence: unknown[] = [];
          const reference = baseline ? await page.context().newPage() : null;
          try {
            if (reference) {
              await reference.setViewportSize(viewport);
              await openCanonical(reference);
            }
            await page.goto(route);
            const intro = page.locator('#showcase-intro');
            await intro.getByRole('button', { name: preset, exact: true }).click();
            await intro
              .getByRole('combobox', { name: 'Preview density' })
              .selectOption(density.name);
            const outer = page.locator('.mudra-app-scope').first();
            const scope = page.locator('.mudra-preview').first();
            await expect(outer).toHaveAttribute('data-theme', 'Light');
            await expect(scope).toHaveAttribute('data-theme', preset);
            const tokens = await scope.evaluate((node) => {
              const style = getComputedStyle(node);
              return {
                control: style.getPropertyValue('--control').trim(),
                row: style.getPropertyValue('--row').trim(),
              };
            });
            expect(tokens).toEqual({ control: density.control, row: density.row });
            const catalog = page.getByRole('region', { name: 'Component catalog' });
            const results = catalog.getByRole('group', { name: 'Matching components' });
            await expect(results.getByRole('button')).toHaveCount(36);
            const search = catalog.getByRole('searchbox', { name: 'Search components' });
            for (let number = group * 6 + 1; number <= group * 6 + 6; number++) {
              const id = 'CMP-' + String(number).padStart(2, '0');
              await search.fill(id);
              const specimen = catalog.locator('[data-family="' + id + '"]');
              await expect(specimen).toBeVisible();
              const selection = results.getByRole('button');
              await expect(selection).toHaveCount(1);
              await expect(selection).toHaveAttribute('aria-pressed', 'true');
              await expect(outer).toHaveAttribute('data-theme', 'Light');
              const geometry = await specimen.evaluate((node) => ({
                width: node.getBoundingClientRect().width,
                scrollWidth: node.scrollWidth,
                rootWidth: document.documentElement.clientWidth,
                rootScrollWidth: document.documentElement.scrollWidth,
              }));
              expect
                .soft(geometry.rootScrollWidth, id + ' viewport overflow')
                .toBeLessThanOrEqual(geometry.rootWidth + 1);
              let violations: { id: string; impact: string | null; targets: unknown[] }[] = [];
              if (reference) {
                await page.evaluate(() => document.fonts.ready);
                const canonical = reference.locator('#' + id.toLowerCase());
                await canonical.screenshot({
                  path: testInfo.outputPath(id.toLowerCase() + '-reference.png'),
                  animations: 'disabled',
                });
                await specimen.screenshot({
                  path: testInfo.outputPath(id.toLowerCase() + '-implementation.png'),
                  animations: 'disabled',
                });
                const audit = await new AxeBuilder({ page })
                  .include('[data-family="' + id + '"]')
                  .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
                  .analyze();
                violations = audit.violations.map(({ id, impact, nodes }) => ({
                  id,
                  impact: impact ?? null,
                  targets: nodes.map((node) => node.target),
                }));
                expect.soft(violations, id + ' baseline accessibility').toEqual([]);
              }
              evidence.push({
                id,
                preset,
                density: density.name,
                viewport,
                tokens,
                geometry,
                violations,
                baseline,
              });
            }
            expect(errors).toEqual([]);
          } finally {
            await writeFile(
              testInfo.outputPath('component-matrix.json'),
              JSON.stringify(
                {
                  preset,
                  density: density.name,
                  viewport,
                  evidence,
                  errors,
                  limitation:
                    'Family presence, scope, density, root reflow and baseline axe evidence only; grouped specimens may differ from reference. Manual variants, visual comparison, keyboard and 200% text acceptance remain required.',
                },
                null,
                2,
              ) + '\n',
            );
            await reference?.close();
          }
        },
      );
    }
  }
}
