import type { ReferenceListCategory } from '@prisma/client';
import { env } from '../../src/config/env';
import { prisma } from '../../src/lib/prisma';
import { hashPassword } from '../../src/lib/password';
import { normalizeEmail } from '../../src/lib/email';
import type { ParsedQuestionnaire } from './parsedQuestionnaire.types';
import { parseRanFmXlsx } from './parseRanFmXlsx';
import { parseRanFmV3Xlsx } from './parseRanFmV3Xlsx';
import { parseCoreFaultManagementXlsx, parseCoreStabilityXlsx } from './parseCoreFmXlsx';
import { parseIpFmXlsx } from './parseIpFmXlsx';
import { parseTransportMicrowaveXlsx, parseTransportOtnXlsx } from './parseTransportXlsx';
import { parseFixedAccessXlsx } from './parseFixedAccessXlsx';
import { parseReviewQuestionnaires } from './parseReviewQuestionnaires';
import { parseNewQuestionnaires, parseUpdatedQuestionnaires } from './parseUpdatedQuestionnaires';
import countries from './data/countries.json';
import { applyTextCorrections } from './textCorrections';
import { CONSULTANCY_ORGANIZATION_NAME } from '../../src/modules/projects/projects.service';

// Non-exhaustive starting points for the two categories with no universal standard list
// (unlike Country, which is seeded from countries.json) — Admin extends these further via
// the Management Console's reference-list sections.
const STARTER_WORKING_DOMAINS = [
  'RAN',
  'Core',
  'IP',
  'Transport',
  'Fixed Access',
  'NOC',
  'Field Operations',
  'Planning & Engineering',
  'IT/OSS',
];

const STARTER_DESIGNATIONS = [
  'Network Engineer',
  'NOC Engineer',
  'Team Lead',
  'Solution Architect',
  'Manager',
  'Director',
  'CTO',
];

// `--reset-admin-password`: the full seed also sets the super admin's password back to ADMIN_PASSWORD.
const RESET_ADMIN_PASSWORD = process.argv.includes('--reset-admin-password');

// The super admin belongs to Detecon (USERS_PER_ORGANIZATION_PLAN.md — "Anlet (Internal)" is
// gone). An existing super admin keeps whatever organization they have; only a new one is placed.
async function seedSuperAdmin() {
  const org = await prisma.organization.upsert({
    where: { name: CONSULTANCY_ORGANIZATION_NAME },
    update: {},
    create: { name: CONSULTANCY_ORGANIZATION_NAME },
  });

  const passwordHash = await hashPassword(env.ADMIN_PASSWORD);
  const email = normalizeEmail(env.ADMIN_EMAIL);
  // An existing super admin keeps their own password: a routine re-seed must not put the
  // bootstrap ADMIN_PASSWORD back (ONBOARDING_SECURITY_PLAN.md Phase 6). `--reset-admin-password`
  // does it on purpose (lost password), and signs their sessions out.
  const resetPassword = RESET_ADMIN_PASSWORD
    ? { passwordHash, passwordChangedAt: new Date(), failedLoginCount: 0, lockedUntil: null }
    : {};
  await prisma.user.upsert({
    where: { email },
    // The bootstrap admin is the super admin (ADMIN_MANAGEMENT_PLAN.md) — in production
    // ADMIN_EMAIL is jaserbin.rahman@detecon.com.
    update: { ...resetPassword, role: 'ADMIN', isSuperAdmin: true },
    create: {
      email,
      passwordHash,
      role: 'ADMIN',
      isSuperAdmin: true,
      organizationId: org.id,
    },
  });

  console.log(
    `Seeded super admin "${email}" (${CONSULTANCY_ORGANIZATION_NAME})` +
      (RESET_ADMIN_PASSWORD ? ' — password reset to ADMIN_PASSWORD' : ' — an existing password is unchanged'),
  );
}

async function seedQuestionnaire(source: ParsedQuestionnaire) {
  const parsed = applyTextCorrections(source);
  const inReview = parsed.inReview ?? false;
  // "(R)" marks a questionnaire still in review at TM Forum (REVIEW_QUESTIONNAIRES_PLAN.md) —
  // part of the stored name so every picker, header and Excel/PDF export shows it.
  const name = inReview ? `${parsed.name} (R)` : parsed.name;
  // Versions of one assessment (QUESTIONNAIRE_VERSIONS_PLAN.md); a family of its own by default.
  const versionFields = {
    family: parsed.family ?? parsed.code,
    version: parsed.version ?? 1,
    sourceVersion: parsed.sourceVersion ?? null,
  };
  const questionnaire = await prisma.questionnaire.upsert({
    where: { code: parsed.code },
    update: {
      ...versionFields,
      name,
      inReview,
      networkType: parsed.networkType,
      hvsCategory: parsed.hvsCategory,
      hasE2ECheck: parsed.hasE2ECheck,
      guidelineText: parsed.guidelineText,
      keiNote: parsed.keiNote,
    },
    create: {
      code: parsed.code,
      ...versionFields,
      name,
      inReview,
      networkType: parsed.networkType,
      hvsCategory: parsed.hvsCategory,
      hasE2ECheck: parsed.hasE2ECheck,
      guidelineText: parsed.guidelineText,
      keiNote: parsed.keiNote,
    },
  });

  for (const s of parsed.subScenarios) {
    await prisma.subScenario.upsert({
      where: { questionnaireId_code: { questionnaireId: questionnaire.id, code: s.code } },
      update: {
        name: s.name,
        description: s.description,
        category: s.category,
        faultDistributionWeight: s.faultDistributionWeight,
        sortOrder: s.sortOrder,
      },
      create: {
        questionnaireId: questionnaire.id,
        code: s.code,
        name: s.name,
        description: s.description,
        category: s.category,
        faultDistributionWeight: s.faultDistributionWeight,
        sortOrder: s.sortOrder,
      },
    });
  }

  for (const q of parsed.questions) {
    await prisma.question.upsert({
      where: {
        questionnaireId_sortOrder: { questionnaireId: questionnaire.id, sortOrder: q.sortOrder },
      },
      update: {
        cognitiveActivity: q.cognitiveActivity,
        serviceCapability: q.serviceCapability,
        questionText: q.questionText,
        weight: q.weight,
        optionAText: q.optionText.A ?? '',
        optionBText: q.optionText.B ?? null,
        optionCText: q.optionText.C ?? null,
        optionDText: q.optionText.D ?? null,
        optionACriteria: q.optionCriteria.A ?? null,
        optionBCriteria: q.optionCriteria.B ?? null,
        optionCCriteria: q.optionCriteria.C ?? null,
        optionDCriteria: q.optionCriteria.D ?? null,
        includeInE2ECheck: q.includeInE2ECheck,
        answeringGuideline: q.answeringGuideline,
        complianceWithStandards: q.complianceWithStandards,
        standardSource: q.standardSource,
        previousSortOrder: q.previousSortOrder ?? null,
      },
      create: {
        questionnaireId: questionnaire.id,
        sortOrder: q.sortOrder,
        cognitiveActivity: q.cognitiveActivity,
        serviceCapability: q.serviceCapability,
        questionText: q.questionText,
        weight: q.weight,
        optionAText: q.optionText.A ?? '',
        optionBText: q.optionText.B ?? null,
        optionCText: q.optionText.C ?? null,
        optionDText: q.optionText.D ?? null,
        optionACriteria: q.optionCriteria.A ?? null,
        optionBCriteria: q.optionCriteria.B ?? null,
        optionCCriteria: q.optionCriteria.C ?? null,
        optionDCriteria: q.optionCriteria.D ?? null,
        includeInE2ECheck: q.includeInE2ECheck,
        answeringGuideline: q.answeringGuideline,
        complianceWithStandards: q.complianceWithStandards,
        standardSource: q.standardSource,
        previousSortOrder: q.previousSortOrder ?? null,
      },
    });
  }

  for (const k of parsed.effectivenessIndicators) {
    const data = {
      name: k.name,
      description: k.description,
      weight: k.weight,
      optionAText: k.optionText.A ?? '',
      optionBText: k.optionText.B ?? null,
      optionCText: k.optionText.C ?? null,
      optionDText: k.optionText.D ?? null,
      optionACriteria: k.optionCriteria.A ?? null,
      optionBCriteria: k.optionCriteria.B ?? null,
      optionCCriteria: k.optionCriteria.C ?? null,
      optionDCriteria: k.optionCriteria.D ?? null,
    };
    await prisma.effectivenessIndicator.upsert({
      where: {
        questionnaireId_sortOrder: { questionnaireId: questionnaire.id, sortOrder: k.sortOrder },
      },
      update: data,
      create: { questionnaireId: questionnaire.id, sortOrder: k.sortOrder, ...data },
    });
  }

  await backfillQuestionnaireOrgSettings(questionnaire.id);

  console.log(
    `Seeded questionnaire "${parsed.code}" with ${parsed.subScenarios.length} sub-scenarios, ${parsed.questions.length} questions and ${parsed.effectivenessIndicators.length} KEIs`,
  );
}

// Mirrors organizations.service.ts's createOrganization backfill from the other direction:
// a newly-seeded questionnaire starts accepting responses for every existing organization
// (THIRD_REVIEW.md item 7). Idempotent (skipDuplicates) so re-running the seed is safe.
async function backfillQuestionnaireOrgSettings(questionnaireId: string) {
  const organizations = await prisma.organization.findMany({ select: { id: true } });
  if (organizations.length === 0) {
    return;
  }
  await prisma.questionnaireOrgSetting.createMany({
    data: organizations.map((o) => ({
      questionnaireId,
      organizationId: o.id,
      acceptingResponses: true,
    })),
    skipDuplicates: true,
  });
}

// Global-category (organizationId null) rows aren't deduped by the DB — Postgres treats two
// NULLs as distinct, so the @@unique([category, organizationId, name]) constraint doesn't
// fire across them (see schema.prisma's comment on ReferenceListEntry). Dedup explicitly here
// instead of relying on createMany's skipDuplicates, so re-running the seed stays idempotent.
async function seedGlobalReferenceList(category: ReferenceListCategory, values: string[]) {
  const existing = await prisma.referenceListEntry.findMany({
    where: { category, organizationId: null },
    select: { name: true },
  });
  const existingLower = new Set(existing.map((e) => e.name.toLowerCase()));
  const toCreate = [...new Set(values)].filter((v) => !existingLower.has(v.toLowerCase()));
  if (toCreate.length === 0) {
    return;
  }
  await prisma.referenceListEntry.createMany({
    data: toCreate.map((name) => ({ category, name, organizationId: null })),
  });
}

// So nothing already in use by an existing OpCo/User becomes unselectable once the dropdowns
// go live — one ReferenceListEntry per distinct value already present in the DB, on top of
// the standard seeded lists above. Idempotent, safe to rerun.
async function backfillReferenceListsFromExistingData() {
  const [opCos, users] = await Promise.all([
    prisma.opCo.findMany({ select: { name: true, country: true, organizationId: true } }),
    prisma.membership.findMany({ select: { workingDomain: true, designation: true } }),
  ]);

  await seedGlobalReferenceList(
    'COUNTRY',
    opCos.map((o) => o.country),
  );
  await seedGlobalReferenceList(
    'WORKING_DOMAIN',
    users.map((u) => u.workingDomain).filter((v): v is string => !!v),
  );
  await seedGlobalReferenceList(
    'DESIGNATION',
    users.map((u) => u.designation).filter((v): v is string => !!v),
  );

  // NatCo Name is org-scoped, so group existing OpCo names by organization first.
  const namesByOrg = new Map<string, Set<string>>();
  for (const opCo of opCos) {
    if (!namesByOrg.has(opCo.organizationId)) {
      namesByOrg.set(opCo.organizationId, new Set());
    }
    namesByOrg.get(opCo.organizationId)!.add(opCo.name);
  }
  for (const [organizationId, names] of namesByOrg) {
    const existing = await prisma.referenceListEntry.findMany({
      where: { category: 'NATCO_NAME', organizationId },
      select: { name: true },
    });
    const existingLower = new Set(existing.map((e) => e.name.toLowerCase()));
    const toCreate = [...names].filter((n) => !existingLower.has(n.toLowerCase()));
    if (toCreate.length === 0) {
      continue;
    }
    await prisma.referenceListEntry.createMany({
      data: toCreate.map((name) => ({ category: 'NATCO_NAME' as const, name, organizationId })),
    });
  }
}

async function seedReferenceLists() {
  await seedGlobalReferenceList('COUNTRY', countries);
  await seedGlobalReferenceList('WORKING_DOMAIN', STARTER_WORKING_DOMAINS);
  await seedGlobalReferenceList('DESIGNATION', STARTER_DESIGNATIONS);
  await backfillReferenceListsFromExistingData();
  console.log('Seeded reference lists (Country/Working Domain/Designation/NatCo Name)');
}

// `--questionnaires-only` (npm run db:seed:questionnaires) reloads just the questionnaire text and
// structure — e.g. to roll out text corrections to production — without touching accounts.
const QUESTIONNAIRES_ONLY = process.argv.includes('--questionnaires-only');

async function main() {
  if (!QUESTIONNAIRES_ONLY) {
    await seedSuperAdmin();
  }
  await seedQuestionnaire(parseRanFmXlsx());
  await seedQuestionnaire(parseRanFmV3Xlsx());
  await seedQuestionnaire(parseCoreFaultManagementXlsx());
  await seedQuestionnaire(parseCoreStabilityXlsx());
  await seedQuestionnaire(parseIpFmXlsx());
  await seedQuestionnaire(parseTransportMicrowaveXlsx());
  await seedQuestionnaire(parseTransportOtnXlsx());
  await seedQuestionnaire(parseFixedAccessXlsx());
  // In review at TM Forum: tagged "(R)", opt-in per project (REVIEW_QUESTIONNAIRES_PLAN.md).
  for (const parsed of parseReviewQuestionnaires()) {
    await seedQuestionnaire(parsed);
  }
  // Newer versions of the above (QUESTIONNAIRE_VERSIONS_PLAN.md).
  for (const parsed of parseUpdatedQuestionnaires()) {
    await seedQuestionnaire(parsed);
  }
  for (const parsed of parseNewQuestionnaires()) {
    await seedQuestionnaire(parsed);
  }
  if (!QUESTIONNAIRES_ONLY) {
    await seedReferenceLists();
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
