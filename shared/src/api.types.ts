import type { AnswerOption, Role, SubScenarioCode } from './enums';
import type { ScoreResultDto } from './scoring.types';

// One working context a user can switch into (MULTI_ORG_PLAN.md): "Admin (all clients)"
// (membershipId null, admins only) or one of their organization memberships.
export interface UserContextDto {
  membershipId: string | null;
  organizationId: string;
  organizationName: string;
  // The membership's project (PROJECTS_V2_PLAN.md); null for the admin context and
  // organizations outside projects.
  projectId: string | null;
  projectName: string | null;
  role: Role;
}

export interface AuthenticatedUserDto {
  id: string;
  email: string;
  // The *active context's* role and organization (MULTI_ORG_PLAN.md) — what every screen
  // works with. ADMIN + home organization in the admin context; otherwise the active
  // membership's role and organization.
  role: Role;
  organizationId: string;
  // The active membership's project (null in the admin context or outside projects).
  projectId: string | null;
  activeMembershipId: string | null;
  // Global admin (independent of the active context) — admins can always switch to the
  // admin context.
  isAdmin: boolean;
  // Every context this user can switch into; the frontend shows a picker after login when
  // there's more than one.
  contexts: UserContextDto[];
  // The active membership's profile (null in the admin context). Null until completed —
  // a NORMAL_USER membership with opCoId == null is routed to /profile before answering.
  opCoId: string | null;
  // The country the person works in; information only.
  location: string | null;
  workingDomain: string | null;
  designation: string | null;
  // True for every admin-created account until they set their own password (OVERVIEW.md
  // item 4) — ProtectedRoute redirects to /change-password before anything else while true.
  mustChangePassword: boolean;
  // Whether the value pages (pilot) are shown: per organization, always for Application Admins.
  canSeeValue: boolean;
  // An ADMIN who may also create/promote/demote admins (ADMIN_MANAGEMENT_PLAN.md).
  isSuperAdmin: boolean;
}

export interface SwitchContextRequestDto {
  // null = the admin context (admins only)
  membershipId: string | null;
}

export interface ChangePasswordRequestDto {
  currentPassword: string;
  newPassword: string;
}

// Forgot-password flow (OVERVIEW.md item 12). ForgotPasswordRequestDto's response is always
// 204 regardless of whether the email exists — no user-enumeration signal.
export interface ForgotPasswordRequestDto {
  email: string;
}

export interface ResetPasswordRequestDto {
  token: string;
  newPassword: string;
}

export interface SubScenarioDto {
  id: string;
  code: SubScenarioCode;
  name: string;
  description: string;
  // Grouping header from the source xlsx (e.g. "Communication"); null when the
  // questionnaire has no sub-scenario categories.
  category: string | null;
  faultDistributionWeight: number;
  sortOrder: number;
}

export interface QuestionOptionDto {
  option: AnswerOption;
  text: string;
  // Intentionally exposed (SECOND_REVIEW.md item 6) — see backend questionnaire module.
  criteria: number;
}

export interface QuestionDto {
  id: string;
  sortOrder: number;
  cognitiveActivity: string;
  serviceCapability: string;
  questionText: string;
  weight: number;
  // false only for the Intent question — excluded from the E2E Automation Ratio Checklist.
  includeInE2ECheck: boolean;
  options: QuestionOptionDto[];
  // Per-question guidance from the source xlsx's Guideline sheet — only populated for RAN
  // FM questions today (see CLAUDE.md). Shown as a collapsible section on the question card.
  answeringGuideline: string | null;
}

// Key Effectiveness Indicator (NEW_HVS_PLAN.md Phase B) — an outcome measure (MTTR,
// automation ratio, ...) answered once per response on an A-C range scale, scored
// separately from the IAADE questions (ScoreResultDto.keiScore).
export interface EffectivenessIndicatorDto {
  id: string;
  sortOrder: number;
  name: string;
  description: string;
  weight: number;
  options: QuestionOptionDto[];
}

export interface QuestionnaireDto {
  id: string;
  code: string;
  name: string;
  networkType: string;
  hvsCategory: string;
  hasE2ECheck: boolean;
  // Still in review at TM Forum; its name already ends in " (R)" (REVIEW_QUESTIONNAIRES_PLAN.md).
  inReview: boolean;
  // Questionnaire-level context from the source xlsx's Guideline sheet. Shown as a
  // collapsible section above the question flow.
  guidelineText: string | null;
  // Admin-controlled open/close toggle, scoped to the requesting user's own organization
  // (THIRD_REVIEW.md item 7 — was a single global flag). While true, a SUBMITTED response
  // stays editable and re-submittable; once false, QuestionnairePage redirects a SUBMITTED
  // user straight to results (today's original locked-forever behavior).
  acceptingResponses: boolean;
  subScenarios: SubScenarioDto[];
  questions: QuestionDto[];
  // Empty for questionnaires without KEIs (RAN, Core, Fixed Access).
  effectivenessIndicators: EffectivenessIndicatorDto[];
  // The source's note under its KEI block (e.g. values are for pilot use); null without KEIs.
  keiNote: string | null;
  // Set when this is an earlier version (QUESTIONNAIRE_VERSIONS_PLAN.md) and the caller's project
  // works with another one: read-only (acceptingResponses is then false), results stay visible.
  currentVersion: QuestionnaireVersionRefDto | null;
  // "v3.0.1" when the assessment has more than one version (then also part of `name`), else null.
  versionLabel: string | null;
}

export interface QuestionnaireVersionRefDto {
  code: string;
  versionLabel: string; // "v3.0.1"
  // False after an Admin went back to an earlier version.
  isNewer: boolean;
}

// Versions of one assessment share a `family`. `name` already carries the version ("RAN Fault
// Management v3.0.1") when the family has more than one.
export interface QuestionnaireVersionInfoDto {
  family: string;
  version: number; // order within the family: 1, 2, …
  versionLabel: string;
  // The version the listing's project works with (outside projects: the newest). Others are listed
  // only while they hold results the caller may see.
  isCurrent: boolean;
  // The newest version there is — offered to projects still on an older one.
  isLatest: boolean;
}

// The caller's own response, as shown on the assessment picker. Null until something was answered.
export interface MyResponseDto {
  id: string;
  status: ResponseStatus;
  submittedAt: string | null;
  finalScore: number | null;
}

// Lightweight listing for the Domain -> questionnaire picker — no questions/sub-scenarios.
// No acceptingResponses here (THIRD_REVIEW.md item 7 made it per-organization, not global —
// see QuestionnaireDto.acceptingResponses / SetAcceptingResponsesRequestDto below).
export interface QuestionnaireSummaryDto extends QuestionnaireVersionInfoDto {
  code: string;
  name: string;
  networkType: string;
  hvsCategory: string;
  inReview: boolean;
  myResponse: MyResponseDto | null;
}

export interface SetAcceptingResponsesRequestDto {
  organizationId: string;
  acceptingResponses: boolean;
}

export type ResponseStatus = 'IN_PROGRESS' | 'SUBMITTED';

export interface AnswerDto {
  questionId: string;
  subScenarioId: string;
  selectedOption: AnswerOption;
}

// One comment per question per response, optionally tagged to specific sub-scenarios
// (subScenarioIds) or explicitly to none of them (appliesToNone) — see CLAUDE.md
// "Per-question comments and skips".
export interface QuestionCommentDto {
  questionId: string;
  commentText: string;
  appliesToNone: boolean;
  subScenarioIds: string[];
}

// One respondent's state for one KEI — also the PUT /responses/:id/kei request body. A KEI
// is answered with selectedOption, or skipped when unanswered but explained by a non-empty
// comment (submit is blocked otherwise). indicatorValue is the free-text measured value
// (e.g. "85%"), informational only — never scored.
export interface KeiAnswerDto {
  indicatorId: string;
  selectedOption: AnswerOption | null;
  indicatorValue: string | null;
  comment: string | null;
}

export interface ResponseDto {
  id: string;
  status: ResponseStatus;
  questionnaireCode: string;
  answers: AnswerDto[];
  comments: QuestionCommentDto[];
  keiAnswers: KeiAnswerDto[];
}

// A skipped (question, subScenario) pair with no comment covering it — returned when
// submission is blocked so the frontend can show exactly what's missing.
export interface UncoveredSkipDto {
  questionId: string;
  subScenarioId: string;
}

// The 422 body returned when submission is blocked: uncovered (question, subScenario) pairs
// plus the ids of KEIs that are neither answered nor explained by a comment.
export interface UncoveredSkipErrorDto {
  error: string;
  missing: UncoveredSkipDto[];
  missingKeis: string[];
}

export interface OrganizationDto {
  id: string;
  name: string;
}

/** The Application Admin's list. */
export interface ManagedOrganizationDto extends OrganizationDto {
  /** Value pilot switched on for its people. */
  valueEnabled: boolean;
}

// A client engagement (PROJECTS_PLAN.md, PROJECTS_V2_PLAN.md): organizations (an organization can
// be in several projects), Project Admins and questionnaires. Members belong per project.
export interface ProjectDto {
  id: string;
  name: string;
  organizations: OrganizationDto[];
  // People holding the Project Admin role in this project (added/removed per project).
  projectAdmins: { userId: string; email: string }[];
  // Executives + Normal Users across the project's organizations.
  memberCount: number;
  // The questionnaires its organizations work with (PROJECT_QUESTIONNAIRES_PLAN.md).
  questionnaireCodes: string[];
  // Responses of its Executives + Normal Users (project dashboard, ADMIN_DASHBOARD_PLAN.md).
  submittedResponses: number;
  inProgressResponses: number;
}

// Who can be picked as a Project Admin (PROJECTS_V2_PLAN.md): Application Admins and members of
// the organization named "Detecon".
export interface ProjectAdminCandidateDto {
  userId: string;
  email: string;
}

export interface CreateProjectRequestDto {
  name: string;
}

// Rename and/or replace the project's organizations (each must not belong to another project).
export interface UpdateProjectRequestDto {
  name?: string;
  organizationIds?: string[];
  // At least one; an HVS group (Core FM + Stability) must be selected as a whole.
  questionnaireCodes?: string[];
}

// Excel project import (PROJECTS_PLAN.md) — parsed client-side from the template, validated
// again server-side. One project per upload; organizations, NatCos and memberships are created
// when missing and reused otherwise.
export type ProjectMemberRole = Extract<Role, 'PROJECT_ADMIN' | 'EXECUTIVE' | 'NORMAL_USER'>;

// One Members row. NatCo / Country / Working domain / Designation are optional
// (PROJECT_ADMIN_IMPORT_PLAN.md): they fill the membership's profile (empty fields only for
// existing members); an unknown NatCo is created when a Country is given.
export interface ProjectImportMemberDto {
  // Ignored (may be empty) for Project Admins, who administer the whole project.
  organization: string;
  email: string;
  role: ProjectMemberRole;
  firstName?: string;
  lastName?: string;
  natCo?: string;
  country?: string;
  workingDomain?: string;
  designation?: string;
}

export interface ProjectImportRequestDto {
  projectName: string;
  organizations: string[];
  // Questionnaire or HVS names/codes; omitted or empty = all for a new project, unchanged for an existing one.
  questionnaires?: string[];
  natCos: { organization: string; name: string; country: string }[];
  members: ProjectImportMemberDto[];
}

// A Project Admin's member import (PROJECT_ADMIN_IMPORT_PLAN.md) into the project of their active
// context — any of its organizations; Executives and Normal Users only.
export interface ProjectMembersImportRequestDto {
  members: ProjectImportMemberDto[];
}

// What the Project Admin's template needs: the project's organizations with their NatCos.
export interface ProjectMemberImportContextDto {
  projectId: string;
  projectName: string;
  organizations: { id: string; name: string; natCos: { name: string; country: string }[] }[];
}

export interface ProjectImportResultRowDto {
  sheet: 'Project' | 'Questionnaires' | 'NatCos' | 'Members';
  row: number; // 1-based data row within its sheet
  label: string; // organization / NatCo / email
  status: 'created' | 'existing' | 'membership-added' | 'error';
  role?: ProjectMemberRole;
  organization?: string;
  tempPassword?: string; // only for a newly created account
  userId?: string; // newly created accounts, for sending their welcome emails afterwards
  error?: string;
  // The row was imported, but part of it wasn't (e.g. an unknown NatCo without a country).
  warning?: string;
}

export interface ProjectImportResultDto {
  project: ProjectDto;
  rows: ProjectImportResultRowDto[];
}

// A Project Admin's questionnaire selection (PROJECT_ADMIN_QUESTIONNAIRES_PLAN.md): every
// questionnaire as HVS items (in-review ones included) and the project's current selection.
export interface ProjectQuestionnaireSelectionDto {
  projectName: string;
  entries: HvsListItemDto[];
  questionnaireCodes: string[];
}

export interface ProjectMembersImportResultDto {
  projectName: string;
  rows: ProjectImportResultRowDto[];
}

export interface OpCoDto {
  id: string;
  name: string;
  country: string;
  organizationId: string;
}

// Backs the Country / Working Domain / Designation / NatCo Name dropdowns — Admin-managed
// picklists that replaced free-text entry on OpCo creation and profile completion, so those
// fields can no longer drift in spelling. COUNTRY/WORKING_DOMAIN/DESIGNATION are global
// (organizationId null); NATCO_NAME is scoped per Organization.
export type ReferenceListCategory = 'COUNTRY' | 'WORKING_DOMAIN' | 'DESIGNATION' | 'NATCO_NAME';

export interface ReferenceListEntryDto {
  id: string;
  category: ReferenceListCategory;
  name: string;
  organizationId: string | null;
}

// One organization + role for a user (MULTI_ORG_PLAN.md), with that organization's profile.
export interface MembershipDto {
  id: string;
  organizationId: string;
  organizationName: string;
  role: Role; // EXECUTIVE, NORMAL_USER or PROJECT_ADMIN
  // The project this membership takes part in; null outside projects (PROJECTS_V2_PLAN.md).
  projectId: string | null;
  projectName: string | null;
  opCoId: string | null;
  opCoName: string | null;
  location: string | null;
  workingDomain: string | null;
  designation: string | null;
  // Responses recorded under this membership — a membership with any can't be removed.
  responseCount: number;
}

export interface UserDto {
  id: string;
  email: string;
  // Global role only: ADMIN, or NORMAL_USER for every non-admin (whose per-organization roles
  // are in `memberships`).
  role: Role;
  // The organization the user belongs to — exactly one (USERS_PER_ORGANIZATION_PLAN.md); all
  // Executive / Normal User memberships are in it.
  organizationId: string;
  organizationName: string;
  firstName: string | null;
  lastName: string | null;
  isSuperAdmin: boolean;
  // False = deactivated: cannot sign in; answers and history are kept.
  isActive: boolean;
  // When the person last redeemed an emailed welcome / reset link (their address works); null = never.
  emailVerifiedAt: string | null;
  memberships: MembershipDto[];
}

// Grant (role: 'ADMIN') or remove (role: 'NORMAL_USER') the global Admin role — super admin only.
export interface UpdateUserRequestDto {
  role?: Role;
}

export interface AddMembershipRequestDto {
  organizationId: string;
  // Required when the organization is in projects (one of them); null/omitted otherwise.
  projectId?: string | null;
  // PROJECT_ADMIN: Application Admins only.
  role: Extract<Role, 'NORMAL_USER' | 'EXECUTIVE' | 'PROJECT_ADMIN'>;
}

export interface UpdateMembershipRequestDto {
  role?: Extract<Role, 'NORMAL_USER' | 'EXECUTIVE' | 'PROJECT_ADMIN'>;
  // Moves the membership and its answers to another organization and/or project
  // (USERS_TABLE_PLAN.md, PROJECTS_V2_PLAN.md) — given together.
  organizationId?: string;
  projectId?: string | null;
  // Corrects the network the person assesses; their answers count for it from then on.
  opCoId?: string;
}

// "Create user" with an email that already exists (and a non-admin role) adds a membership to
// that user instead of failing (MULTI_ORG_PLAN.md).
export interface CreateUserResultDto {
  status: 'created' | 'membership-added';
  user: UserDto;
  // Only when a new account was created with sendWelcomeEmail.
  welcomeEmail?: AccountEmailResultDto;
}

// Emails with a single-use set-password link (ONBOARDING_SECURITY_PLAN.md Phase 3): 'welcome' for
// a new account (7 days), 'reset' sent by an admin (24 hours).
export type AccountEmailKind = 'welcome' | 'reset';

export interface AccountEmailResultDto {
  userId: string;
  email: string;
  // 'disabled' = email sending is switched off (nothing sent); 'failed' = the mail server refused.
  outcome: 'sent' | 'disabled' | 'failed';
  error?: string;
}

export interface MailEnabledDto {
  enabled: boolean;
}

// Admin-generated one-time password (admin_management.md line 12), shown once to forward to
// the user, who must change it at next login.
export interface TemporaryPasswordDto {
  temporaryPassword: string;
}

// Email delivery settings (never the password), shown and — by the super admin — edited in the
// Management Console (ONBOARDING_SECURITY_PLAN.md Phases 2/2b).
export interface MailStatusDto {
  // 'database' = saved in the Management Console; 'environment' = the server's SMTP_* defaults.
  source: 'database' | 'environment';
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  from: string;
  fromName: string;
  replyTo: string | null;
  updatedAt: string | null;
  updatedByEmail: string | null;
  // False when the server has no MAIL_ENCRYPTION_KEY (settings can't be saved).
  editable: boolean;
  // Why saved settings aren't in use, if they aren't.
  problem: string | null;
}

export interface UpdateMailSettingsRequestDto {
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  from: string;
  fromName: string;
  replyTo: string | null;
  // Omitted/empty = keep the current password (only while host and login stay the same).
  password?: string;
}

export type RespondentStatus = 'NOT_STARTED' | ResponseStatus;

// MANAGEMENT_VIEW.md item 2b: NatCo/country/workingDomain/designation added so the
// Executive's Respondents table can filter/export on the same identity fields already
// exposed by DrilldownRespondentIdentityDto, without a full per-question drilldown fetch.
export interface RespondentSummaryDto {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: RespondentStatus;
  finalScore: number | null;
  opCoId: string | null;
  opCoName: string | null;
  country: string | null;
  workingDomain: string | null;
  designation: string | null;
}

export type AnswerOptionCounts = Record<AnswerOption, number>;

export interface AnswerDistributionEntryDto {
  questionId: string;
  subScenarioId: string;
  counts: AnswerOptionCounts;
}

// Per-NatCo participation for an Executive (ANONYMOUS_EXECUTIVE_PLAN.md), who never gets
// per-person rows. `opCoId`/`opCoName`/`country` are null for participants without a NatCo yet.
export interface NatCoStatusDto {
  opCoId: string | null;
  opCoName: string | null;
  country: string | null;
  participantCount: number;
  submittedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  averageFinalScore: number | null;
}

export interface OrganizationQuestionnaireSummaryDto {
  questionnaireCode: string;
  // True when the caller is an Executive: `respondents` is then empty and `natCoStatus` holds
  // the per-NatCo counts instead (ANONYMOUS_EXECUTIVE_PLAN.md). Admins get `respondents`.
  anonymized: boolean;
  respondents: RespondentSummaryDto[];
  natCoStatus: NatCoStatusDto[];
  answerDistribution: AnswerDistributionEntryDto[];
}

// Individual-answer visibility for Executive/Admin (SECOND_REVIEW.md item 10) — "role" maps
// to workingDomain/designation (the free-text profile fields), not the Role enum. Scoped to
// SUBMITTED responses only, same convention as answerDistribution above. This exposes which
// specific respondent picked which option — an intentional privacy/scope expansion over the
// aggregate-only answerDistribution, not an oversight (the review's own example: a Group
// CTO wants to see who, from which OpCo/country, chose which option).
//
// For an Executive the identity is anonymized on the server (ANONYMOUS_EXECUTIVE_PLAN.md):
// `email` then holds a pseudonym ("Participant 3"), `userId` a matching pseudonymous key, and
// `designation` is null — see AnswerDrilldownDto.anonymized.
export interface DrilldownRespondentIdentityDto {
  userId: string;
  email: string;
  opCoId: string | null;
  opCoName: string | null;
  country: string | null;
  workingDomain: string | null;
  designation: string | null;
}

// THIRD_REVIEW.md item 8: adds this respondent's own comment for the specific question this
// entry is under (comment collection is a core purpose of the app, per the review) —
// distinct from CommentDrilldownEntryDto below, which is the full org-scoped comment list
// independent of any particular answer option.
export interface DrilldownRespondentDto extends DrilldownRespondentIdentityDto {
  comment: string | null;
}

export interface AnswerDrilldownEntryDto {
  questionId: string;
  subScenarioId: string;
  option: AnswerOption;
  respondents: DrilldownRespondentDto[];
}

// Full org-scoped comment list (THIRD_REVIEW.md item 8) — feeds both the Organization
// Deep-Dive page's per-NatCo Comments-column expansion and GroupedCommentsList's
// multi-respondent rendering.
export interface CommentDrilldownEntryDto {
  questionId: string;
  subScenarioIds: string[];
  appliesToNone: boolean;
  commentText: string;
  respondent: DrilldownRespondentIdentityDto;
}

// One respondent's KEI state (answer, measured value, comment) — the KEI analogue of both
// AnswerDrilldownEntryDto and CommentDrilldownEntryDto, kept flat since KEIs have no
// sub-scenarios; the frontend derives per-option counts and respondent lists from it.
export interface KeiDrilldownEntryDto extends KeiAnswerDto {
  respondent: DrilldownRespondentIdentityDto;
}

export interface AnswerDrilldownDto {
  questionnaireCode: string;
  // True when respondent identities are pseudonyms (Executive caller).
  anonymized: boolean;
  entries: AnswerDrilldownEntryDto[];
  comments: CommentDrilldownEntryDto[];
  keiResponses: KeiDrilldownEntryDto[];
}

// Cross-organization analogue of CommentDrilldownEntryDto (ADMIN.md item 3) — Admin's
// Comment Collection table across every organization at once, so it needs the
// organization identity CommentDrilldownEntryDto doesn't carry (that one is already scoped to
// a single organizationId by its caller).
export interface CrossOrgCommentEntryDto extends CommentDrilldownEntryDto {
  organizationId: string;
  organizationName: string;
  projectName: string | null;
}

export interface CrossOrgKeiCommentEntryDto extends KeiDrilldownEntryDto {
  organizationId: string;
  organizationName: string;
  projectName: string | null;
}

export interface CrossOrgCommentCollectionDto {
  questionnaireCode: string;
  comments: CrossOrgCommentEntryDto[];
  // KEI states that carry a comment (NEW_HVS_PLAN.md Phase B).
  keiComments: CrossOrgKeiCommentEntryDto[];
}

export interface SubScenarioAverageDto {
  subScenarioCode: SubScenarioCode;
  averageScore: number | null;
}

// One row per (Organization, OpCo) pair (SECOND_REVIEW.md item 9) — every level (org,
// NatCo, country) is always present on every row rather than being an exclusive grouping
// mode. `opCoId`/`country` are null for a synthetic "no OpCo" row, which exists for any
// organization that either has zero OpCos at all (small orgs — opCoName then falls back to
// organizationName, matching the review's "NatCo and Organization will be the same") or has
// at least one respondent who hasn't been assigned an OpCo yet.
export interface BenchmarkRowDto {
  // Rows are per project + organization + NatCo (PROJECTS_V2_PLAN.md); null outside projects.
  projectId: string | null;
  projectName: string | null;
  organizationId: string;
  organizationName: string;
  opCoId: string | null;
  opCoName: string;
  country: string | null;
  respondentCount: number;
  submittedCount: number;
  averageFinalScore: number | null;
  averageE2eAutomationRate: number | null;
  subScenarioAverages: SubScenarioAverageDto[];
  // Average Effective Indicator (KEI) score over this row's SUBMITTED responses that have
  // one; null when there are none (or the questionnaire has no KEIs).
  averageKeiScore: number | null;
  // Count of QuestionComment rows across this row's SUBMITTED responses (THIRD_REVIEW.md
  // item 8) — feeds the Organization Deep-Dive page's clickable Comments column.
  commentCount: number;
}

// Admin-only, cross-organization.
export interface BenchmarkingSummaryDto {
  questionnaireCode: string;
  rows: BenchmarkRowDto[];
}

// Same row shape as BenchmarkingSummaryDto, scoped to one organization — for the
// Executive/Admin "benchmark OpCos within one organization" view.
export interface OpCoBenchmarkingSummaryDto {
  questionnaireCode: string;
  organizationId: string;
  rows: BenchmarkRowDto[];
}

// Guideline point 7 in CORE_FM.xlsx: "final score = 50% * fault management score + 50% *
// stability score". Combined per-user once they've submitted both; null fields mean that
// half hasn't been submitted yet.
export interface CoreDomainSummaryDto {
  faultManagement: ScoreResultDto | null;
  faultManagementQuestionnaireCode: string;
  stability: ScoreResultDto | null;
  stabilityQuestionnaireCode: string;
  combinedScore: number | null;
}

// FORTH_REVIEW.md items 5/6: a Domain -> HVS picker entry, collapsing questionnaires that
// belong to the same HVS group (today, only Core Fault Management + Stability) into one
// selectable item instead of listing them separately. `kind: 'single'` behaves exactly like
// the existing QuestionnaireSummaryDto-driven pickers; `kind: 'group'` carries the member
// questionnaireCodes so the caller can fetch/link to each half.
export interface HvsListItemDto extends QuestionnaireVersionInfoDto {
  kind: 'single' | 'group';
  key: string; // questionnaire code for 'single', HVS group code for 'group'
  name: string;
  networkType: string;
  questionnaireCodes: string[];
  // Submitted (counted) responses and their average score in the listing's scope — only for
  // assessments with several versions, and never for Normal Users (null).
  submittedCount: number | null;
  averageScore: number | null;
  // The caller's own progress: submitted (at least one of its questionnaires), started (any answer,
  // comment or KEI), or null — not started. Drives the personal Results list.
  myStatus: ResponseStatus | null;
}

// The caller's answers to the previous version, matched to the new version's questions
// (QUESTIONNAIRE_VERSIONS_PLAN.md) — a reminder shown beside each question, never copied over.
export interface PreviousAnswersDto {
  versionLabel: string;
  questions: {
    questionId: string; // the new version's question
    previousQuestionText: string;
    answers: { subScenarioId: string; selectedOption: AnswerOption; optionText: string }[];
    comment: string | null;
  }[];
}

// One row per (Organization, OpCo) pair, blending two BenchmarkRowDtos (one per HVS-group
// member questionnaire) 50/50 per CORE_FM.xlsx's Guideline point 7 — the org/OpCo-wide
// analogue of CoreDomainSummaryDto, which is per-user only.
export interface CombinedBenchmarkRowDto {
  projectId: string | null;
  projectName: string | null;
  organizationId: string;
  organizationName: string;
  opCoId: string | null;
  opCoName: string;
  country: string | null;
  faultManagement: BenchmarkRowDto;
  stability: BenchmarkRowDto;
  combinedAverageFinalScore: number | null;
}

export interface CombinedBenchmarkingSummaryDto {
  groupCode: string;
  organizationId?: string; // present only for the single-organization (Executive/Admin) variant
  rows: CombinedBenchmarkRowDto[];
}

// ADMIN_2.md item 1: one axis of the IAADE/Cognitive-Activity spider chart — averageScore is
// null only when every matched response's questions in this activity were skipped (excluded,
// same "no misleading zero" convention as BenchmarkRowDto.averageFinalScore).
export interface CognitiveActivityAverageDto {
  cognitiveActivity: string;
  averageScore: number | null;
}

// Executive/Admin aggregate view (org- and optionally OpCo/country-scoped) of the same
// per-Cognitive-Activity averaging a Normal User's own result already gets for free from
// ScoreResultDto.questionScores. sampleSize is the count of SUBMITTED responses matched by
// the filters — 0 means averageFinalScore/every activity's averageScore are null, not 0.
export interface CognitiveActivitySummaryDto {
  activities: CognitiveActivityAverageDto[];
  averageFinalScore: number | null;
  sampleSize: number;
}

// Target levels and gap (PRE_CONSULTANT_PLAN.md M1). Levels are 1-4: the questionnaires end at 4.
export interface TargetDto {
  level: number;
  year: number | null;
}

export interface NatCoTargetDto {
  opCoId: string;
  opCoName: string;
  country: string;
  // The NatCo's own target; null = it follows the organization's.
  target: TargetDto | null;
}

export interface OrganizationTargetsDto {
  questionnaireCode: string;
  organizationName: string;
  target: TargetDto | null;
  natCos: NatCoTargetDto[];
}

export interface UpdateTargetsDto {
  questionnaireCode: string;
  target: TargetDto | null;
  natCos: { opCoId: string; target: TargetDto | null }[];
}

export interface GapQuestionDto {
  questionId: string;
  // Average level over sub-scenarios (by weight) and responses; null when nobody answered.
  todayLevel: number | null;
  // The target, or the question's own top level when that is lower.
  targetLevel: number;
  // How much the final score rises if only this question reaches its target.
  scoreEffect: number;
  // The most frequent answer below the target; null when there is none.
  todayOption: AnswerOption | null;
  neededOption: AnswerOption;
}

export interface GapDto {
  targetLevel: number;
  todayScore: number;
  gap: number;
  // Biggest score effect first.
  questions: GapQuestionDto[];
}

export interface ResponseGapDto {
  // Null until the person has submitted, so it can't influence their answers.
  officialTarget: TargetDto | null;
  expectedLevel: number | null;
  // Against the official target, else the person's own expectation; null without either.
  gap: GapDto | null;
}

export interface NatCoGapDto {
  opCoId: string | null;
  opCoName: string | null;
  submittedCount: number;
  todayScore: number | null;
  target: TargetDto | null;
}

export interface OrganizationGapDto {
  questionnaireCode: string;
  target: TargetDto | null;
  submittedCount: number;
  todayScore: number | null;
  gap: GapDto | null;
  natCos: NatCoGapDto[];
}

// Value calculator (PRE_CONSULTANT_PLAN.md M3). The steps of handling a fault without a site visit.
export type ValueStep = 'detect' | 'assign' | 'analyse' | 'decide' | 'repair' | 'close';

/** A team that works on tickets without visiting the site: NOC, domain team, specialists, vendor. */
export interface ValueTeamDto {
  id: string;
  name: string;
  /** Support level: 1 = NOC, 2 = domain team, 3 = specialists or vendor. */
  level: 1 | 2 | 3;
  /** Percent of all fault tickets that reach the team; teams together exceed 100. */
  ticketShare: number | null;
  /** Hands-on time per ticket that reaches the team, never waiting time. */
  minutes: number | null;
  /** The same time split by step; counts instead of `minutes` when `detailed` and any is given. */
  stepMinutes: Record<ValueStep, number | null>;
  /** Time a ticket waits in the team's queue. Costs no work, so it is never part of the saving. */
  waitingHours: number | null;
  costPerHour: number | null;
}

export type ValueCostKind = 'tool' | 'interface' | 'contract' | 'penalty' | 'other';

/** A yearly cost that changes on the way to the target: a tool, an interface, a contract, ... */
export interface ValueCostItemDto {
  id: string;
  name: string;
  kind: ValueCostKind;
  /** Free text, may be empty. */
  vendor: string;
  costToday: number | null;
  /** 0 = it ends; the same as today = it stays. */
  costAtTarget: number | null;
}

/** A possible new or kept revenue. Potential only, never part of a saving. */
export interface ValueRevenueItemDto {
  id: string;
  name: string;
  customers: number | null;
  /** Per customer and month. */
  monthlyRevenue: number | null;
}

// The client's own numbers; null = not given yet.
export interface ValueInputsDto {
  detailed: boolean;
  faultTickets: number | null;
  /** Empty = not set up yet; the form then offers NOC, domain team and specialists. */
  teams: ValueTeamDto[];
  // Field team: tickets that need a site visit.
  ticketsPerYear: number | null;
  fieldHoursPerTicket: number | null;
  fieldWaitingHours: number | null;
  costPerHour: number | null;
  repairHours: number | null;
  outageMinutes: number | null;
  customers: number | null;
  monthlyRevenue: number | null;
  /** Null = not set up yet; the form then offers placeholders. */
  costItems: ValueCostItemDto[] | null;
  revenueItems: ValueRevenueItemDto[] | null;
  /** Percent of the freed working time that really lowers the budget; the rest is capacity. */
  hoursToBudget: number | null;
  // Cost of getting there.
  oneTimeCost: number | null;
  runningCost: number | null;
  /** Keys of the numbers that are estimates, not from the client ("faultTickets", "<team id>.minutes"). */
  estimates: string[];
}

/** Percent, low <= expected <= high. */
export interface ValueRangeDto {
  low: number;
  expected: number;
  high: number;
}

// A step or support level without its own percentages follows `officeTime`.
export type ValueEffect =
  | 'officeTime'
  | 'forwarding'
  | 'fieldTime'
  | 'siteVisits'
  | 'repairTime'
  | 'level1'
  | 'level2'
  | 'level3'
  | ValueStep;

// Only the project's own percentages; a missing effect uses the published default, if there is one.
export type ValueAssumptionsDto = Partial<Record<ValueEffect, ValueRangeDto>>;

export interface ValueCaseDto {
  // Of the whole organization, or of the requested NatCo.
  inputs: ValueInputsDto;
  currency: string;
  // Shared by the organization and its NatCos; null = only published defaults.
  assumptions: ValueAssumptionsDto | null;
  // Null = still a draft.
  approvedAt: string | null;
  approvedBy: string | null;
}

export interface UpdateValueInputsDto {
  questionnaireCode: string;
  opCoId: string | null;
  inputs: ValueInputsDto;
  currency: string;
}

export interface UpdateValueAssumptionsDto {
  questionnaireCode: string;
  assumptions: ValueAssumptionsDto | null;
  approved: boolean;
}
