// Корпоративный поддомен: лендинг, компания и сотрудник.
// Регистрация частного клиента здесь не нужна — она остаётся
// на rodnoygolos.ru.
export function isCorpHost() {
  return typeof window !== 'undefined'
    && window.location.hostname === 'corp.rodnoygolos.ru';
}
