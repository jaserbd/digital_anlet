import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ManagedOrganizationDto } from '@anlet/shared';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import { organizationsApi } from '../api/organizationsApi';

// Opens the value calculator (pilot) for one organization. Application Admins only.
export function ValuePilotSwitch({ organization }: { organization: ManagedOrganizationDto }) {
  const queryClient = useQueryClient();
  const setValue = useMutation({
    mutationFn: (enabled: boolean) => organizationsApi.setValueEnabled(organization.id, enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['organizations'] }),
  });
  return (
    <Tooltip title={setValue.isError ? 'Could not be changed. Please try again.' : ''} open={setValue.isError}>
      <Switch
        checked={organization.valueEnabled}
        disabled={setValue.isPending}
        onChange={(_e, enabled) => setValue.mutate(enabled)}
        slotProps={{ input: { 'aria-label': `Value pilot for ${organization.name}` } }}
      />
    </Tooltip>
  );
}
