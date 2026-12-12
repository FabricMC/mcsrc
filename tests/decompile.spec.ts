import { expect, test } from '@playwright/test';
import { waitForDecompiledContent, setupTest, selectMinecraftVersion } from './test-utils';

test.describe('Decompilation', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Decompiles default class on initial load', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
    });

    test('shows download progress only when the JAR is missing', async ({ page }) => {
        const download = Promise.withResolvers<void>();
        await page.route('**/dummy3.jar', async route => {
            await download.promise;
            await route.fallback();
        });
        await page.goto('/2/26.1-mock-3/net/minecraft/ChatFormatting');
        await expect(page.getByRole('dialog', { name: 'Downloading Minecraft Jar' })).toBeVisible();
        download.resolve();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        const child = page.getByText('NavigationChild', { exact: true });
        await expect(child).toBeVisible();
        await selectMinecraftVersion(page, '26.1-mock-2');
        await expect(child).toBeHidden();
        await expect(page.getByRole('dialog')).toBeHidden();

        // A modal can open and close before the file tree updates.
        await page.evaluate(() => {
            new MutationObserver(() => {
                const dialog = document.querySelector('[role="dialog"]');
                if (dialog?.checkVisibility() && dialog.textContent?.includes('Minecraft 26.1-mock-3')) {
                    document.documentElement.dataset.jarModalShown = 'true';
                }
            }).observe(document, { childList: true, subtree: true });
        });
        await selectMinecraftVersion(page, '26.1-mock-3');
        await expect(child).toBeVisible();
        await expect(page.locator('html')).not.toHaveAttribute('data-jar-modal-shown');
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
