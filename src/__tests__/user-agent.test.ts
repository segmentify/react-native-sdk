import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import { Platform } from 'react-native';

import { SDK_VERSION } from '../constants';
import { apiGetAway } from '../utils/api-getaway';
import { buildUserAgent, getUserAgent } from '../utils/user-agent';

import { providerConfig } from './__mocks__/segmentify-provider.config';

const { version } = require('../../package.json');

describe('SDK_VERSION', () => {
  it('equals the version in package.json', () => {
    expect(SDK_VERSION).toEqual(version);
  });
});

describe('buildUserAgent', () => {
  it('names the SDK, the operating system and the model', () => {
    expect(
      buildUserAgent({
        sdkVersion: '0.9.0',
        platform: 'android',
        osVersion: '13',
        model: 'SM-S918B',
      })
    ).toEqual('SegmentifySDK/0.9.0 (react-native; Android 13; SM-S918B)');
  });

  it('leaves the model out when it is not known', () => {
    expect(
      buildUserAgent({
        sdkVersion: '0.9.0',
        platform: 'ios',
        osVersion: '17.4',
      })
    ).toEqual('SegmentifySDK/0.9.0 (react-native; iOS 17.4)');
  });

  it('accepts a numeric version', () => {
    expect(
      buildUserAgent({
        sdkVersion: '0.9.0',
        platform: 'android',
        osVersion: 34,
      })
    ).toEqual('SegmentifySDK/0.9.0 (react-native; Android 34)');
  });

  it('sends "unknown" when the version is missing', () => {
    expect(
      buildUserAgent({ sdkVersion: '', platform: 'ios', osVersion: null })
    ).toEqual('SegmentifySDK/unknown (react-native; iOS unknown)');
  });

  it('removes characters that would break the format', () => {
    const header = buildUserAgent({
      sdkVersion: '0.9.0 beta',
      platform: 'android',
      osVersion: '14 (U)',
      model: 'Galaxy;S24 Ayşe\n',
    });

    expect(header).toEqual(
      'SegmentifySDK/0.9.0_beta (react-native; Android 14_U; GalaxyS24 Aye)'
    );
  });

  it('turns spaces inside a version into underscores', () => {
    expect(
      buildUserAgent({
        sdkVersion: '0.9.0 rc 1',
        platform: 'ios',
        osVersion: '14 15',
        model: 'iPhone15,2',
      })
    ).toEqual('SegmentifySDK/0.9.0_rc_1 (react-native; iOS 14_15; iPhone15,2)');
  });

  it('caps the model at 50 and the OS version at 16 characters', () => {
    expect(
      buildUserAgent({
        sdkVersion: '0.9.0',
        platform: 'android',
        osVersion: '12345678901234567890',
        model: 'M'.repeat(60),
      })
    ).toEqual(
      `SegmentifySDK/0.9.0 (react-native; Android 1234567890123456; ${'M'.repeat(
        50
      )})`
    );
  });

  it('returns undefined on other platforms', () => {
    expect(
      buildUserAgent({ sdkVersion: '0.9.0', platform: 'web', osVersion: '1' })
    ).toBeUndefined();
  });
});

describe('getUserAgent', () => {
  it('describes this SDK on this device', () => {
    expect(getUserAgent()).toMatch(
      new RegExp(
        `^SegmentifySDK/${SDK_VERSION.replace(/\./g, '\\.')} ` +
          '\\(react-native; (iOS|Android) [^;() ]+(; [^;()]+)?\\)$'
      )
    );
  });

  describe('on Android', () => {
    const os = Object.getOwnPropertyDescriptor(Platform, 'OS');
    const constants = Object.getOwnPropertyDescriptor(Platform, 'constants');

    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        get: () => 'android',
      });
      Object.defineProperty(Platform, 'constants', {
        configurable: true,
        get: () => ({ Release: '14', Model: 'Pixel 8' }),
      });
    });

    afterEach(() => {
      Object.defineProperty(Platform, 'OS', os!);
      Object.defineProperty(Platform, 'constants', constants!);
    });

    it('names the Android release and the model', () => {
      expect(getUserAgent()).toEqual(
        `SegmentifySDK/${SDK_VERSION} (react-native; Android 14; Pixel 8)`
      );
    });
  });
});

describe('apiGetAway', () => {
  it('sends the User-Agent header with every request', async () => {
    mockAsyncStorage.setItem('config', JSON.stringify(providerConfig.config));
    let sent: Record<string, unknown> = {};

    await apiGetAway.get('https://segmentify-sdk.test/ping', {
      adapter: async (config) => {
        sent = { ...config.headers };
        return {
          data: { statusCode: 'SUCCESS' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      },
    });

    expect(sent['User-Agent']).toEqual(getUserAgent());
    expect(sent['User-Agent']).toBeDefined();
  });
});
