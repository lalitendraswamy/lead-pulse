import { Injectable } from '@nestjs/common';
import {
  Actor,
  ActivitySummaryRequest,
  ActivitySummaryResponse,
  InternalHttpClient,
  InternalTokenService,
  LeadAccessDto,
  ServiceName,
} from '../common';

/** lead-service internal API, as used by activity-service. */
@Injectable()
export class LeadClient {
  private readonly http: InternalHttpClient;

  constructor(baseUrl: string, tokens: InternalTokenService) {
    this.http = new InternalHttpClient(ServiceName.LEAD, baseUrl, tokens);
  }

  access(leadId: string, actor: Actor, requestId?: string): Promise<LeadAccessDto> {
    return this.http.get<LeadAccessDto>(`/internal/leads/${leadId}/access`, {
      route: '/internal/leads/:id/access',
      actor,
      requestId,
    });
  }

  recordActivity(
    leadId: string,
    body: ActivitySummaryRequest,
    actor: Actor,
    requestId?: string,
  ): Promise<ActivitySummaryResponse> {
    return this.http.post<ActivitySummaryResponse>(`/internal/leads/${leadId}/activity-summary`, {
      route: '/internal/leads/:id/activity-summary',
      actor,
      requestId,
      body,
    });
  }
}
