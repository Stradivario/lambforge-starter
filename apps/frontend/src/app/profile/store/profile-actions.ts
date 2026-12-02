import { action, payload } from 'ts-action';

import type { PushState } from '@core/pwa';
import type {
  IActivity,
  INotificationPreference,
  INotificationSettings,
  IPushDevice,
} from '@introspection/index';

import type { Channel } from './profile-state';

/** The profile page was opened. */
export const enterProfile = action('[profile] enter');
export const settingsLoaded = action(
  '[profile] settings loaded',
  payload<INotificationSettings>(),
);
export const deviceChecked = action('[profile] device', payload<PushState>());
/** The person's own audit trail (account `activity`). */
export const activityLoaded = action(
  '[profile] activity',
  payload<IActivity[]>(),
);
export const installOffered = action(
  '[profile] can install',
  payload<boolean>(),
);

/**
 * Flip one category's e-mail or push. Carries the whole new list (built
 * with `flipped` from what is shown): the reducer shows it, the effect
 * saves it - neither depends on the other's timing.
 */
export const toggle = action(
  '[profile] toggle',
  payload<{
    category: INotificationPreference['category'];
    channel: Channel;
    preferences: Omit<INotificationPreference, '__typename'>[];
  }>(),
);
export const preferencesSaved = action(
  '[profile] preferences saved',
  payload<INotificationSettings>(),
);

/** "Allow on this device" - asks the browser (a click, never by itself). */
export const enablePush = action('[profile] enable push');
export const pushEnabled = action(
  '[profile] push enabled',
  payload<IPushDevice>(),
);
/** "Turn off on this device". */
export const disablePush = action('[profile] disable push');
export const pushDisabled = action(
  '[profile] push disabled',
  payload<string | null>(),
);
/** "Remove" one device from the list. */
export const removeDevice = action(
  '[profile] remove device',
  payload<string>(),
);
export const deviceRemoved = action(
  '[profile] device removed',
  payload<string>(),
);

export const sendTest = action('[profile] send test');
export const testSent = action('[profile] test sent');

export const installApp = action('[profile] install');
export const appInstalled = action('[profile] installed', payload<boolean>());

/** A request failed (the message is shown as is). */
export const failed = action('[profile] failed', payload<string>());

export type ProfileAction = ReturnType<
  | typeof enterProfile
  | typeof settingsLoaded
  | typeof activityLoaded
  | typeof deviceChecked
  | typeof installOffered
  | typeof toggle
  | typeof preferencesSaved
  | typeof enablePush
  | typeof pushEnabled
  | typeof disablePush
  | typeof pushDisabled
  | typeof removeDevice
  | typeof deviceRemoved
  | typeof sendTest
  | typeof testSent
  | typeof installApp
  | typeof appInstalled
  | typeof failed
>;
