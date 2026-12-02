import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertCircle, ShieldCheck, ArrowRight } from 'lucide-react';
import LkButton from '../../components/ui/LkButton';
import { createPayment } from '../../api/payments.service';
import { lookupPromoCode, normalizePromoCode, priceAfterDiscount } from '../../api/promo.service';
import { PROMO_STORAGE_KEY } from './PromoCode';
import { getBackendPlanId, getTariffSlug } from '../../data/planIdMap';
import { useSubscription } from '../../hooks/useSubscription';
import { useTariffPricing } from '../../hooks/useTariffPricing';
import PlanLimitsList from '../../components/subscription/PlanLimitsList';
import { isB2B } from '../../config/edition';

function formatPrice(value) {
  if (!value) return '—';
  return `${value.toLocaleString('ru-RU')} ₽`;
}

function getMonthlyFromYear(priceYear) {
  if (!priceYear) return '';
  const monthly = Math.round(priceYear / 12);
  return `${monthly.toLocaleString('ru-RU')} ₽ / мес`;
}

function getPlanPrice(plan, period) {
  if (!plan || plan.isBuilder) return null;
  if (plan.isYearOnly) return plan.priceYear;
  if (period === '3') return plan.priceQuarter || null;
  if (period === '1' || period === 'month') return plan.priceMonth || plan.priceYear;
  return plan.priceYear;
}

function paymentPeriod(period) {
  if (period === '1' || period === 'month') return 'month';
  if (period === '3') return null;
  return 'year';
}

function periodTitle(period, plan) {
  if (!isB2B) {
    if (plan?.isYearOnly || period === 'year' || period === '12') return '1 год';
    if (period === '3') return '3 месяца';
    return '1 месяц';
  }

  if (plan?.isYearOnly || period === '12' || period === 'year') return '12 месяцев';
  if (period === '3') return '3 месяца';
  return '1 месяц';
}

function getChangeType(plan, currentPlan) {
  if (!plan || !currentPlan) return 'new';
  if (plan.id === currentPlan.id) return 'current';
  if (plan.level > currentPlan.level) return 'upgrade';
  if (plan.level < currentPlan.level) return 'downgrade';
  return 'change';
}

function getChangeLabel(type) {
  if (type === 'upgrade') return 'Апгрейд тарифа';
  if (type === 'downgrade') return 'Смена тарифа';
  if (type === 'current') return 'Текущий тариф';
  return 'Оформление подписки';
}

export default function Checkout() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [promoCode, setPromoCode] = useState(
    () => params.get('code') || sessionStorage.getItem(PROMO_STORAGE_KEY) || '',
  );
  const [promo, setPromo] = useState(null);
  const [promoState, setPromoState] = useState('idle');
  const [promoError, setPromoError] = useState('');
  const promoTried = useRef(false);

  const planId = params.get('plan');
  const requestedPeriod = params.get('period') || 'month';

  const { planId: currentPlanId } = useSubscription();

  // Цены — из GET /subscription/{plan_id} поверх статики (см.
  // useTariffPricing), чтобы то, что видит клиент здесь, совпадало с
  // тем, что реально уйдёт в ЮKassa.
  const { tariffs } = useTariffPricing();

  // currentPlanId — числовой ID с бэка (3/4/5), а planId из URL и id в
  // tariffs.data.js — строковые slug'и. Без перевода find не находил
  // текущий тариф, и апгрейд/даунгрейд определялись неверно.
  const currentPlan = useMemo(() => {
    const slug = getTariffSlug(currentPlanId);
    return tariffs.find((tariff) => tariff.id === slug) || null;
  }, [tariffs, currentPlanId]);

  const plan = useMemo(() => {
    return tariffs.find((tariff) => tariff.id === planId) || tariffs[0];
  }, [tariffs, planId]);

  const selectedPeriod = plan?.isYearOnly ? (isB2B ? '12' : 'year') : requestedPeriod;
  const apiPeriod = paymentPeriod(selectedPeriod);
  const price = getPlanPrice(plan, selectedPeriod);
  const appliedPromo = promo && normalizePromoCode(promoCode) === normalizePromoCode(promo.code)
    ? promo
    : null;
  const payable = appliedPromo ? priceAfterDiscount(price, appliedPromo.discount_percent) : price;
  const changeType = getChangeType(plan, currentPlan);

  const applyPromo = async (raw = promoCode) => {
    const clean = String(raw ?? '').trim();
    if (!clean) {
      setPromo(null);
      setPromoError('Введите промокод.');
      setPromoState('error');
      return;
    }

    setPromoState('loading');
    setPromoError('');

    try {
      const data = await lookupPromoCode(clean);
      setPromo(data);
      if (data?.code) {
        setPromoCode(data.code);
        sessionStorage.setItem(PROMO_STORAGE_KEY, data.code);
      }
      setPromoState('ready');
    } catch (err) {
      setPromo(null);
      setPromoError(err.message || 'Промокод не применён');
      setPromoState('error');
    }
  };

  useEffect(() => {
    if (promoTried.current || !promoCode.trim() || !price || !apiPeriod) return;
    promoTried.current = true;
    applyPromo(promoCode);
    // Код из адреса или прошлой проверки подставляем один раз, когда цена уже известна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [price, apiPeriod]);

  const isLoading = status === 'loading';
  const isError = status === 'error';

  // Оплата уходит на сторону ЮKassa: создаём платёж и сразу уводим браузер
  // на confirmation_url — успеха "прямо здесь" не бывает, подтверждение
  // приходит асинхронно через вебхук, а клиент возвращается на
  // /subscription/checkout/success уже после оплаты на стороне ЮKassa.
  const handlePay = async () => {
    if (!plan || !price || !apiPeriod || changeType === 'current') return;

    setStatus('loading');
    setError('');

    try {
      // plan.id — наш строковый slug ('wizard' и т.п.), бэк ждёт числовой
      // plan_id из своей базы — переводим через planIdMap.
      const backendPlanId = getBackendPlanId(plan.id);

      const response = await createPayment({
        planId: backendPlanId,
        billingPeriod: apiPeriod,
        code: appliedPromo ? promoCode : undefined,
      });

      if (!response?.confirmation_url) {
        throw new Error('Не получили ссылку на оплату от сервера');
      }

      window.location.href = response.confirmation_url;
    } catch (e) {
      setError(e.message || 'Ошибка оплаты');
      setStatus('error');
    }
  };

  return (
    <section className="lk-checkout">
      <div className="lk-checkout__inner">

        <div className="lk-checkout__left">

          <button
            type="button"
            className="lk-checkout-back"
            onClick={() => navigate('/subscription/tariff')}
          >
            <ArrowLeft size={16} />
            Назад к тарифам
          </button>

          <div className="lk-checkout__title">
            <h2 className="lk-title">Оформление подписки</h2>
            <p className="lk-text">
              Проверьте детали тарифа перед подтверждением оплаты.
            </p>
          </div>

          <div className="lk-checkout-card">
            <div className="lk-checkout-card__head">
              <span className="lk-checkout-card__label">
                {getChangeLabel(changeType)}
              </span>
              <h3>{plan.name}</h3>
              <p>{plan.description}</p>
            </div>

            {/* Те же лимиты с бэка и тот же вид, что на странице
                «Тариф». Раньше здесь был отдельный список features
                с точками — он расходился и с карточками, и с базой. */}
            <PlanLimitsList tariff={plan} />
          </div>

          {changeType === 'downgrade' && (
            <div className="lk-checkout-warning">
              <AlertCircle size={18} />
              <div>
                <strong>После смены тарифа часть функций станет недоступна</strong>
                <span>
                  {isB2B
                    ? 'Расширенная библиотека или персональная поддержка могут быть ограничены.'
                    : 'Расширенная библиотека, терапевтический конструктор или персональная поддержка могут быть ограничены.'}
                </span>
              </div>
            </div>
          )}

        </div>

        <div className="lk-checkout__right">

          <div className="lk-summary">

            <div className="lk-summary__head">
              <h3 className="lk-summary__title">Итого</h3>
              <span className="lk-summary__secure">
                <ShieldCheck size={14} />
                Безопасно
              </span>
            </div>

            <div className="lk-summary__row">
              <span>Тариф</span>
              <strong>{plan.name}</strong>
            </div>

            <div className="lk-summary__row">
              <span>Тип изменения</span>
              <strong>{getChangeLabel(changeType)}</strong>
            </div>

            <div className="lk-summary__row">
              <span>Период</span>
              <strong>{periodTitle(selectedPeriod, plan)}</strong>
            </div>

            {requestedPeriod === 'year' && !isB2B && (
              <div className="lk-summary__hint">
                ≈ {getMonthlyFromYear(plan.priceYear)}
              </div>
            )}

            {plan.isYearOnly && (
              <div className="lk-summary__hint">
                {isB2B
                  ? 'Этот тариф доступен только на 12 месяцев'
                  : 'Этот тариф доступен только при годовой оплате'}
              </div>
            )}

            {!apiPeriod && (
              <div className="lk-summary__hint">
                Оплата на 3 месяца на сайте пока не подключена. Можно оплатить 1 месяц или 12 месяцев.
              </div>
            )}

            <form
              className="lk-summary__promo"
              onSubmit={(event) => {
                event.preventDefault();
                applyPromo();
              }}
            >
              <label className="lk-summary__promo-field">
                <span>Промокод</span>
                <input
                  value={promoCode}
                  autoComplete="off"
                  placeholder="Код скидки"
                  disabled={promoState === 'loading' || isLoading}
                  onChange={(event) => {
                    setPromoCode(event.target.value);
                    if (promoState !== 'idle') setPromoState('idle');
                  }}
                />
              </label>
              <button type="submit" disabled={promoState === 'loading' || isLoading || !apiPeriod}>
                {promoState === 'loading' ? 'Проверяем…' : 'Применить'}
              </button>
            </form>

            {promoState === 'error' && promoError && (
              <div className="lk-summary__error">{promoError}</div>
            )}

            {appliedPromo && (
              <div className="lk-summary__hint">
                Скидка {appliedPromo.discount_percent}% на эту оплату.
                Спишется после успешного платежа.
              </div>
            )}

            <div className="lk-summary__divider" />

            {appliedPromo && (
              <div className="lk-summary__row">
                <span>Без скидки</span>
                <strong>{formatPrice(price)}</strong>
              </div>
            )}

            <div className="lk-summary__total">
              <span>К оплате</span>
              <strong>{formatPrice(payable)}</strong>
            </div>

            {isError && (
              <div className="lk-summary__error">
                {error}
              </div>
            )}

            <LkButton
              variant="primary"
              size="lg"
              className="lk-summary__button"
              disabled={isLoading || changeType === 'current' || !apiPeriod}
              onClick={handlePay}
            >
              {isLoading
                ? 'Обрабатываем...'
                : changeType === 'downgrade'
                ? 'Подтвердить смену'
                : <>Оплатить <ArrowRight size={16} /></>}
            </LkButton>

            <p className="lk-summary__note">
              Подписка продлевается автоматически. Отменить её можно в любой момент.
            </p>

          </div>

        </div>

      </div>
    </section>
  );
}