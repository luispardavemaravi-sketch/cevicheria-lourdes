import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * DoD: axe sin violaciones serias ni criticas, con reglas WCAG 2.x A y AA.
 * El mensaje de error lista cada elemento y el motivo, para poder corregirlo sin abrir la traza.
 */
export async function expectSinViolacionesGraves(page: Page): Promise<void> {
  await esperarAnimaciones(page);
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const graves = resultado.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => {
      const nodos = v.nodes.map((n) => `    ${n.target.join(' ')} -> ${n.failureSummary ?? ''}`);
      return [`${v.id}: ${v.help}`, ...nodos].join('\n');
    });
  expect(graves, graves.join('\n')).toEqual([]);
}

/**
 * Espera a que terminen las animaciones finitas (entradas, hoja que sube): axe mide contraste y posiciones
 * del estado estable, no de un fotograma intermedio. Las infinitas (pulso, parpadeo) no se esperan.
 */
export async function esperarAnimaciones(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}
