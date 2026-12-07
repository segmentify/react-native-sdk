/**
 * Values the backend only reads in one form. A value in any other form makes
 * it reject the whole call, so every event in that call is lost; a field
 * under a name it does not know is ignored (SFY-29151, SFY-29442).
 */

/** commons BasketOperationsStepValue. */
const BASKET_STEPS = ['add', 'remove', 'clear'];

/** The basket step as the backend knows it, or undefined when it is not one. */
export const basketStep = (raw: unknown): string | undefined => {
  const step = typeof raw === 'string' ? raw.trim().toLowerCase() : undefined;
  return step !== undefined && BASKET_STEPS.includes(step) ? step : undefined;
};

/** False for a day that does not exist, such as 31 February or any day of year 0. */
const isRealDate = (year: number, month: number, day: number): boolean => {
  if (year < 1) {
    return false;
  }
  const date = new Date(Date.UTC(2000, month - 1, day));
  // setUTCFullYear: Date.UTC reads years 0 to 99 as 1900 to 1999.
  date.setUTCFullYear(year);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

/**
 * The birth date as dd.MM.yyyy, or undefined when it is not a date the SDK
 * can read. ISO dates (yyyy-MM-dd) are converted, because they cannot be
 * mistaken for another date.
 */
export const birthDate = (raw: unknown): string | undefined => {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const value = raw.trim();
  const backend = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (backend) {
    const [, day, month, year] = backend;
    return isRealDate(Number(year), Number(month), Number(day))
      ? value
      : undefined;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) {
    const [, year, month, day] = iso;
    return isRealDate(Number(year), Number(month), Number(day))
      ? `${day}.${month}.${year}`
      : undefined;
  }
  return undefined;
};

/**
 * The event as it is sent. Throws for an event the backend would reject as a
 * whole and that the SDK cannot put right.
 */
export const toBackendPayload = (eventPayload: any): any => {
  switch (eventPayload?.name) {
    case 'CHECKOUT':
      // Apps written for earlier versions pass 'customer' (SFY-29151).
      return eventPayload.step === 'customer'
        ? { ...eventPayload, step: 'customer-info' }
        : eventPayload;
    case 'BASKET_OPERATIONS': {
      const step = basketStep(eventPayload.step);
      if (step === undefined) {
        throw new Error(
          'step must be add, remove or clear for BASKET_OPERATIONS event'
        );
      }
      return { ...eventPayload, step };
    }
    case 'USER_OPERATIONS': {
      // The SDK's type calls the field `birthdate`; the backend reads `birthDate`.
      const { birthdate, birthDate: given, ...rest } = eventPayload;
      const raw = given ?? birthdate;
      if (raw === undefined || raw === null || raw === '') {
        return rest;
      }
      const value = birthDate(raw);
      if (value === undefined) {
        // The value itself is not logged: it is the user's birth date.
        console.warn(
          'Segmentify: birthDate left out of the user event: expected dd.MM.yyyy or yyyy-MM-dd'
        );
        return rest;
      }
      return { ...rest, birthDate: value };
    }
    default:
      return eventPayload;
  }
};
