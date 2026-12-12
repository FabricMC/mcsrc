import { expect, test } from '@playwright/test';
import { waitForDecompiledContent, setupTest } from './test-utils';

test.describe('Decompilation', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Decompiles default class on initial load', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
    });

    test('keeps cached source for both lambda display settings', async ({ page }) => {
        await page.goto('/2/26.1-mock-3/net/minecraft/ChatFormatting');
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await page.getByRole('button', { name: 'Settings' }).click();
        await page.getByRole('menuitem', { name: 'Code' }).click();
        await page.getByText('Source with lambda names', { exact: true }).click();

        await page.getByRole('menuitem', { name: 'Tools' }).click();
        await page.getByTestId('jar-decompiler').click();
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await page.locator('.ant-popconfirm').getByRole('button', { name: 'OK' }).click();
        await expect(page.getByText('Deleted 2 classes from cache.')).toBeVisible();
    });

    test('Decompile many classes', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await page.getByRole('button', { name: 'Settings' }).click();
        await page.getByRole('menuitem', { name: 'Tools' }).click();
        await page.getByTestId('jar-decompiler').click();

        const splitsInput = page.getByTestId('jar-decompiler-splits').first();
        await splitsInput.waitFor();
        await splitsInput.fill('1');

        await page.getByTestId('jar-decompiler-ok').click();

        const result = page.getByTestId('jar-decompiler-result').first();
        await result.waitFor();
        await expect(result).toContainText(/Decompiled [1-9][0-9]* new classes in/);
    });
});
