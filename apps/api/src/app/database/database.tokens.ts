import { InjectionToken } from '@gapi/core';
import type { Db } from 'mongodb';

import type { Persistence } from '@app/app.constants';

export interface DatabaseConfig {
  uri: string;
  /**
   * `mongo`: connect at startup - the app does not start without it.
   * `memory`: no connection; the token resolves to null and repositories
   * keep their data in the process.
   */
  persistence: Persistence;
}

/**
 * The connected MongoDB database, or null with in-memory persistence.
 * Tokens live apart from the module file: a service that injects the token
 * would otherwise import the module, which imports the services (a cycle).
 */
export const Database = new InjectionToken<Db | null>('database');
export type Database = Db | null;
