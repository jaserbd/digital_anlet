import type { OrganizationGapDto, OrganizationTargetsDto, ResponseGapDto, UpdateTargetsDto } from '@anlet/shared';
import { apiClient } from './client';

// Target levels and gap (PRE_CONSULTANT_PLAN.md M1). `projectId`: only for Application Admins, as in
// insightsApi; everyone else gets their active project from the server.
function query(params: Record<string, string | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  return search.toString();
}

export const targetsApi = {
  get: (organizationId: string, questionnaireCode: string) =>
    apiClient.get<OrganizationTargetsDto>(`/organizations/${organizationId}/targets?${query({ questionnaireCode })}`),
  update: (organizationId: string, input: UpdateTargetsDto) =>
    apiClient.put<OrganizationTargetsDto>(`/organizations/${organizationId}/targets`, input),
  getOrganizationGap: (organizationId: string, questionnaireCode: string, projectId?: string | null, opCoId?: string | null) =>
    apiClient.get<OrganizationGapDto>(`/organizations/${organizationId}/gap?${query({ questionnaireCode, projectId, opCoId })}`),
  getResponseGap: (responseId: string) => apiClient.get<ResponseGapDto>(`/responses/${responseId}/gap`),
  setExpectation: (responseId: string, level: number | null) =>
    apiClient.put<void>(`/responses/${responseId}/expectation`, { level }),
};

// Shared query options, so every component asking for the same gap uses one request.
export const organizationGapQuery = (
  organizationId: string,
  questionnaireCode: string | undefined,
  projectId?: string | null,
  opCoId: string | null = null,
) => ({
  queryKey: ['organization-gap', organizationId, questionnaireCode, projectId ?? null, opCoId],
  queryFn: () => targetsApi.getOrganizationGap(organizationId, questionnaireCode!, projectId, opCoId),
  enabled: !!questionnaireCode,
});

export const responseGapQueryKey = (responseId: string) => ['response-gap', responseId];
