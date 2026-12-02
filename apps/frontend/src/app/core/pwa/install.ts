import { BehaviorSubject, defer, fromEvent, merge, Observable, of } from 'rxjs';
import { map, startWith } from 'rxjs/operators';

/** Chrome / Edge / Android: the event that lets the app offer "Install". */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const deferred$ = new BehaviorSubject<InstallPromptEvent | null>(null);

// Captured as early as possible: the browser fires it once, at load.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred$.next(e as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => deferred$.next(null));
}

/** Running as the installed app (its own window, not a browser tab). */
export const isInstalled = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true);

/** iPhone / iPad: installing is "Share -> Add to Home Screen", by hand. */
export const isIos = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !isInstalled();

/** Whether this browser offers installing right now. */
export const canInstall$: Observable<boolean> = merge(
  deferred$,
  typeof window === 'undefined'
    ? of(null)
    : fromEvent(window, 'appinstalled').pipe(map(() => null)),
).pipe(
  map((e) => !!e && !isInstalled()),
  startWith(!!deferred$.value && !isInstalled()),
);

/** Shows the browser's install dialog; answers whether it was accepted. */
export const install = (): Observable<boolean> =>
  defer(() => {
    const e = deferred$.value;
    if (!e) return of(false);
    return defer(() => e.prompt().then(() => e.userChoice)).pipe(
      map((choice) => {
        deferred$.next(null);
        return choice.outcome === 'accepted';
      }),
    );
  });
