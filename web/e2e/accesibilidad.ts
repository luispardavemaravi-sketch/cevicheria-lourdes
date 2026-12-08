import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** DoD: axe sin violaciones serias ni criticas, con reglas WCAG 2.x A y AA. */
export async function expectSinViolacionesGraves(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const graves = resultado.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodo/s)`);
  expect(graves, graves.join('\n')).toEqual([]);
}
