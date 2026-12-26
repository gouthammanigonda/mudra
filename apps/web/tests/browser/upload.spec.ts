import { Buffer } from 'node:buffer';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=documents-upload--specimens';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: upload selection and state actions`, async ({ page }) => {
      await page.goto(`${route}&args=preset:${preset};density:${density}`);
      await expect(page.locator('.mudra-preview')).toHaveAttribute('data-theme', preset);
      const choose = page.getByRole('button', { name: 'Choose PDFs' });
      const chooserPromise = page.waitForEvent('filechooser');
      await choose.press('Enter');
      const chooser = await chooserPromise;
      await chooser.setFiles({
        name: 'Synthetic.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('synthetic selection only'),
      });
      await expect(page.getByRole('status')).toHaveText('Selected: Synthetic.pdf');
      await expect(page.getByRole('button', { name: 'Choose unavailable file' })).toBeDisabled();

      const contract = page.getByRole('group', { name: 'Contract.pdf' });
      await expect(contract.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '65');
      await contract.getByRole('button', { name: 'Cancel' }).click();
      await expect(contract.getByText('Cancelled', { exact: true })).toBeVisible();
      await contract.getByRole('button', { name: 'Retry' }).click();
      await expect(contract.getByText('Queued', { exact: true })).toBeVisible();

      const agreement = page.getByRole('group', { name: 'Agreement.pdf' });
      await expect(agreement.getByRole('button', { name: 'Move up' })).toBeDisabled();
      await agreement.getByRole('button', { name: 'Move down' }).press('Enter');
      await expect(page.getByRole('group').first()).toHaveAccessibleName('Contract.pdf');
      await agreement.getByRole('button', { name: 'Preview' }).click();
      await expect(page.getByText('Preview requested: Agreement.pdf')).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('drop forwards candidate files and disabled drop ignores them', async ({ page }) => {
  await page.goto(route);
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(['synthetic'], 'Dropped.pdf', { type: 'application/pdf' }));
    return data;
  });
  await page.locator('.mudra-dropzone').first().dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.getByRole('status')).toHaveText('Selected: Dropped.pdf');
  await page.locator('.mudra-dropzone[data-disabled=true]').dispatchEvent('drop', {
    dataTransfer: transfer,
  });
  await expect(page.getByRole('status')).toHaveText('Selected: Dropped.pdf');
});

test('upload rows reflow at 320px and 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(route);
  await expect(page.getByRole('button', { name: 'Choose PDFs' })).toBeVisible();
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
