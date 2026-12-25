import { describe, expect, it } from 'vitest';
import type { OrganizationQuestionnaireSummaryDto, QuestionnaireDto } from '@anlet/shared';
import { buildOrganizationReportSheets } from './organizationReport';

function detail(name: string, versionLabel: string | null) {
  return {
    questionnaire: { name, versionLabel, questions: [], subScenarios: [], effectivenessIndicators: [] } as unknown as QuestionnaireDto,
    summary: { anonymized: false, respondents: [], natCoStatus: [] } as unknown as OrganizationQuestionnaireSummaryDto,
    drilldown: undefined,
  };
}

describe('buildOrganizationReportSheets', () => {
  it('states the version of an assessment that has several, and nothing otherwise', () => {
    const versioned = buildOrganizationReportSheets(null, [detail('RAN Fault Management v2.0.0', 'v2.0.0')]);
    expect(versioned[0]).toMatchObject({ name: 'Version', rows: [{ name: 'RAN Fault Management v2.0.0', version: 'v2.0.0' }] });
    expect(buildOrganizationReportSheets(null, [detail('IP Network Fault Management', null)]).map((s) => s.name)).not.toContain('Version');
  });
});
