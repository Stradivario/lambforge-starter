import { produce } from 'immer';
import { on, reducer } from 'ts-action';

import {
  activityLoaded,
  appInstalled,
  deviceChecked,
  deviceRemoved,
  disablePush,
  enablePush,
  enterProfile,
  failed,
  installApp,
  installOffered,
  preferencesSaved,
  pushDisabled,
  pushEnabled,
  removeDevice,
  sendTest,
  settingsLoaded,
  testSent,
  toggle,
} from './profile-actions';
import { initialProfileState, ProfileState } from './profile-state';

/** Pure: state + action -> state. The browser and the API are effects. */
export const profileReducer = reducer<ProfileState>(
  initialProfileState,

  on(enterProfile, () => initialProfileState),
  on(activityLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.activity = payload;
    }),
  ),
  on(settingsLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.settings = payload;
    }),
  ),
  on(deviceChecked, (s, { payload }) =>
    produce(s, (d) => {
      d.device = payload;
      if (s.busy === 'enable' || s.busy === 'disable') d.busy = '';
    }),
  ),
  on(installOffered, (s, { payload }) =>
    produce(s, (d) => {
      d.canInstall = payload;
    }),
  ),

  // a switch flips at once (optimistic); the API's answer replaces it
  on(toggle, (s, { payload }) =>
    produce(s, (d) => {
      if (!d.settings) return;
      d.settings.preferences = payload.preferences.map((p) => ({
        ...p,
        __typename: 'NotificationPreference' as const,
      }));
      d.busy = 'save';
      d.notice = '';
      d.error = '';
    }),
  ),
  on(preferencesSaved, (s, { payload }) =>
    produce(s, (d) => {
      d.settings = payload;
      d.busy = '';
      d.notice = 'saved';
    }),
  ),

  on(enablePush, (s) =>
    produce(s, (d) => {
      d.busy = 'enable';
      d.notice = '';
      d.error = '';
    }),
  ),
  on(pushEnabled, (s, { payload }) =>
    produce(s, (d) => {
      d.busy = '';
      d.device = 'on';
      d.notice = 'enabled';
      if (d.settings) {
        d.settings.devices = [
          payload,
          ...s.settings!.devices.filter((x) => x.id !== payload.id),
        ];
      }
    }),
  ),
  on(disablePush, (s) =>
    produce(s, (d) => {
      d.busy = 'disable';
      d.notice = '';
      d.error = '';
    }),
  ),
  on(pushDisabled, (s) =>
    produce(s, (d) => {
      d.busy = '';
      d.device = 'off';
      d.notice = 'disabled';
    }),
  ),
  on(removeDevice, (s) =>
    produce(s, (d) => {
      d.busy = 'remove';
      d.error = '';
    }),
  ),
  on(deviceRemoved, (s, { payload }) =>
    produce(s, (d) => {
      d.busy = '';
      if (d.settings) {
        d.settings.devices = s.settings!.devices.filter(
          (x) => x.id !== payload,
        );
      }
    }),
  ),
  on(sendTest, (s) =>
    produce(s, (d) => {
      d.busy = 'test';
      d.notice = '';
      d.error = '';
    }),
  ),
  on(testSent, (s) =>
    produce(s, (d) => {
      d.busy = '';
      d.notice = 'test-sent';
    }),
  ),
  on(installApp, (s) =>
    produce(s, (d) => {
      d.busy = 'install';
    }),
  ),
  on(appInstalled, (s, { payload }) =>
    produce(s, (d) => {
      d.busy = '';
      d.canInstall = !payload && s.canInstall;
      if (payload) d.notice = 'installed';
    }),
  ),
  on(failed, (s, { payload }) =>
    produce(s, (d) => {
      d.busy = '';
      d.error = payload;
    }),
  ),
);
