import type { PushState } from '@core/pwa';
import type {
  IActivity,
  INotificationPreference,
  INotificationSettings,
} from '@introspection/index';

export type Channel = 'email' | 'push';

/**
 * The profile feature - one store (`ProfileStore`): the person's own
 * notification settings (per category: e-mail / push), THIS device's push,
 * the other devices, the install button, and their own audit trail.
 */
export interface ProfileState {
  /** null = not loaded yet. */
  settings: INotificationSettings | null;
  /** The person's own audit trail, newest first (null = not loaded yet). */
  activity: IActivity[] | null;
  /** This browser: can it get push, and does it? */
  device: PushState | 'checking';
  /** The browser offers installing the app right now. */
  canInstall: boolean;
  /** What is being done ('' = nothing): disables its button. */
  busy: '' | 'enable' | 'disable' | 'test' | 'save' | 'install' | 'remove';
  notice: '' | 'enabled' | 'disabled' | 'test-sent' | 'saved' | 'installed';
  error: string;
}

export const initialProfileState: ProfileState = {
  settings: null,
  activity: null,
  device: 'checking',
  canInstall: false,
  busy: '',
  notice: '',
  error: '',
};

/** The preferences with one switch flipped - what is sent to the API. */
export const flipped = (
  preferences: readonly INotificationPreference[],
  category: INotificationPreference['category'],
  channel: Channel,
): {
  category: INotificationPreference['category'];
  email: boolean;
  push: boolean;
}[] =>
  preferences.map((p) => ({
    category: p.category,
    email: p.category === category && channel === 'email' ? !p.email : p.email,
    push: p.category === category && channel === 'push' ? !p.push : p.push,
  }));
