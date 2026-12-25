import type { ManagedOrganizationDto } from '@anlet/shared';
import { apiClient } from './client';

export const organizationsApi = {
  list: () => apiClient.get<ManagedOrganizationDto[]>('/organizations'),
  create: (name: string) => apiClient.post<ManagedOrganizationDto>('/organizations', { name }),
  setValueEnabled: (id: string, enabled: boolean) => apiClient.put<ManagedOrganizationDto>(`/organizations/${id}/value-enabled`, { enabled }),
  delete: (id: string) => apiClient.delete<void>(`/organizations/${id}`),
};
