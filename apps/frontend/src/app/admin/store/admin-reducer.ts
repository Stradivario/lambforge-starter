import { initialValues } from '@starter/shared';
import { produce } from 'immer';
import { on, reducer } from 'ts-action';

import { defOf } from '@core/forms';

import {
  activityLoaded,
  announce,
  announced,
  announceLoaded,
  announceProblems,
  enterAdmin,
  eventRedelivered,
  eventsLoaded,
  failed,
  openTab,
  overviewLoaded,
  redeliver,
  setAnnounceDraft,
  setEventStatus,
  setSearch,
  usersLoaded,
} from './admin-actions';
import { AdminState, initialAdminState } from './admin-state';

/** Pure: state + action -> state. */
export const adminReducer = reducer<AdminState>(
  initialAdminState,
  on(enterAdmin, (s) =>
    produce(s, (d) => {
      d.loading = true;
      d.error = '';
    }),
  ),
  on(openTab, (s, { payload }) =>
    produce(s, (d) => {
      d.tab = payload;
      d.search = '';
      d.loading = true;
      d.sent = null;
      d.error = '';
    }),
  ),
  on(setSearch, (s, { payload }) =>
    produce(s, (d) => {
      d.search = payload;
      d.loading = true;
    }),
  ),
  on(setEventStatus, (s, { payload }) =>
    produce(s, (d) => {
      d.eventStatus = payload;
      d.loading = true;
    }),
  ),
  on(redeliver, (s) =>
    produce(s, (d) => {
      d.loading = true;
    }),
  ),
  on(overviewLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.overview = payload;
      d.loading = false;
    }),
  ),
  on(usersLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.users = payload;
      d.loading = false;
    }),
  ),
  on(eventsLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.events = payload;
      d.loading = false;
    }),
  ),
  on(eventRedelivered, (s, { payload }) =>
    produce(s, (d) => {
      d.loading = false;
      d.events = (s.events ?? []).map((e) =>
        e.id === payload.id ? payload : e,
      );
    }),
  ),
  on(activityLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.activity = payload;
      d.loading = false;
    }),
  ),
  on(announceLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.loading = false;
      d.users = payload.users;
      // a fresh form keeps what was typed before (switching tabs)
      if (!s.form && payload.form) d.draft = initialValues(defOf(payload.form));
      d.form = payload.form;
    }),
  ),
  on(setAnnounceDraft, (s, { payload }) =>
    produce(s, (d) => {
      Object.assign(d.draft, payload);
      for (const name of Object.keys(payload)) delete d.problems[name];
      d.sent = null;
    }),
  ),
  on(announce, (s) =>
    produce(s, (d) => {
      d.loading = true;
      d.error = '';
    }),
  ),
  on(announceProblems, (s, { payload }) =>
    produce(s, (d) => {
      d.loading = false;
      d.problems = payload;
    }),
  ),
  on(announced, (s, { payload }) =>
    produce(s, (d) => {
      d.loading = false;
      d.sent = payload;
      d.draft = s.form ? initialValues(defOf(s.form)) : {};
    }),
  ),
  on(failed, (s, { payload }) =>
    produce(s, (d) => {
      d.loading = false;
      d.error = payload;
    }),
  ),
);
