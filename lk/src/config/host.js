// Корпоративный поддомен: лендинг, компания и сотрудник.
// Регистрация частного клиента здесь не нужна — она остаётся
// на rodnoygolos.ru.
const CORP_HOSTS = new Set([
  'corp.rodnoygolos.ru',
  'www.corp.rodnoygolos.ru',
]);

export function isCorpHost() {
  return typeof window !== 'undefined'
    && CORP_HOSTS.has(window.location.hostname);
}
