import { test, expect } from '@playwright/test';
import { selectMinecraftVersion, waitForDecompiledContent, setupTest } from './test-utils';

test.describe('Inheritance', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('refreshes the hierarchy when switching versions', async ({ page }) => {
        await page.goto('/2/26.1-mock-2/net/minecraft/ChatFormatting');
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        await page.getByRole('code').getByText('ChatFormatting').click({ button: 'right' });
        await page.getByRole('menuitem', { name: 'View Inheritance Hierarchy' }).hover();
        await page.keyboard.press('Enter');
        const tree = page.locator('.ant-tabs .ant-tree');
        await expect(tree).toContainText('ChatFormatting');

        await selectMinecraftVersion(page, '26.1-mock-3');
        await expect(tree).toContainText('StringRepresentable');
    });

    test('Shows inheritance tree and graph views', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        const editor = page.locator('.monaco-editor').first();
        await editor.click({ button: 'right', position: { x: 100, y: 100 } });
        await page.waitForTimeout(500);

        const inheritanceOption = page.getByText('View Inheritance Hierarchy');
        await inheritanceOption.click();

        const treeTab = page.getByRole('tab', { name: 'Tree' });
        await expect(treeTab).toBeVisible();
        await expect(treeTab).toHaveAttribute('aria-selected', 'true');

        const treeView = page.locator('.ant-tabs .ant-tree');
        await expect(treeView).toBeVisible();

        const graphTab = page.getByRole('tab', { name: 'Graph' });
        await graphTab.click();
        await expect(graphTab).toHaveAttribute('aria-selected', 'true');

        const graphView = page.locator('.react-flow');
        await expect(graphView).toBeVisible();
    });
});
