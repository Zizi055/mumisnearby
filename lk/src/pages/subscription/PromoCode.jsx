import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import LkButton from '../../components/ui/LkButton';
import LkInput from '../../components/ui/LkInput';
import { lookupPromoCode } from '../../api/promo.service';
import { isStaffCabinet } from '../../config/cabinetMode';

export const PROMO_STORAGE_KEY = 'lk-promo-code';

// Вход по ссылке вида #/promo?code=XXXX. Без сессии уводим на вход
// и возвращаем сюда. Сотруднику компании промокод не нужен: тариф
// оплачивает компания.
export function PromoEntry() {
  const [params] = useSearchParams();
  const code = params.get('code');
  const target = code
    ? `/subscription/promo?code=${encodeURIComponent(code)}`
    : '/subscription/promo';

  if (isStaffCabinet()) {
    return <Navigate to="/dashboard/progress" replace />;
  }

  if (!localStorage.getItem('token')) {
    return <Navigate to={`/auth?redirect=${encodeURIComponent(target)}`} replace />;
  }

  return <Navigate to={target} replace />;
}

function formatDay(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString('ru-RU');
}

export default function PromoCode() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = code.trim();
    if (!clean) {
      setError('Введите промокод.');
      setStatus('error');
      return;
    }

    setStatus('loading');
    setError('');

    try {
      const data = await lookupPromoCode(clean);
      setResult(data);
      if (data?.code) {
        sessionStorage.setItem(PROMO_STORAGE_KEY, data.code);
      }
      setStatus('success');
    } catch (err) {
      setResult(null);
      setError(err.message || 'Не удалось проверить промокод');
      setStatus('error');
    }
  };

  const until = formatDay(result?.valid_until);

  return (
    <section className="lk-bonus">
      <div className="lk-bonus__head">
        <div>
          <h2 className="lk-title">Промокод</h2>
          <p className="lk-text">
            Код даёт скидку на одну оплату любого тарифа. Подписка включается после платежа.
          </p>
        </div>
      </div>

      <form className="lk-promo-form" onSubmit={handleSubmit}>
        <LkInput
          label="Код"
          name="promo"
          value={code}
          autoComplete="off"
          placeholder="Вставьте код"
          disabled={status === 'loading'}
          error={status === 'error' ? error : ''}
          onChange={(e) => {
            setCode(e.target.value);
            if (status !== 'idle') {
              setStatus('idle');
              setResult(null);
            }
          }}
        />

        {status === 'success' && result && (
          <p className="lk-promo-form__ok">
            Скидка {result.discount_percent}% на одну оплату
            {until ? `, ввести можно до ${until}` : ''}.
            {result.activations_left != null ? ` Осталось применений: ${result.activations_left}.` : ''}
          </p>
        )}

        <LkButton
          type="submit"
          variant="primary"
          loading={status === 'loading'}
        >
          <Ticket size={16} />
          Проверить
        </LkButton>

        {status === 'success' && (
          <LkButton
            type="button"
            variant="secondary"
            onClick={() => navigate('/subscription/tariff')}
          >
            Перейти к тарифам
          </LkButton>
        )}
      </form>
    </section>
  );
}
