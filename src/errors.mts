
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string
  ) {
    super(`HTTP ${status}`);
    this.name = "HttpError";
  }
}

export class CityNotFoundError extends Error {
  constructor(public readonly query: string) {
    super(`Город «${query}» не найден`);
    this.name = "CityNotFoundError";
  }
}

export function describeError(error: unknown): string {
  if (error instanceof CityNotFoundError) {
    return error.message;
  }

  if (error instanceof HttpError) {
    if (error.status === 401) {
      return "API-ключ неверный или ещё не активирован (401)";
    }

    if (error.status === 429) {
      return "Превышен лимит запросов (429)";
    }

    if (error.status >= 500 && error.status <= 599) {
      return "Сервис погоды недоступен (503)";
    }

    return "Запрос отклонён (400)";
  }

  if (error instanceof TypeError) {
    return "Нет соединения с сервисом погоды";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
