// A response that holds something worth keeping: submitted, or with any answer, comment or KEI.
// Opening a questionnaire or results page creates an empty IN_PROGRESS response, which must not
// count as "started" nor make a membership impossible to remove (MULTI_ORG_PLAN.md).
export const RESPONSE_WITH_DATA = {
  OR: [
    { status: 'SUBMITTED' as const },
    { answers: { some: {} } },
    { comments: { some: {} } },
    { keis: { some: {} } },
  ],
};
