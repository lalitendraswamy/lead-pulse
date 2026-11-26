import { Injectable } from '@nestjs/common';
import {
  Actor,
  InternalHttpClient,
  InternalTokenService,
  InternalUserDto,
  LeadEvent,
  ServiceName,
} from '../common';

/** identity-service internal API, as used by lead-service. */
@Injectable()
export class IdentityClient {
  private readonly http: InternalHttpClient;

  constructor(baseUrl: string, tokens: InternalTokenService) {
    this.http = new InternalHttpClient(ServiceName.IDENTITY, baseUrl, tokens);
  }

  findUsers(ids: string[], actor: Actor, requestId?: string): Promise<InternalUserDto[]> {
    return this.http.get<InternalUserDto[]>('/internal/users', {
      route: '/internal/users',
      actor,
      requestId,
      query: { ids: ids.join(',') },
    });
  }
}

/** activity-service internal API, used only by the outbox dispatcher. */
@Injectable()
export class ActivityClient {
  private readonly http: InternalHttpClient;

  constructor(baseUrl: string, tokens: InternalTokenService) {
    // Deliveries are retried by the outbox itself, so the client does not retry.
    this.http = new InternalHttpClient(ServiceName.ACTIVITY, baseUrl, tokens, 3000, 0);
  }

  deliver(event: LeadEvent): Promise<unknown> {
    return this.http.post('/internal/events', { route: '/internal/events', body: event });
  }
}
