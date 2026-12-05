/**
 * Firebase web config of the accounts project. These values are public by
 * design (they ship in every web bundle).
 *
 * Default: the Lambforge platform's accounts project, so a Lambforge login
 * works out of the box. Your own project: set FIREBASE_API_KEY,
 * FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID and FIREBASE_APP_ID when building
 * (Parcel inlines process.env) AND the same FIREBASE_PROJECT_ID in the
 * `environment` secret the lambdas that verify tokens read.
 */
export const FIREBASE_CONFIG = {
  apiKey:
    process.env.FIREBASE_API_KEY || 'AIzaSyCMakkFDsMzImECr91_iPeM5LQmWvQ30ok',
  authDomain:
    process.env.FIREBASE_AUTH_DOMAIN || 'graphql-server-2ea53.firebaseapp.com',
  projectId: process.env.FIREBASE_PROJECT_ID || 'graphql-server-2ea53',
  appId: process.env.FIREBASE_APP_ID || '1:1023512172807:web:715dec1d8c695a55',
};
