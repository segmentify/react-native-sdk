import { FireEvent } from '../event-manager/EventManager';
import { apiGetAway } from '../utils/api-getaway';
import * as utils from '../event-manager/utils';

jest.mock('../utils/api-getaway', () => ({
  apiGetAway: { post: jest.fn() },
}));

/**
 * SFY-29442: the backend rejects the whole call for a value it cannot read,
 * and ignores a field whose name it does not know (commons
 * BasketOperationsStepValue; UserOperations.birthDate, dd.MM.yyyy).
 */
const common = {
  userId: 'user-1',
  sessionId: 'session-1',
  lang: 'EN',
  device: 'ios',
  os: 'ios',
};

const basket = (step: string) => ({
  ...common,
  name: 'BASKET_OPERATIONS',
  step,
  productId: 'p1',
  basketId: 'basket-1',
  quantity: 1,
  price: 10,
});

const user = (fields: Record<string, unknown>) => ({
  ...common,
  name: 'USER_OPERATIONS',
  step: 'update',
  email: 'user@example.com',
  ...fields,
});

const sentBody = () => (apiGetAway.post as jest.Mock).mock.calls[0][1];

describe('values the backend only reads in one form', () => {
  beforeEach(() => {
    (apiGetAway.post as jest.Mock).mockReset();
    (apiGetAway.post as jest.Mock).mockResolvedValue({
      data: { statusCode: 'SUCCESS' },
    });
    jest.spyOn(utils, 'getApiKeyWithBaseUrl').mockResolvedValue({
      apiKey: 'test-api-key',
      dataCenterUrl: 'https://segmentify-sdk.test',
    } as any);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('basket step', () => {
    it.each(['add', 'remove', 'clear'])('sends %s as it is', async (step) => {
      await FireEvent({
        type: 'BASKET_OPERATIONS',
        eventPayload: basket(step),
      });

      expect(sentBody().step).toBe(step);
    });

    it('puts a step in another case or with spaces right', async () => {
      await FireEvent({
        type: 'BASKET_OPERATIONS',
        eventPayload: basket(' ADD '),
      });

      expect(sentBody().step).toBe('add');
    });

    it('does not send an event with an unknown step', async () => {
      await expect(
        FireEvent({
          type: 'BASKET_OPERATIONS',
          eventPayload: basket('wishlist'),
        })
      ).rejects.toThrow('step must be add, remove or clear');

      expect(apiGetAway.post).not.toHaveBeenCalled();
    });
  });

  describe('birth date', () => {
    it('is sent under the name the backend reads', async () => {
      await FireEvent({
        type: 'USER_OPERATIONS',
        eventPayload: user({ birthdate: '17.05.1990' }),
      });

      expect(sentBody().birthDate).toBe('17.05.1990');
      expect(sentBody()).not.toHaveProperty('birthdate');
    });

    it('is converted from an ISO date', async () => {
      await FireEvent({
        type: 'USER_OPERATIONS',
        eventPayload: user({ birthdate: '1990-05-17' }),
      });

      expect(sentBody().birthDate).toBe('17.05.1990');
    });

    it.each([
      '31.02.1990',
      '1990-02-31',
      '17/05/1990',
      '05.17.1990',
      '17.5.90',
      'yesterday',
      '01.01.0000',
    ])('leaves out %s and still sends the event', async (birthdate) => {
      await FireEvent({
        type: 'USER_OPERATIONS',
        eventPayload: user({ birthdate }),
      });

      expect(sentBody()).not.toHaveProperty('birthDate');
      expect(sentBody()).not.toHaveProperty('birthdate');
      expect(sentBody().email).toBe('user@example.com');
    });

    it('does not write an unreadable birth date to the console', async () => {
      await FireEvent({
        type: 'USER_OPERATIONS',
        eventPayload: user({ birthdate: '17/05/1990' }),
      });

      const lines = (console.warn as jest.Mock).mock.calls.map(String);
      expect(lines.some((line) => line.includes('birthDate'))).toBe(true);
      expect(lines.some((line) => line.includes('17/05/1990'))).toBe(false);
    });

    it('leaves a user event without a birth date as it is', async () => {
      await FireEvent({ type: 'USER_OPERATIONS', eventPayload: user({}) });

      expect(sentBody()).not.toHaveProperty('birthDate');
      expect(sentBody().email).toBe('user@example.com');
    });
  });
});
