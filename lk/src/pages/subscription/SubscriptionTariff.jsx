import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Sparkles, ArrowUpRight } from 'lucide-react';
import { tariffs as staticTariffs } from '../../data/tariffs.data';
import { isStaffCabinet } from '../../config/cabinetMode';
import { isB2B } from '../../config/edition';
import { LULLABY_TITLE } from '../../utils/contentLabels';
import CompanyPaidNotice from '../../components/subscription/CompanyPaidNotice';
import LkButton from '../../components/ui/LkButton';
import { useSubscription } from '../../hooks/useSubscription';
import { useTariffPricing } from '../../hooks/useTariffPricing';
import { getTariffSlug } from '../../data/planIdMap';
import { resolvePlanName } from '../../utils/tariffAccess';
import PlanLimitsList from '../../components/subscription/PlanLimitsList';
// Значения берём из лимитов, пришедших с бэка (см. useTariffPricing).
// Раньше они были прописаны формулами по level: «50 / 100+ / 3 / 20+» —
// и расходились с реальной базой (у Сказочника не 50 сказок, а 30,
// у Волшебника терапия не «без ограничений», а 30).
function limitValue(tariff, key, fallback = '—') {
  const value = tariff.limits?.[key];
  return value == null ? fallback : String(value);
}

const COMPARE_FEATURES = [
  {
    id: 'voiceModels',
    label: 'Голосовые двойники',
    getValue: (tariff) =>
      tariff.isBuilder ? 'по настройке' : limitValue(tariff, 'voiceClones'),
  },
  {
    id: 'fairyTales',
    label: 'Сказки в месяц',
    getValue: (tariff) =>
      tariff.isBuilder ? 'на выбор' : limitValue(tariff, 'fairyTales'),
  },
  {
    id: 'lullabies',
    label: `${LULLABY_TITLE} в месяц`,
    getValue: (tariff) =>
      tariff.isBuilder ? 'на выбор' : limitValue(tariff, 'lullabies'),
  },
  {
    id: 'therapy',
    label: 'Терапевтические сценарии',
    getValue: (tariff) =>
      tariff.isBuilder ? 'модуль' : limitValue(tariff, 'therapic'),
  },
  {
    id: 'familyStories',
    label: 'Семейные истории',
    getValue: (tariff) =>
      tariff.isBuilder ? 'на выбор' : limitValue(tariff, 'familyStories'),
  },
  {
    id: 'stories',
    label: 'Рассказы и стихи',
    getValue: (tariff) => {
      if (tariff.isBuilder) return 'на выбор';
      const stories = tariff.limits?.stories;
      const poems = tariff.limits?.poems;
      if (stories == null && poems == null) return '—';
      return `${stories ?? 0} / ${poems ?? 0}`;
    },
  },
  {
    id: 'audioFormats',
    label: 'Формат аудио',
    getValue: (tariff) => {
      if (tariff.isBuilder) return 'на выбор';
      return tariff.audioFormat ? tariff.audioFormat.toUpperCase() : '—';
    },
  },
];

const CORPORATE_COMPARE = [
  {
    id: 'voices',
    label: 'Голоса',
    getValue: (tariff) => ({ fairy: '1', guardian: '2', wizard: 'до 5' }[tariff.id] || '—'),
  },
  {
    id: 'library',
    label: 'Библиотека',
    getValue: (tariff) => ({
      fairy: '50 сказок и 10 для малышей',
      guardian: '100+ сказок, рассказы, семейные истории',
      wizard: 'Безграничная',
    }[tariff.id] || '—'),
  },
  {
    id: 'therapy',
    label: 'Терапевтические сценарии',
    getValue: (tariff) => ({ fairy: '5', guardian: '20+', wizard: '—' }[tariff.id] || '—'),
  },
  {
    id: 'extra',
    label: 'Дополнительно',
    getValue: (tariff) => ({
      fairy: '—',
      guardian: 'Приоритетная поддержка',
      wizard: 'Архив и персональный менеджер',
    }[tariff.id] || '—'),
  },
];

const FEATURE_GATES = {
  voiceTraining: {
    label: 'Обучение голоса',
    requiredLevel: 1,
  },
  extendedLibrary: {
    label: 'Расширенная библиотека',
    requiredLevel: 2,
  },
  // Терапевтический конструктор на корпоративном сайте не продаём —
  // на главной его нет, и в «Ограничениях и доступе» он оставлял
  // четвёртую карточку, из-за которой сетка плыла. На «Родных голосах»
  // пункт остаётся. Вернуть сюда: убрать условие isB2B.
  ...(!isB2B
    ? {
        therapyBuilder: {
          label: 'Терапевтический конструктор',
          requiredLevel: 3,
        },
      }
    : {}),
  personalManager: {
    label: 'Персональный менеджер',
    requiredLevel: 3,
  },
};
/* ================= ХЭЛПЕРЫ ================= */

function formatPrice(value) {
  if (!value) return '';
  return `${value.toLocaleString('ru-RU')} ₽`;
}

function getMonthlyFromYear(priceYear) {
  if (!priceYear) return '';

  const monthly = Math.round(priceYear / 12);

  return `${monthly.toLocaleString('ru-RU')} ₽ / мес`;
}

function getEffectivePeriod(tariff, billingPeriod) {
  if (tariff.isYearOnly) return isB2B ? '12' : 'year';
  return billingPeriod;
}

function getTariffPrice(tariff, billingPeriod) {
  if (tariff.isBuilder) return '';
  if (tariff.isYearOnly) return tariff.priceYear;

  if (billingPeriod === '3') return tariff.priceQuarter ?? tariff.priceYear;
  if (billingPeriod === '1' || billingPeriod === 'month') {
    return tariff.priceMonth ?? tariff.priceYear;
  }

  return tariff.priceYear;
}

function getTariffPeriodLabel(tariff, billingPeriod) {
  if (tariff.isYearOnly && billingPeriod !== '12' && billingPeriod !== 'year') {
    return isB2B ? 'только на 12 месяцев' : 'только на год';
  }

  if (billingPeriod === '3') return '3 месяца';
  if (billingPeriod === '1' || billingPeriod === 'month') return 'месяц';
  return isB2B ? '12 месяцев' : 'год';
}

/* ================= COMPONENT ================= */

export default function SubscriptionTariff() {
  const navigate = useNavigate();
  const [billingPeriod, setBillingPeriod] = useState(isB2B ? '1' : 'month');

  // Реальный тариф пользователя — из /subscription/status, а не заглушка.
  const { planId, plan: apiPlan, expiresAt } = useSubscription();

  // Цены — из GET /subscription/{plan_id} поверх статичных данных
  // (см. useTariffPricing) — чтобы не расходились с тем, что реально
  // спишет ЮKassa.
  const { tariffs } = useTariffPricing();

  // planId с бэка числовой (3/4/5), id в tariffs.data.js — строковый slug.
  // Переводим одно в другое, иначе find никогда не срабатывал и плашка
  // «Ваш тариф» не показывалась вообще.
  const currentSlug = getTariffSlug(planId);
  const currentPlan = tariffs?.find((t) => t.id === currentSlug);
  const currentPlanName = resolvePlanName(planId, apiPlan?.name);

  const sortedTariffs = useMemo(() => {
    return [...tariffs].sort((a, b) => {
      if (a.isBuilder) return 1;
      if (b.isBuilder) return -1;
      return a.level - b.level;
    });
  }, [tariffs]);

  return (
    <section className="lk-tariffs">

      {/* В корпоративной редакции тариф сотруднику назначает компания:
          объясняем это до того, как он нажмёт на карточку и получит 403. */}
      {isStaffCabinet() && (
        <CompanyPaidNotice
          planName={currentPlanName}
          expiresAt={expiresAt}
        />
      )}

      <div className="lk-tariffs__head">
        <div>
          <h2 className="lk-title">Тарифы</h2>
          <p className="lk-text">
            Выберите план, который подходит именно вам
          </p>
        </div>

        {currentPlanName && (
          <div className="lk-current-plan">
            <span>Ваш тариф:</span>
            <strong>{currentPlanName}</strong>
          </div>
        )}
      </div>

      {/* BILLING */}
      <div className="lk-billing">
        <div className="lk-billing__switch">
          {isB2B ? (
            <>
              <button
                type="button"
                className={billingPeriod === '1' ? 'is-active' : ''}
                onClick={() => setBillingPeriod('1')}
              >
                1 месяц
              </button>
              <button
                type="button"
                className={billingPeriod === '3' ? 'is-active' : ''}
                onClick={() => setBillingPeriod('3')}
              >
                3 месяца
              </button>
              <button
                type="button"
                className={billingPeriod === '12' ? 'is-active' : ''}
                onClick={() => setBillingPeriod('12')}
              >
                12 месяцев
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={billingPeriod === 'month' ? 'is-active' : ''}
                onClick={() => setBillingPeriod('month')}
              >
                Месяц
              </button>
              <button
                type="button"
                className={billingPeriod === '3' ? 'is-active' : ''}
                onClick={() => setBillingPeriod('3')}
              >
                3 месяца
              </button>
              <button
                type="button"
                className={billingPeriod === 'year' ? 'is-active' : ''}
                onClick={() => setBillingPeriod('year')}
              >
                Год
              </button>
            </>
          )}
        </div>

        <p className="lk-billing__note">
          {isB2B
            ? 'Тариф «Волшебник» доступен только на 12 месяцев.'
            : 'Тариф «Волшебник» доступен только при годовой оплате.'}
        </p>
      </div>

      {/* GRID */}
      <div className="lk-tariffs-grid">
        {sortedTariffs.map((tariff) => (
          <TariffCard
            key={tariff.id}
            tariff={tariff}
            currentPlan={currentPlan}
            billingPeriod={billingPeriod}
            navigate={navigate}
          />
        ))}
      </div>

      <TariffCompare
        tariffs={sortedTariffs}
        currentPlan={currentPlan}
        billingPeriod={billingPeriod}
        navigate={navigate}
      />

      <TariffAccess currentPlan={currentPlan} navigate={navigate} />

    </section>
  );
}

/* ================= CARD ================= */

function TariffCard({ tariff, currentPlan, billingPeriod, navigate }) {
  const action = getTariffAction(tariff, currentPlan, billingPeriod);

  const isCurrent = currentPlan?.id === tariff.id;
  const isUpgrade = currentPlan && tariff.level > currentPlan.level;

  const priceRaw = getTariffPrice(tariff, billingPeriod);
  const periodLabel = getTariffPeriodLabel(tariff, billingPeriod);

  const handleClick = () => {
    if (action.type === 'current' || action.type === 'locked') return;

    if (action.type === 'builder') {
      navigate('/subscription/constructor');
      return;
    }

    // downgrade идёт туда же, на Checkout — там уже есть предупреждение
    // «часть функций станет недоступна» и кнопка «Подтвердить смену»
    // вместо «Оплатить» (см. changeType в Checkout.jsx).
    const period = getEffectivePeriod(tariff, billingPeriod);

    navigate(`/subscription/checkout?plan=${tariff.id}&period=${period}`);
  };

  return (
    <article
      className={`
        lk-tariff-card
        ${isCurrent ? 'is-current' : ''}
        ${isUpgrade ? 'is-upgrade' : ''}
      `}
    >

      {tariff.badge && (
        <div className="lk-tariff-badge">
          <Sparkles size={14} />
          {tariff.badge}
        </div>
      )}

      <div className="lk-tariff-card__head">
        <h3>{tariff.isBuilder ? 'Конструктор' : tariff.name}</h3>
        {tariff.subtitle && <p className="lk-tariff-card__kicker">{tariff.subtitle}</p>}
        <p>{tariff.description}</p>
      </div>

      {/* PRICE */}
      {!tariff.isBuilder && (
        <div className={`lk-tariff-price${tariff.isYearOnly && billingPeriod !== '12' && billingPeriod !== 'year' ? ' is-unavailable' : ''}`}>

          <span className="lk-tariff-price__value">
            {formatPrice(priceRaw)}
          </span>

          <span className="lk-tariff-price__period">
            / {periodLabel}
          </span>

        </div>
      )}

      {/* Единый вид для всех карточек, включая Конструктор: там, где с
          бэка есть лимиты — цифры, где нет — текстовые пункты, но теми
          же строками-линейками, без маркеров-точек. */}
      <PlanLimitsList tariff={tariff} />

      <div className="lk-tariff-footer">
        <LkButton
          variant={action.buttonVariant}
          size="md"
          disabled={action.type === 'current'}
          onClick={handleClick}
        >
          {action.label}

          {action.type !== 'current' && (
            <ArrowUpRight size={16} />
          )}
        </LkButton>
      </div>

    </article>
  );
}

/* ================= COMPARE ================= */

function TariffCompare({ tariffs, currentPlan, billingPeriod, navigate }) {
  return (
    <section className="lk-tariff-compare">

      <div className="lk-tariff-compare__head">
        <div>
          <h3>Сравнение тарифов</h3>
          <p>Смотрите различия по ключевым возможностям.</p>
        </div>
      </div>

      <div className="lk-compare-table">

        <div className="lk-compare-row is-head">
          <div className="lk-compare-feature">Возможность</div>

          {tariffs.map((tariff) => (
            <div key={tariff.id} className="lk-compare-plan">
              <strong>{tariff.name}</strong>

              {!tariff.isBuilder && (
                <span>
                  {formatPrice(getTariffPrice(tariff, billingPeriod))}
                </span>
              )}

              {tariff.isYearOnly && <small>только 12 месяцев</small>}
            </div>
          ))}
        </div>

        {(isB2B ? CORPORATE_COMPARE : COMPARE_FEATURES).map((feature) => (
          <div key={feature.id} className="lk-compare-row">
            <div className="lk-compare-feature">{feature.label}</div>

            {tariffs.map((tariff) => {
              const value = feature.getValue(tariff);

              return (
                <div key={tariff.id} className="lk-compare-value">
                  {value === '✓' ? <Check size={16} /> : value}
                </div>
              );
            })}
          </div>
        ))}

        <div className="lk-compare-row is-actions">
          <div />

          {tariffs.map((tariff) => {
            const action = getTariffAction(tariff, currentPlan, billingPeriod);

            return (
              <div key={tariff.id} className="lk-compare-action">
                <LkButton
                  variant={action.buttonVariant}
                  size="sm"
                  disabled={action.type === 'current' || action.type === 'locked'}
                  onClick={() => {
                    if (action.type === 'current' || action.type === 'locked') return;

                    if (action.type === 'builder') {
                      navigate('/subscription/constructor');
                      return;
                    }

                    const period = getEffectivePeriod(tariff, billingPeriod);

                    navigate(`/subscription/checkout?plan=${tariff.id}&period=${period}`);
                  }}
                >
                  {action.label}
                </LkButton>
              </div>
            );
          })}
        </div>

      </div>

    </section>
  );
}

/* ================= ACCESS ================= */

function TariffAccess({ currentPlan, navigate }) {
  return (
    <section className="lk-tariff-access">
      <div className="lk-tariff-access__head">
        <h3>Ограничения и доступ</h3>
        <p>Контроль доступных функций</p>
      </div>
      
<div className="lk-tariff-access__grid">

  {Object.entries(FEATURE_GATES).map(([key, gate]) => {

    const locked = isFeatureLocked(key, currentPlan);
    const recommendedPlan = getRecommendedPlanForFeature(key);
    // Название минимального тарифа, который открывает функцию, — вместо
    // технического «уровня 3», непонятного пользователю.
    const requiredPlanName =
      staticTariffs.find((t) => t.id === recommendedPlan)?.name || null;

    return (
      <div
        key={key}
        className={`lk-tariff-access-item ${locked ? 'is-locked' : 'is-open'}`}
      >

        <div>
          <strong>{gate.label}</strong>

          <span>
            {locked
              ? requiredPlanName
                ? `Доступно на тарифе «${requiredPlanName}»`
                : 'Доступно на старшем тарифе'
              : 'Доступно в вашем тарифе'}
          </span>
        </div>

        {locked && isStaffCabinet() ? (
          /* Расширить доступ сотрудник не может — тариф на всю компанию.
             Вместо кнопки в несуществующую оплату говорим, к кому идти. */
          <span className="lk-tariff-access__status">Спросите у HR</span>
        ) : locked ? (
          <LkButton
            variant="primary"
            size="sm"
            onClick={() =>
              navigate(`/subscription/checkout?plan=${recommendedPlan}&period=year`)
            }
          >
            Улучшить тариф
          </LkButton>
        ) : (
          <span className="lk-tariff-access__status">
            Доступно
          </span>
        )}

      </div>
    );
  })}

</div>
      <p className="lk-tariff-access__note">
        {currentPlan
          ? `Ваш тариф: ${currentPlan.name}`
          : 'Подписка не оформлена'}
      </p>
    </section>
  );
}
function isFeatureLocked(featureKey, currentPlan) {
  const gate = FEATURE_GATES[featureKey];

  if (!gate) return false;
  if (!currentPlan) return true;

  return currentPlan.level < gate.requiredLevel;
}

function getRecommendedPlanForFeature(featureKey) {
  const gate = FEATURE_GATES[featureKey];

  if (!gate) return 'guardian';

  const plan = staticTariffs.find((tariff) => {
    if (tariff.isBuilder) return false;
    return tariff.level >= gate.requiredLevel;
  });

  return plan?.id || 'guardian';
}
/* ================= ACTION ================= */

function getTariffAction(tariff, currentPlan, billingPeriod) {
  if (isB2B && tariff.isYearOnly && billingPeriod && billingPeriod !== '12') {
    return { label: 'Только на 12 месяцев', type: 'locked', buttonVariant: 'ghost' };
  }

  // Сотруднику тариф назначает компания. Частный клиент на этом сайте
  // оплачивает сам, теми же суммами, что на главной.
  if (isStaffCabinet()) {
    if (currentPlan && tariff.id === currentPlan.id) {
      return { label: 'Ваш тариф', type: 'current', buttonVariant: 'ghost' };
    }
    return { label: 'Тариф компании', type: 'locked', buttonVariant: 'ghost' };
  }

  if (!currentPlan) {
    return {
      label: tariff.isBuilder ? 'Собрать тариф' : 'Перейти к оплате',
      type: tariff.isBuilder ? 'builder' : 'default',
      buttonVariant: 'primary',
    };
  }

  // ghost для неактивной кнопки текущего тарифа — она не действие,
  // а состояние, и не должна конкурировать с «Выбрать» рядом.
  if (tariff.id === currentPlan.id) {
    return {
      label: 'Текущий тариф',
      type: 'current',
      buttonVariant: 'ghost',
    };
  }

  if (tariff.isBuilder) {
    return {
      label: 'Собрать тариф',
      type: 'builder',
      buttonVariant: 'primary',
    };
  }

  if (tariff.level > currentPlan.level) {
    return {
      label: 'Перейти к оплате',
      type: 'upgrade',
      buttonVariant: 'primary',
    };
  }

  // secondary, а не ghost: ghost без обводки сливался с фоном карточки
  // и рядом с «Текущий тариф» они выглядели одинаково.
  return {
    label: 'Перейти к оплате',
    type: 'downgrade',
    buttonVariant: 'secondary',
  };
}