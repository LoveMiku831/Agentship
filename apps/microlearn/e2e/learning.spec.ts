import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function answerLesson(page: Page) {
  await page.getByRole('radio', { name: 'Patterns learned from examples' }).check();
  await page.getByRole('radio', { name: 'An email absent from the training set' }).check();
}

test('opens the first lesson and navigates back to the overview', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Learn how AI works.' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('overview.png'), fullPage: true });
  await page.getByRole('link', { name: /Start first lesson/ }).click();
  await expect(page.getByRole('heading', { name: 'Learning from examples' })).toBeVisible();
  await page.getByRole('link', { name: /← Course overview/ }).click();
  await expect(page.getByRole('heading', { name: 'Tool-using agents' })).toBeVisible();
});

test('answers a quiz, sees feedback and moves to the next lesson', async ({ page }) => {
  await page.goto('/#patterns');
  await expect(page.getByRole('button', { name: 'Finish lesson' })).toBeDisabled();
  await page.getByRole('radio', { name: 'A complete list of future inputs' }).check();
  await expect(page.getByText('Try again.')).toBeVisible();
  await answerLesson(page);
  await page.getByRole('button', { name: 'Finish lesson' }).click();
  await expect(page.getByText('2 of 2 correct')).toBeVisible();
  await page.getByRole('link', { name: /Next lesson/ }).click();
  await expect(page.getByRole('heading', { name: 'Training data and labels' })).toBeVisible();
});

test('persists completion after refresh and fits a 375px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 780 });
  await page.addInitScript(() => {
    if (!localStorage.getItem('microlearn-progress')) localStorage.setItem('microlearn-progress', '{invalid');
  });
  await page.goto('/#patterns');
  await answerLesson(page);
  await page.getByRole('button', { name: 'Finish lesson' }).click();
  await page.getByRole('link', { name: /← Course overview/ }).click();
  await page.reload();
  await expect(page.getByRole('progressbar', { name: 'Course progress' })).toHaveAttribute('value', '1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
