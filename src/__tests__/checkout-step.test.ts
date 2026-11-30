import { CHECKOUT_STEPS } from '../types/enums/SegmentifyEventSteps.enum';
import { FireEvent } from '../event-manager/EventManager';
import { apiGetAway } from '../utils/api-getaway';
import * as utils from '../event-manager/utils';

jest.mock('../utils/api-getaway', () => ({
  apiGetAway: { post: jest.fn() },
}));

/**
 * SFY-29151: commons CheckoutStepValue only knows these values. Any other
 * step makes gandalf reject the whole call with NO_EVENT.
 */
const BACKEND_STEPS = [
  'view-basket',
  'customer-info',
  'payment-info',
  'purchase',
  'offline-purchase',
];

const checkout = (step: string) => ({
  name: 'CHECKOUT',
  userId: 'user-1',
  sessionId: 'session-1',
  lang: 'EN',
  device: 'ios',
  os: 'ios',
  totalPrice: 10,
  basketId: 'basket-1',
  step,
});

describe('checkout steps', () => {
  beforeEach(() => {
    (apiGetAway.post as jest.Mock).mockReset();
    (apiGetAway.post as jest.Mock).mockResolvedValue({
      data: { statusCode: 'SUCCESS' },
    });
    jest.spyOn(utils, 'getApiKeyWithBaseUrl').mockResolvedValue({
      apiKey: 'test-api-key',
      dataCenterUrl: 'https://segmentify-sdk.test',
    } as any);
  });

  it('every step the SDK offers is one the backend knows', () => {
    const offered = Object.values(CHECKOUT_STEPS);

    expect(offered.filter((step) => !BACKEND_STEPS.includes(step))).toEqual([]);
  });

  it('sends the customer step as customer-info', async () => {
    await FireEvent({
      type: 'CHECKOUT',
      eventPayload: checkout(CHECKOUT_STEPS.CUSTOMER),
    });

    const body = (apiGetAway.post as jest.Mock).mock.calls[0][1];
    expect(body.step).toBe('customer-info');
  });

  it('still accepts customer from apps written for earlier versions', async () => {
    await FireEvent({ type: 'CHECKOUT', eventPayload: checkout('customer') });

    const body = (apiGetAway.post as jest.Mock).mock.calls[0][1];
    expect(body.step).toBe('customer-info');
  });
});
