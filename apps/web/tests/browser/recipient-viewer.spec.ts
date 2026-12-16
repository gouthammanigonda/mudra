import { expect, test } from '@playwright/test';
const root = '/iframe.html?id=screens-ui-021-read-only-viewer--';

test('original viewer renders actual pixels, navigates thumbnails and fits narrow viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(root + 'original');
  await expect(page.getByRole('region', { name: 'Document status' })).toBeVisible();
  const main = page.getByRole('region', { name: 'Read-only PDF' });
  const stage = main.getByLabel('Document preview', { exact: true });
  const first = stage.getByRole('img', { name: 'Rendered PDF page 1' });
  await expect(first).toBeVisible();
  const pixel = (canvas: typeof first) =>
    canvas.evaluate((element: HTMLCanvasElement) => {
      const ctx = element.getContext('2d')!;
      return [
        ...ctx.getImageData(Math.floor(element.width / 2), Math.floor(element.height / 2), 1, 1)
          .data,
      ];
    });
  await expect.poll(() => pixel(first)).toEqual([255, 0, 0, 255]);
  await expect(page.getByText('Successful local display events: 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download finalized PDF' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Finish signing' })).toHaveCount(0);
  await expect
    .poll(() =>
      first.evaluate((element) => {
        const frame = element.closest('.mudra-viewer-page-frame')!;
        return element.getBoundingClientRect().width <= frame.clientWidth + 1;
      }),
    )
    .toBe(true);
  await main.getByRole('button', { name: 'Show page thumbnails' }).click();
  await page
    .getByRole('navigation', { name: 'Page thumbnails' })
    .getByRole('button', { name: 'Go to page 2' })
    .click();
  const second = stage.getByRole('img', { name: 'Rendered PDF page 2' });
  await expect.poll(() => pixel(second)).toEqual([0, 255, 0, 255]);
  await expect(main.getByText('Page 2 / 2')).toBeVisible();
  await main.getByRole('button', { name: 'Hide page thumbnails' }).click();
  await main.getByRole('button', { name: 'Zoom in' }).click();
  await expect(main.getByText('125%')).toBeVisible();
  await expect
    .poll(() =>
      second.evaluate(
        (element) =>
          element.getBoundingClientRect().width >
          element.closest('.mudra-viewer-page-frame')!.clientWidth,
      ),
    )
    .toBe(true);
  await main.getByRole('button', { name: 'Fit' }).click();
  await expect(main.getByText('100%')).toBeVisible();
  await expect
    .poll(() =>
      second.evaluate(
        (element) =>
          element.getBoundingClientRect().width <=
          element.closest('.mudra-viewer-page-frame')!.clientWidth + 1,
      ),
    )
    .toBe(true);
  await expect(page.getByText('Successful local display events: 1')).toBeVisible();
  await page.getByRole('button', { name: 'Simulate access loss' }).click();
  await expect(page.getByRole('heading', { name: 'This document is unavailable.' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByText('Service agreement — synthetic fixture')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('final viewer uses distinct content and only explicit permission exposes download', async ({
  page,
}) => {
  await page.goto(root + 'final-no-download');
  await expect(page.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download finalized PDF' })).toHaveCount(0);
  await page.goto(root + 'final');
  await page.getByRole('button', { name: 'Next page' }).click();
  const canvas = page.getByRole('img', { name: 'Rendered PDF page 2' });
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        return [
          ...element
            .getContext('2d')!
            .getImageData(Math.floor(element.width / 2), Math.floor(element.height / 2), 1, 1).data,
        ];
      }),
    )
    .toEqual([0, 0, 255, 255]);
  await page.getByRole('button', { name: 'Download finalized PDF' }).click();
  await expect(page.getByText('Final download requested — synthetic only')).toBeVisible();
  await page.goto(root + 'load-error');
  await expect(page.getByText('Document could not be loaded')).toBeVisible();
  await page.getByRole('button', { name: 'Retry document' }).click();
  await expect(page.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
});

test('agreement preview renders real synthetic text pages without final download or signing actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(root + 'agreement');
  const preview = page.getByLabel('Document preview', { exact: true });
  const first = preview.getByRole('img', { name: 'Rendered PDF page 1' });
  await expect(page.getByText('Successful local display events: 1')).toBeVisible();
  await expect(first).toBeVisible();
  await expect
    .poll(() =>
      first.evaluate((element: HTMLCanvasElement) => {
        const ctx = element.getContext('2d')!;
        const pixels = ctx.getImageData(0, 0, element.width, element.height).data;
        let dark = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i]! < 100 && pixels[i + 1]! < 100 && pixels[i + 2]! < 100) dark++;
        }
        return dark;
      }),
    )
    .toBeGreaterThan(1000);
  await expect(page.getByRole('button', { name: 'Download finalized PDF' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Finish signing' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(preview.getByRole('img', { name: 'Rendered PDF page 2' })).toBeVisible();
});

for (const width of [320, 390]) {
  test(
    'mobile viewer keeps document scrollable and status reachable at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(root + 'agreement');
      const frame = page.getByRole('region', { name: 'Scrollable PDF page' });
      const first = frame.getByRole('img', { name: 'Rendered PDF page 1' });
      await expect(first).toBeVisible();
      await expect(page.getByText('Successful local display events: 1')).toBeVisible();
      await expect
        .poll(() => frame.evaluate((node) => node.scrollHeight > node.clientHeight))
        .toBe(true);
      await frame.focus();
      await expect(frame).toBeFocused();
      await page.keyboard.press('End');
      await expect
        .poll(() =>
          frame.evaluate((node) => node.scrollTop + node.clientHeight >= node.scrollHeight - 2),
        )
        .toBe(true);
      await page.getByRole('button', { name: 'Next page' }).click();
      await expect(frame.getByRole('img', { name: 'Rendered PDF page 2' })).toBeVisible();
      await expect.poll(() => frame.evaluate((node) => node.scrollTop)).toBe(0);
      const status = page.getByRole('region', { name: 'Document status' });
      await expect(status).toBeVisible();
      expect((await status.boundingBox())!.y).toBeLessThan(844);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole('button', { name: 'Exit', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'This document is unavailable.' }),
      ).toBeVisible();
      await expect(page.locator('canvas')).toHaveCount(0);
    },
  );
}
