import type { UpdateValueAssumptionsDto, UpdateValueInputsDto, ValueCaseDto } from '@anlet/shared';
import { apiClient } from './client';

// Value calculator (PRE_CONSULTANT_PLAN.md M3). `projectId`: only for Application Admins, as in
// targetsApi; everyone else gets their active project from the server.
const query = (params: Record<string, string | null | undefined>) =>
  new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();

export const valueApi = {
  get: (organizationId: string, questionnaireCode: string, projectId?: string | null, opCoId?: string | null) =>
    apiClient.get<ValueCaseDto>(`/organizations/${organizationId}/value?${query({ questionnaireCode, projectId, opCoId })}`),
  updateInputs: (organizationId: string, projectId: string | null | undefined, input: UpdateValueInputsDto) =>
    apiClient.put<ValueCaseDto>(`/organizations/${organizationId}/value?${query({ projectId })}`, input),
  updateAssumptions: (organizationId: string, projectId: string | null | undefined, input: UpdateValueAssumptionsDto) =>
    apiClient.put<ValueCaseDto>(`/organizations/${organizationId}/value/assumptions?${query({ projectId })}`, input),
};
