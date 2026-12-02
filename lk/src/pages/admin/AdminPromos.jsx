import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Loader2, Ticket } from 'lucide-react';
import { createPromoCode, listPromoCodes } from '../../api/admin.service';

// Выпуск и список скидочных промокодов — /admin/promo-codes.
// Код даёт процент на одну оплату любого тарифа. Подписку он не включает.
// valid_days — сколько суток с выпуска код можно ввести.
// max_activations — сколько раз его можно применить суммарно.

const PAGE_SIZE = 20;

const STATUS_LABEL = {
  active: 'Действует',
  exhausted: 'Исчерпан',
  expired: 'Истёк',
};

function formatDay(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString('ru-RU');
}

const FILTERS = [
  { id: 'all', label: 'Все' },
  { id: 'not_activated', label: 'Ещё не применяли' },
  { id: 'activated', label: 'Уже применяли' },
];

export default function AdminPromos() {
  const [discountPercent, setDiscountPercent] = useState('20');
  const [validDays, setValidDays] = useState('14');
  const [maxActivations, setMaxActivations] = useState('1000');

  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [issued, setIssued] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [list, setList] = useState({ items: [], total: 0, activatedCount: 0 });
  const [listState, setListState] = useState('loading');
  const [listError, setListError] = useState('');

  const load = async (nextPage = page, nextFilter = filter) => {
    setListState('loading');
    setListError('');
    try {
      const activated = nextFilter === 'activated'
        ? true
        : nextFilter === 'not_activated'
          ? false
          : null;
      const data = await listPromoCodes({
        activated,
        skip: (nextPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      setList(data);
      setListState('ready');
    } catch (err) {
      setListError(err.message || 'Не удалось загрузить промокоды');
      setListState('error');
    }
  };

  useEffect(() => {
    load(1, 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalPages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));

  const changeFilter = (id) => {
    setFilter(id);
    setPage(1);
    load(1, id);
  };

  const changePage = (next) => {
    setPage(next);
    load(next, filter);
  };

  const copyCode = async (id, code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const percent = Number(discountPercent);
    const days = Number(validDays);
    const limit = Number(maxActivations);

    if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
      setError('Скидка — целое число процентов от 1 до 100.');
      setStatus('error');
      return;
    }

    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      setError('Срок действия — целое число дней от 1 до 3650.');
      setStatus('error');
      return;
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 1000000) {
      setError('Число применений — целое число от 1 до 1 000 000.');
      setStatus('error');
      return;
    }

    setStatus('loading');
    setError('');

    try {
      const created = await createPromoCode({
        discountPercent: percent,
        validDays: days,
        maxActivations: limit,
      });
      setIssued({
        code: created?.code ?? '',
        percent: created?.conditions?.discount_percent ?? percent,
        until: formatDay(created?.conditions?.valid_until),
        limit: created?.conditions?.max_activations ?? limit,
      });
      setStatus('success');
      setFilter('all');
      setPage(1);
      load(1, 'all');
    } catch (err) {
      setError(err.message || 'Не удалось выпустить промокод');
      setStatus('error');
    }
  };

  return (
    <div className="lk-admin">
      <header className="lk-admin__head">
        <div>
          <span className="lk-admin__eyebrow">Админ-панель</span>
          <h1>Промокоды</h1>
        </div>
      </header>

      <div className="lk-admin-detail">
        <h2 className="lk-admin-detail__title">Выпустить промокод</h2>

        <p className="lk-admin-detail__hint">
          Код даёт скидку в процентах на одну оплату любого тарифа.
          Подписка включается только после успешного платежа.
        </p>

        <form className="lk-admin-form" onSubmit={handleSubmit}>
          <label className="lk-admin-login__field">
            <span>Скидка, %</span>
            <input
              type="number"
              min="1"
              max="100"
              required
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
            />
          </label>

          <label className="lk-admin-login__field">
            <span>Дней действует</span>
            <input
              type="number"
              min="1"
              max="3650"
              required
              value={validDays}
              onChange={(e) => setValidDays(e.target.value)}
            />
          </label>

          <label className="lk-admin-login__field">
            <span>Сколько раз можно применить</span>
            <input
              type="number"
              min="1"
              max="1000000"
              required
              value={maxActivations}
              onChange={(e) => setMaxActivations(e.target.value)}
            />
          </label>

          <p className="lk-admin-detail__hint lk-admin-form__full">
            Для кода, который увидят многие, поставьте большой лимит.
            Один человек может применить публичный код к нескольким своим оплатам,
            пока общий лимит не кончится. Счётчик растёт только после успешной оплаты.
          </p>

          {status === 'error' && (
            <div className="lk-admin-login__error lk-admin-form__full">{error}</div>
          )}

          {status === 'success' && issued?.code && (
            <div className="lk-admin-login__success lk-admin-form__full">
              Код <strong>{issued.code}</strong> — скидка {issued.percent}% до {issued.until}.
              Применить можно {issued.limit} раз.
              <button
                type="button"
                className="lk-admin-table__action"
                style={{ marginLeft: 12 }}
                onClick={() => copyCode('issued', issued.code)}
              >
                <Copy size={14} />
                {copiedId === 'issued' ? 'Скопирован' : 'Скопировать'}
              </button>
            </div>
          )}

          <div className="lk-admin-form__actions">
            <button type="submit" disabled={status === 'loading'}>
              <Ticket size={15} />
              {status === 'loading' ? 'Выпускаем…' : 'Выпустить код'}
            </button>
          </div>
        </form>
      </div>

      <div className="lk-admin-detail">
        <h2 className="lk-admin-detail__title">
          Выпущенные
          {listState === 'ready' ? ` (${list.total})` : ''}
        </h2>

        {listState === 'ready' && (
          <p className="lk-admin-detail__hint">
            Успешных применений по всем кодам: {list.activatedCount}.
          </p>
        )}

        <div className="lk-admin-list__filters">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`lk-admin-filter ${filter === item.id ? 'is-active' : ''}`}
              onClick={() => changeFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {listState === 'loading' && (
          <p className="lk-admin-detail__hint">
            <Loader2 size={14} className="lk-spin" /> Загружаем список…
          </p>
        )}

        {listState === 'error' && (
          <div className="lk-admin-login__error">{listError}</div>
        )}

        {listState === 'ready' && list.items.length === 0 && (
          <p className="lk-admin-detail__hint">Промокодов в этом списке нет.</p>
        )}

        {listState === 'ready' && list.items.length > 0 && (
          <div className="lk-admin-table lk-admin-table--promos">
            <div className="lk-admin-table__row lk-admin-table__row--head">
              <span>Код</span>
              <span>Статус</span>
              <span>Скидка</span>
              <span>Ввести до</span>
              <span>Применений</span>
            </div>

            {list.items.map((item) => {
              const conditions = item.conditions ?? {};
              const used = conditions.activated_count ?? 0;
              const limit = conditions.max_activations;
              return (
                <div className="lk-admin-table__row" key={item.id}>
                  <span className="lk-admin-table__name">
                    {item.code}
                    <button
                      type="button"
                      className="lk-admin-table__action"
                      onClick={() => copyCode(item.id, item.code)}
                    >
                      <Copy size={13} />
                      {copiedId === item.id ? 'Ок' : 'Копировать'}
                    </button>
                  </span>
                  <span>{STATUS_LABEL[item.status] || item.status || '—'}</span>
                  <span>{conditions.discount_percent != null ? `${conditions.discount_percent}%` : '—'}</span>
                  <span>{formatDay(conditions.valid_until)}</span>
                  <span>{limit != null ? `${used} из ${limit}` : used}</span>
                </div>
              );
            })}
          </div>
        )}

        {listState === 'ready' && list.total > PAGE_SIZE && (
          <div className="lk-admin-pager">
            <button
              type="button"
              className="lk-carousel-nav__btn"
              onClick={() => changePage(Math.max(1, page - 1))}
              disabled={page <= 1}
              aria-label="Предыдущая страница"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="lk-admin-pager__counter">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              className="lk-carousel-nav__btn"
              onClick={() => changePage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              aria-label="Следующая страница"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
