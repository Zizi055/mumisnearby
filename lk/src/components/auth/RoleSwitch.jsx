import { isB2B } from '../../config/edition';
import { isCorpHost } from '../../config/host';

// ─────────────────────────────────────────────────────────────────────
// Переключатель входа: компания / сотрудник / частный клиент.
//
// Зачем он нужен. Входов на бэке физически два: POST /companies/auth/login
// для юрлица и POST /auth/login для человека. Сотрудник и частный клиент
// ходят в один и тот же, разница только в кабинете: у сотрудника доступ
// оплачивает компания, у частного клиента — тарифы и оплата, как в
// кабинете «Родных голосов», но в цветах этого сайта.
//
// В B2C-редакции переключателя нет вовсе: на rodnyegolosa.ru приходят
// только частные клиенты, и выбор из одного пункта — это шум.
// ─────────────────────────────────────────────────────────────────────

export const ROLES = {
  company: 'company',
  staff: 'staff',
  person: 'person',
};

const ITEMS = [
  { id: ROLES.company, label: 'Компания' },
  { id: ROLES.staff, label: 'Сотрудник' },
  { id: ROLES.person, label: 'Частный клиент' },
];

function loginItems() {
  if (isCorpHost()) return ITEMS.filter((item) => item.id !== ROLES.person);
  return ITEMS;
}

const STORAGE_KEY = 'lk-login-role';

/** Роль из адреса, из прошлого визита или по умолчанию. */
export function resolveInitialRole(searchParams) {
  if (!isB2B) return ROLES.person;

  const items = loginItems();
  const fromUrl = searchParams?.get('role');
  if (fromUrl && items.some((i) => i.id === fromUrl)) return fromUrl;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && items.some((i) => i.id === saved)) return saved;
  } catch {
    // Приватный режим Safari запрещает доступ к localStorage —
    // переключатель должен работать и без памяти.
  }

  return ROLES.company;
}

// Все три входа запоминаем: компания, сотрудник и частный клиент
// одинаково свои на этом домене.
export function rememberRole(role) {
  try {
    if (ITEMS.some((item) => item.id === role)) {
      localStorage.setItem(STORAGE_KEY, role);
    }
  } catch {
    // см. выше
  }
}

export default function RoleSwitch({ value, onChange }) {
  if (!isB2B) return null;

  const items = loginItems();

  return (
    <div
      className={`auth__roles${items.length === 2 ? ' auth__roles--pair' : ''}`}
      role="tablist"
      aria-label="Кто вы"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          className={`auth__role ${value === item.id ? 'is-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
