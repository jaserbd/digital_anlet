# From assessment tool to autonomous network pre-consultant

**Status: proposal (2026-12-25), M1 and the first part of M2 built on `feature/targets-and-gap`, not deployed. Owner's decisions below.**

## Decisions (2026-12-25)

- **Targets**: Executives and Project Admins set the official target, for the organization and, where
  different, per NatCo. Engineers may add their own expectation and see the official target only after submitting.
- **Approval of value figures and use cases (M3, M4)**: the Detecon Project Admin.
- **Content**: start from public sources and examples the owner provides. Client project material is not
  shared here; Project Admins can add their own use cases and evidence in the app.
- **Money figures**: visible to Executives and Admins only.
- **AI (M5)**: OpenAI preferred (Detecon has ChatGPT Enterprise). To clarify with Detecon IT: whether API
  access for an own application is available and approved for client data, and EU data residency.
- **Design**: keep the current look; improve tables, shapes and bars.

## Goal

One connected story per client and assessment:

1. **Levels**: where are we, and where do we want to be?
2. **Gap**: which capabilities are missing?
3. **Value**: what is reaching the target worth, in operations, customer experience and money?
4. **Use cases**: what do we implement, and in which order, to get there?

An AI assistant explains this story and drafts the report. It does not calculate it.

## What the app already has

| Needed | Already there |
|---|---|
| Current level | Final score, and scores per question and sub-scenario |
| Description of each capability level | Options A-D of every question, each with a level score (e.g. 4 / 3 / 2) |
| Link to outcomes | KEIs with value ranges per level (e.g. MTTR), in part of the questionnaires |
| Client structure | Projects, organizations, NatCos, roles |

So the gap needs no new content. Value and use cases do, and that content decides the tool's quality.

## Rules

- **Scores, gaps and value are calculated** by tested code. AI only explains, summarises and suggests
  from approved content.
- **Every value figure carries** its source, date, confidence (measured / reported by vendor /
  assumption) and a range. Client figures replace defaults wherever the client has them.
- **No money figure without a client baseline.** Without one, show operational effects only.
- **Never add up overlapping benefits.** Two use cases that shorten the same repair time don't both
  count in full.
- Old results and TM Forum scores stay as they are. A target never changes a score.

## How it works

### Level and target

- The score is an average, so 2.8 does not prove every capability is at level 2. Show the score, the
  distance to the target, and the capabilities holding it back.
- Targets range from 1 to 4. These questionnaires end at 4, so level 5 can't be measured.
- Some questions end at 3 or 2. Their target is the lower of the target and the question's own top score.
- An Executive or Project Admin sets the **official target** per assessment, for the
  organization; a NatCo can have its own. Optional target year. Engineers may add their own expectation;
  the two are never mixed.

### Gap

For each question and sub-scenario: chosen option, option needed for the target, and the text of both.
"Today" and "Needed" are therefore TM Forum's own wording. Order by impact on the score: question
weight x sub-scenario weight x distance.

For an organization there are many answers per question. Proposed: use the average score, and show
the spread where respondents disagree, because that disagreement is a consulting topic itself.

### Value

Value drivers in three groups: **operations** (repair time, manual tickets, site visits), **customer**
(service downtime, complaints, churn) and **money** (cost saved, revenue protected). Each driver has a typical
range per level and domain.

    yearly value = client baseline x improvement from current to target level (low / expected / high)

Example with invented numbers: 20,000 site visits a year x EUR 150 x 10-20% fewer visits =
EUR 300,000-600,000 a year. The screen always shows this line, so a client can challenge each number.

### Use cases

Each use case lists: the questions it improves, from which level to which level, its prerequisites, effort,
value drivers, and evidence. "What if we do these three?" replaces the affected answers with the
improved option and runs the **existing scoring code**, giving a projected score.

## Milestones

Each one is useful by itself, is tested locally, shown to the owner, and deployed only after a yes.

### M1 - Targets and gap

- Set a target; show Today / Target / Gap at the top of the results.
- Gap list: "Today" -> "Needed for level N", biggest impact first.
- Executive view: gap per assessment and NatCo; target and gap in Excel and PDF.
- **Done when** a hand-calculated example for RAN Fault Management matches, including questions that end
  below 4 and organizations with several respondents.

### M2 - Simpler design

- One journey with four steps on every assessment: **Assess -> Gap -> Value -> Roadmap**.
- Results open with one clear answer (today, target, gap, top three gaps); the detail tables move behind
  "Details".
- Question page: the question comes first; the capability overview collapses.
- Home shows each assessment's state and next step instead of domain and category pickers.
- Plain words instead of abbreviations (HVS, KEI, IAADE), explained behind one small (i).
- **Done when** the owner has approved pictures for phone and computer first.

M1 and M2 are designed together, so the results page is rebuilt only once.

### M3 - Value (pilot: RAN Fault Management)

- Value library maintained in the app by Admins and Project Admins: drivers, ranges per level, sources, confidence.
- "What each level means" page: operations, customer and business for levels 1-4.
- Short baseline form (about 6-8 numbers); value range with visible formula.
- **Done when** a Detecon expert has approved every figure and the calculation has been checked by hand.
- **Status 2026-12-25**: calculator per team (NOC, domain team, specialists or vendor, field) and step of a fault, Excel template with a text for ChatGPT and a checked upload, level descriptions and approval built on `feature/value-calculator`.
  Three kinds of value (budget savings, freed capacity, growth potential) with open lists for tools, contracts and new revenue, and the payback time.
  Open: expert approval, figures below level 3 and for site visits, value in the Excel/PDF reports.

### M4 - Use cases and roadmap (same pilot)

- Use case library, about 10-15 for RAN Fault Management.
- Suggested use cases per gap; choose some and see the projected score and value.
- Roadmap in three phases (now / next / later) from prerequisites, impact and effort.
- **Done when** an expert agrees with the suggested roadmap for three test clients.

### M5 - AI pre-consultant

- **Explain**: a plain summary of the results, gap and value.
- **Report**: a draft for the consultant to edit and approve.
- **Ask**: questions about the client's own results, answered with links to the source.
- **Comments**: groups the free-text comments into themes.
- AI may use only the client's own data and the approved libraries, and says so when they don't hold the answer.
- Hosted in the EU, no training on client data, no names or emails sent, can be switched off per project,
  usage and cost limited.
- **Done when** it passes a fixed test set: no invented figures, no data from another client.

### M6 - Rollout and learning

- Other domains one at a time: Core, IP, Transport, Fixed Access, then services.
- Repeat assessments: progress over time towards the target.
- Compare expected with achieved value, to improve the library.

## Work on data (for M1-M4)

| New | Holds |
|---|---|
| `Target` | project, organization, optional NatCo, questionnaire family, level, year (built) |
| `ValueDriver`, `ValueRange` | driver, group, unit; range per domain and level, source, confidence |
| `ClientBaseline` | the client's own numbers per project and organization |
| `UseCase`, `UseCaseEffect` | description, effort, prerequisites; question, from level, to level |
| `RoadmapItem` | chosen use cases and phase |

`UseCaseEffect` points to one questionnaire version: a TM Forum update must be reviewed before the
links are carried over.

## Risks

| Risk | Answer |
|---|---|
| Value figures are not believed | Client baseline, visible formula, ranges, sources. Published figures are often from vendors and unaudited |
| Use cases become a generic list | Start with one domain, written and approved by an expert |
| Asking for the target first influences the answers | Official target set by the Executive; engineers see it only after submitting |
| AI invents facts | It explains calculated results and approved content only |
| TM Forum or vendor content is reused without permission | Check licence terms before a text goes into the libraries |

## First evidence to review for M3

Leads only: self-reported, not checked, to be read in full before use.

- TM Forum, [Scaling to AN Level 4 to unlock network value](https://inform.tmforum.org/research-and-analysis/reports/scaling-to-an-level-4-to-unlock-network-value/)
- TM Forum, [Autonomous networks Level 4 industry blueprint, 2024](https://eantc.de/wp-content/uploads/2024/11/TMForum__Autonomous_networks_level_4_industry_blueprint_11_24__S01PLni.pdf) (section "Measuring value with KEIs, KBIs and KCIs")
- TM Forum Catalyst, [Level 4 autonomy starts with showing the value](https://inform.tmforum.org/research-and-analysis/proofs-of-concept/level-4-autonomy-starts-with-showing-the-value/)
- TM Forum Catalyst, [ANL4 deployment at scale is limited until it can be trusted](https://inform.tmforum.org/research-and-analysis/proofs-of-concept/anl4-deployment-at-scale-is-limited-until-it-can-be-trusted) (reports repair time -20%)
- GSMA, [KT case study](https://www.gsma.com/futurenetworks/digest/case-study-kt/) (estimated saving)
