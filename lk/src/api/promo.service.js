import { api } from './client';

// Промокод — скидка в процентах на одну оплату, а не выдача подписки.
// GET /promo-codes/{code} ничего не списывает. Лимит уменьшается только
// после успешной оплаты, когда код уходит в POST /api/payments/create.

export function normalizePromoCode(code) {
  return String(code ?? '').replace(/\s+/g, '').toUpperCase();
}

// Половина вверх, как на сервере. Ниже 1 ₽ платёж не уходит.
export function priceAfterDiscount(price, discountPercent) {
  const value = Number(price);
  const discount = Number(discountPercent);
  if (!Number.isFinite(value) || value <= 0) return value;
  if (!Number.isFinite(discount) || discount <= 0) return value;
  const raw = (value * (100 - discount)) / 100;
  return Math.max(1, Math.round(raw));
}

export async function lookupPromoCode(code) {
  const clean = normalizePromoCode(code);
  return api.get(`/promo-codes/${encodeURIComponent(clean)}`);
}
