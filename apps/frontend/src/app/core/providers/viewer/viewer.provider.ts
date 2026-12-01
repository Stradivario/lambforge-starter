import { Injectable } from '@rxdi/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { BaseGraphqlService, noRetry } from '@core/base';
import type { IViewer } from '@introspection/index';

/** Who the API says we are - the role decides what the UI offers. */
@Injectable()
export class ViewerProvider extends BaseGraphqlService {
  /** Always asks the network (a new sign-in changes the answer). */
  viewer(): Observable<IViewer> {
    return this.query(
      { query: 'viewer.query.graphql', fetchPolicy: 'no-cache' },
      false,
      noRetry(),
    ).pipe(map(({ data }) => data.viewer));
  }
}
