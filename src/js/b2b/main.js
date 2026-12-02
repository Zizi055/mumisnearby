/**
 * Точка входа корпоративного лендинга (rodnoygolos.ru).
 *
 * Отдельная от main.js «Родных голосов»: там половина кода обслуживает
 * конструктор, программу лояльности и реферальные ссылки, которых в
 * корпоративной версии нет по ТЗ.
 */

import '../../scss/b2b.scss';

import { initMobileMenu, initSectionHighlight } from './navigation.js';
import { initDnaHelix } from './dna-helix.js';
import { initPlayers } from './player.js';
import { initAccordion } from './accordion.js';
import { initLeadForms } from './lead-form.js';
import { initPricing } from './pricing.js';
import { initReveal } from './reveal.js';
import { startAmbient } from '../ambient.js';

function bootstrap() {
  initMobileMenu();
  initSectionHighlight();
  initDnaHelix(document.querySelector('[data-dna]'));
  initPlayers();
  initAccordion();
  initLeadForms();
  initPricing();
  initReveal();
  startAmbient();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
