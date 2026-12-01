import { z } from "zod";

// PFP MLO Mini-Wizard enum sets — verbatim from
// ~/Rello/src/app/api/v1/agent-profile/route.ts:34-36 @ SHA 202fbbfe.
// Source of truth lives at the Rello PATCH validator; mirrored here so the
// canonical schema rejects out-of-set values at the spoke receiver's safeParse.
const LOAN_PROGRAMS = ["CONV", "FHA", "VA", "USDA", "JUMBO", "NONQM"] as const;
const EQUAL_HOUSING_PLACEMENTS = ["header", "footer", "both", "none"] as const;
const CREDIT_PULL_PREFERENCES = ["soft", "hard", "borrower_choice"] as const;

/**
 * Canonical zod schema for the Rello → spokes cascade payload.
 *
 * Source of truth: extracted verbatim from
 * `~/Rello/src/lib/provisioning/push-agent.ts:155-220` `agentPayload`
 * literal at origin/main SHA 4b8c1e2b04b7a8577cd58a38772752db9c7bfecb.
 *
 * Breaking change from pre-cascade-adoption shape:
 *   - Top-level `relloTenantId` removed; `tenantId` is injected by
 *     `@rello-platform/cascade::pushToSpokes` at the body root.
 *
 * All schemas are `.strict()` — unknown fields surface as 400 at the
 * spoke receiver (per `mirrorReceiver`'s `safeParse`). This closes the
 * D-7 (NS dropped tenantBranding) / D-8 (HS asymmetric writer) /
 * D-9 (HS physicalAddress Json) drift class.
 *
 * v0.5.0 — compositional versioned exports per CSA Wave-1E (DL4 +
 * DL5 strict-additive cadence). Each released payload version ships
 * a named export `*PayloadSchema_v0_N_0` composed via `.extend()`
 * from the previous version. `projectPayloadForVersion` (see
 * ./project-for-version.ts) uses `.shape` introspection on these
 * versioned schemas to strip fields the target spoke's pinned
 * version does not declare.
 *
 * v0.6.0 — adds `agent.relloUserId` (the owning Rello `User.id` / OIDC `sub`),
 * disambiguating the two cross-app identity spaces (`relloAgentId` = Agent.id
 * cuid vs `relloUserId` = User.id) that collided at the OHH events Bearer
 * seam. The `agent` block is now compositionally versioned (added to
 * `NESTED_KEYS`) so projection strips `relloUserId` for spokes pinned
 * < v0.6.0. Provenance: DISPATCH-T5D + DISCOVERED-PFP-OHH-RELLOAGENTID-
 * IDENTITY-CONTRACT-CONFLICT-260528.
 *
 * v0.7.0 — DUAL-LICENSE (MLO + RE) IDENTITY P3 (wire contract). Adds
 * `agent.roles` (free-text string[] dual signal, e.g. ["MLO","RE"]) and
 * `agent.licenses` ({ mlo?, re? } — one optional strict sub-object per
 * license type, mirroring the active rows of the Rello `AgentLicense`
 * canonical table). Both live INSIDE the already-versioned `agent` block, so
 * `projectPayloadForVersion` strips them whole for any spoke pinned < v0.7.0
 * (their `agent.shape` lacks the keys → `.strict()` receiver never 400s; the
 * laggard keeps the flat `agent.{nmlsNumber,licenseNumber,brokerage*}` mirror
 * the producer continues to populate). Provenance: SPEC-P3-WIRE-CONTRACT.md.
 *
 * VERSION-CORRECTION NOTE (BR-8 "canonical-latest = latest git TAG"): the
 * workstream feature/audit docs name this bump "v0.6.0 (additive licenses)" —
 * that is STALE. v0.6.0 was already shipped for `relloUserId` (a DIFFERENT
 * change). The dual-license additive bump is therefore **v0.7.0**.
 *
 * v0.7.1 — PROD-INCIDENT PATCH (`agentProfile.aboutMeFacts` wire-type).
 * The v0.3.0 baseline typed `aboutMeFacts: z.string().optional()`, but the
 * canonical Rello source (`AgentProfile.aboutMeFacts Json?`) has ALWAYS been
 * an array of `{ text, category }` objects (Rello write-validator:
 * `src/app/api/v1/agent-profile/route.ts` — `z.array(z.object({ text, category }))`).
 * The producer (`push-agent.ts`) sends the array raw; Rello's own pre-fan-out
 * `InnerPayloadSchema.safeParse` (this package's latest schema) therefore
 * rejected the WHOLE payload `payload_validation_failed` → every spoke push
 * failed → `AgentMutationDLQ` rows dead-lettered platform-wide (tenant
 * `tenant_1774748302517_udvaiy` / Big Star / Kelly Sansom, 7 facts).
 *
 * FIX: `aboutMeFacts` becomes the RESILIENT array shape
 * `z.array(z.object({ text: z.string() }).passthrough()).optional()` —
 * validates an array of objects with a string `text`, TOLERATES `category`
 * + any future field. The 5-value category enum is deliberately NOT coupled
 * on the WIRE: hard-coupling it is exactly the brittleness class that caused
 * this incident (a 6th category would silently re-break sync). `agentProfile`
 * stays a NESTED_KEY; `aboutMeFacts` exists in every version's shape so
 * projection does NOT strip it — but the failing gate is Rello's OWN
 * pre-fan-out validate, so re-pinning Rello alone drains the DLQ for all
 * spokes (receivers store it `Json?` and do no string-specific ops).
 */

// ── v0.3.0 baseline agent block (frozen across v0.3.0 → v0.5.0 — the agent
//    object did not change across those releases). ─────────────────────────
//
// IDENTITY CONTRACT — `relloAgentId` is the Rello `Agent.id` (cuid). This is
// the cascade / provisioning / signals identity space (matched against the
// spoke `User.relloAgentId` column and the `agent.profile_updated` webhook).
// See `AgentPayloadSchema_v0_6_0` for the companion `relloUserId` (User.id /
// OIDC-sub space) added in v0.6.0.
export const AgentPayloadSchema_v0_3_0 = z.object({
  relloAgentId: z.string().min(1),
  email: z.string().email(),
  firstName: z.string(),
  lastName: z.string(),
  slug: z.string().min(1),
  role: z.string().min(1),
  phone: z.string().nullable(),
  photoUrl: z.string().optional(),
  bio: z.string().optional(),
  title: z.string().optional(),
  tagline: z.string().optional(),
  brokerageName: z.string().optional(),
  brokerageLogoUrl: z.string().optional(),
  brokerageLicenseNumber: z.string().optional(),
  licenseNumber: z.string().optional(),
  licenseState: z.string().optional(),
  nmlsNumber: z.string().optional(),
  websiteUrl: z.string().optional(),
  applicationUrl: z.string().optional(),
  social: z.unknown().optional(),
  mloName: z.string().optional(),
  mloNmls: z.string().optional(),

  // Per Rello-canonical home (Rello.Agent.emailSignature) — D-5 resolution
  // (build doc § 6 + Example 3). NS-side spoke-canonical legacy column
  // retired in D-5.C-NS dispatch.
  emailSignature: z.string().nullable().optional(),
}).strict();

// ── v0.6.0 — adds `relloUserId` via .extend(). ──────────────────────────────
//
// CANONICAL IDENTITY-SPACE CONTRACT (source of truth — DISPATCH-T5D, the
// `relloAgentId`-identity-contract resolution, 2026-05-28):
//
//   relloAgentId : Rello `Agent.id` (cuid). Used by cascade / provisioning /
//                  signals consumers operating on Agent-shaped entities
//                  (spoke `User.relloAgentId` mirror; `agent.profile_updated`
//                  webhook; `realtor-prospect-intake`).
//   relloUserId  : Rello `User.id` (`user_*`) — the owning login User, which
//                  is exactly the value Rello OIDC issues as the `sub` claim
//                  (Rello issues NO `agent_id` claim). Used by OIDC-sourced
//                  consumers — PFP cockpit (`AgentConfig.relloAgentId` is
//                  sourced from the OIDC sub = a User.id), spoke-session
//                  bearers, and the OHH events Bearer resolution. Matched
//                  against the spoke `User.relloUserId` column.
//
// OPTIONAL + NULLABLE — the durable identity contract is enforced at the
// PRODUCER, not by schema-requiredness:
//   - Rello's `push-agent.ts` ALWAYS populates `relloUserId` for v0.6.0 sends
//     (= `agent.userId`, the owning login User), so OHH always receives it.
//   - `nullable`: an Agent may have no login User (`Rello.Agent.userId
//     String? @unique`); login-less agents carry `null` and cannot originate
//     OIDC-sourced (User.id-keyed) calls anyway.
//   - `optional`: preserves the package's strict-additive CSA cadence (DL5) —
//     a pre-v0.6.0-shaped payload still parses under the latest schema (see
//     the "latest alias parses v0.4.0 payload" round-trip test), exactly as
//     every v0.4.0 PFP field is optional. A required field here would be a
//     back-compat break, not a strict-additive extension.
//   - `min(1)`: when present, the value must be non-empty (no `""` sentinel).
//
// Versioning the `agent` block (rather than extending the shared baseline) is
// load-bearing for CSA: `projectPayloadForVersion` (project-for-version.ts,
// `agent` ∈ NESTED_KEYS) strips `relloUserId` for any spoke pinned < v0.6.0,
// so that spoke's `.strict()` receiver never 400s on the novel field. This is
// the durable form of the v0.4.0 lesson (DISCOVERED-CSA-V040-STRICT-RECEIVER-
// REJECTS-9-SPOKES-WAVE-1B-FOLLOWUP-GAP-260519).
export const AgentPayloadSchema_v0_6_0 = AgentPayloadSchema_v0_3_0.extend({
  relloUserId: z.string().min(1).nullable().optional(),
}).strict();

// ── v0.7.0 — DUAL-LICENSE (MLO + RE): adds `roles` + `licenses`. ────────────
//
// SOURCE OF TRUTH: the active rows of the Rello `AgentLicense` canonical table
// (one row per (agent, type); SPEC-P0-DATA-MODEL §1.2). The wire mirrors the
// ACTIVE facets — one optional sub-object per license type.
//
//   roles    : free-text string[] — e.g. ["MLO"], ["RE"], ["MLO","RE"] for a
//              dual agent. Derived from the agent's ACTIVE AgentLicense rows.
//              The canonical dual signal. Additive + free-text = non-breaking
//              (the existing `role: z.string()` is also free-text). The
//              singular `role` stays for back-compat; `roles` is the additive
//              dual signal a v0.7.0+ receiver reads to detect a dual agent.
//
//   licenses : { mlo?, re? } — per-type identity. Each facet is `.strict()`
//              (package convention — an unknown sub-key surfaces at the
//              producer's own InnerPayloadSchema.safeParse, not silently
//              riding along) and `.optional()` (a single-hat agent omits the
//              other facet; a brand-new licenseless agent omits `licenses`).
//
// Field meanings (SPEC-P3 §1.2, P0 shared-column design — `type` disambiguates):
//   mlo.nmlsNumber  = AgentLicense(MLO).nmlsNumber   (agent NMLS #)
//   mlo.states      = AgentLicense(MLO).states       (loan-origination states)
//   mlo.firmName    = AgentLicense(MLO).firmName     (mortgage company)
//   mlo.firmLicense = AgentLicense(MLO).firmLicense  (company NMLS #)
//   mlo.firmLogoUrl = AgentLicense(MLO).firmLogoUrl  (mortgage-company logo)
//   re.licenseNumber= AgentLicense(RE).licenseNumber (state RE license #)
//   re.states       = AgentLicense(RE).states        (RE licensed states)
//   re.firmName     = AgentLicense(RE).firmName      (brokerage)
//   re.firmLicense  = AgentLicense(RE).firmLicense   (brokerage license #)
//   re.firmLogoUrl  = AgentLicense(RE).firmLogoUrl   (brokerage logo)
//
// PROJECTION: `roles`/`licenses` are NEW keys in the v0.7.0 `agent.shape`.
// Because `agent` ∈ NESTED_KEYS (project-for-version.ts) and the machine
// recurses EXACTLY one level, a spoke pinned < v0.7.0 has neither key in its
// projected `agent.shape` → BOTH are stripped WHOLE (the `{mlo,re}` inner
// structure is NOT independently projected — it rides or strips as one unit).
// The laggard then keeps only the flat mirror (`agent.nmlsNumber`,
// `licenseNumber`, `brokerage*`) the producer continues to populate.
export const AgentPayloadSchema_v0_7_0 = AgentPayloadSchema_v0_6_0.extend({
  roles: z.array(z.string()).optional(),
  licenses: z.object({
    mlo: z.object({
      nmlsNumber: z.string().optional(),
      states: z.array(z.string()),
      firmName: z.string().optional(),
      firmLicense: z.string().optional(),
      firmLogoUrl: z.string().optional(),
    }).strict().optional(),
    re: z.object({
      licenseNumber: z.string().optional(),
      states: z.array(z.string()),
      firmName: z.string().optional(),
      firmLicense: z.string().optional(),
      firmLogoUrl: z.string().optional(),
    }).strict().optional(),
  }).strict().optional(),
}).strict();

// ── v0.9.0 — ABSENT IS NOT NULL (D-349). ────────────────────────────────────
//
// The 13 optional identity strings below become `.nullable().optional()`, so
// the wire carries three distinct meanings a receiver can tell apart:
//   key absent → the sender says nothing about this field (NO CHANGE);
//   `null`     → the sender holds no value (CLEAR);
//   a string   → the sender's value (SET).
// Before v0.9.0 these keys were `.optional()` only, so Rello could not say
// "cleared" and omitted the key instead — and a receiver writing `?? null`
// turned every partial payload into a wipe (2026-10-06: a profile re-save
// nulled ClearPath's company NMLS on Home Scout).
//
// `phone` (already `.nullable()`, required) and `emailSignature` (already
// `.nullable().optional()`) are unchanged.
//
// PROJECTION: a spoke pinned < v0.9.0 cannot parse a `null` in these keys, so
// `projectPayloadForVersion` DROPS an `agent.<key>: null` whenever the target
// version's field schema rejects null — that spoke receives exactly the payload
// it received before v0.9.0 (the key omitted), and nothing about its behaviour
// changes.
export const NULLABLE_AGENT_FIELDS_V0_9_0 = [
  "photoUrl",
  "bio",
  "title",
  "tagline",
  "brokerageName",
  "brokerageLogoUrl",
  "brokerageLicenseNumber",
  "licenseNumber",
  "licenseState",
  "websiteUrl",
  "applicationUrl",
  "mloName",
  "mloNmls",
] as const;

export const AgentPayloadSchema_v0_9_0 = AgentPayloadSchema_v0_7_0.extend({
  photoUrl: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  tagline: z.string().nullable().optional(),
  brokerageName: z.string().nullable().optional(),
  brokerageLogoUrl: z.string().nullable().optional(),
  brokerageLicenseNumber: z.string().nullable().optional(),
  licenseNumber: z.string().nullable().optional(),
  licenseState: z.string().nullable().optional(),
  websiteUrl: z.string().nullable().optional(),
  applicationUrl: z.string().nullable().optional(),
  mloName: z.string().nullable().optional(),
  mloNmls: z.string().nullable().optional(),
}).strict();

// ── v0.10.0 — adds `loginless` (PFP Gateway X2a, SPEC-PFP-GATEWAY.md rev 10.30
//    §6 [D30]; Platform KA prompts 1153/1155). true = a D30 extra-signature loan
//    officer: a Rello Agent that never has a login (Rello's Agent.loginless,
//    CHECK-guarded to userId NULL). Rello sends it on every push, true or false;
//    a receiver reads an ABSENT key as unknown, never as "has a login".
//    `optional` keeps the strict-additive cadence (DL5): projectPayloadForVersion
//    strips it (agent ∈ NESTED_KEYS) for every spoke pinned < v0.10.0, so no
//    strict receiver 400s on it. ──────────────────────────────────────────────
export const AgentPayloadSchema_v0_10_0 = AgentPayloadSchema_v0_9_0.extend({
  loginless: z.boolean().optional(),
}).strict();

// ── v0.11.0 — BROKERAGE IDENTITY (Platform KA prompt 2140; design
//    BUILD-|-WORKSTREAM/BROKERAGE-IDENTITY/DESIGN-BROKERAGE-IDENTITY-261127.md).
//
// Each licence facet gains the brokerage's legal identity, mirrored from the
// same Rello `AgentLicense` row as `firmName` / `firmLicense`:
//   firmLegalName             the licensed legal entity ("<trade name> is part of <X>")
//   firmTradeNames            trade names printed before "are part of"; empty = [firmName]
//   firmStateLicenses         state code → the COMPANY's state licence # ({"ID":"MBL-…"})
//   firmHqAddress             the company's headquarters address (state disclosure blocks)
//   firmStateDisclosureTokens state code → { token: value } for the remaining
//                             per-state disclosure tokens (a TX recovery-fund URL, …)
//   stateNumbers              state code → the AGENT's own state licence #
//                             (AgentLicense.stateNumbers; never the NMLS)
//
// THREE MEANINGS, the v0.9.0 D-349 rule, per field:
//   key absent → the sender says nothing about the field: NO CHANGE;
//   `null`     → Rello holds no value: CLEAR the mirror;
//   a value    → Rello's value: SET the mirror.
// A receiver never writes `?? null` for an absent key.
//
// PROJECTION: the facets are two levels below the root (agent → licenses →
// mlo/re). project-for-version.ts recurses into the `agent.licenses` facets, so
// a spoke pinned below v0.11.0 receives each facet with exactly the keys its own
// `.strict()` shape declares — byte-equal to what it received before v0.11.0.
const STATE_CODE = z.string().regex(/^[A-Z]{2}$/);
const LICENCE_FACET_ADDITIONS_V0_11_0 = {
  firmLegalName: z.string().nullable().optional(),
  firmTradeNames: z.array(z.string()).nullable().optional(),
  firmStateLicenses: z.record(STATE_CODE, z.string()).nullable().optional(),
  firmHqAddress: z.string().nullable().optional(),
  firmStateDisclosureTokens: z.record(STATE_CODE, z.record(z.string(), z.string())).nullable().optional(),
  stateNumbers: z.record(STATE_CODE, z.string()).nullable().optional(),
};

/** The facet keys v0.11.0 adds to `agent.licenses.mlo` and `agent.licenses.re`. */
export const LICENCE_FACET_FIELDS_V0_11_0 = Object.keys(LICENCE_FACET_ADDITIONS_V0_11_0) as Array<
  keyof typeof LICENCE_FACET_ADDITIONS_V0_11_0
>;

export const AgentPayloadSchema_v0_11_0 = AgentPayloadSchema_v0_10_0.extend({
  licenses: z.object({
    mlo: z.object({
      nmlsNumber: z.string().optional(),
      states: z.array(z.string()),
      firmName: z.string().optional(),
      firmLicense: z.string().optional(),
      firmLogoUrl: z.string().optional(),
      ...LICENCE_FACET_ADDITIONS_V0_11_0,
    }).strict().optional(),
    re: z.object({
      licenseNumber: z.string().optional(),
      states: z.array(z.string()),
      firmName: z.string().optional(),
      firmLicense: z.string().optional(),
      firmLogoUrl: z.string().optional(),
      ...LICENCE_FACET_ADDITIONS_V0_11_0,
    }).strict().optional(),
  }).strict().optional(),
}).strict();

// ── v0.13.0 — adds `sponsorLenderAgentId` (Home Insight HI-55, spec
//    RELLO-HOME-INSIGHT §9; KA ruling 2026-11-28 09:24Z): the Rello Agent.id of
//    the loan officer who sponsors this agent's Home Insight seat (an ACTIVE
//    HomeInsightSponsorship). The v0.9.0 D-349 rule:
//      key absent → the sender says nothing: NO CHANGE;
//      `null`     → no sponsor: CLEAR the mirror;
//      a value    → the sponsoring loan officer's Agent.id: SET the mirror.
//    A receiver never writes `?? null` for an absent key.
//    `optional` keeps the strict-additive cadence (DL5): projectPayloadForVersion
//    strips it (agent ∈ NESTED_KEYS) for every spoke pinned < v0.13.0 or
//    unprobed, so no strict receiver 400s on it. ───────────────────────────────
export const AgentPayloadSchema_v0_13_0 = AgentPayloadSchema_v0_11_0.extend({
  sponsorLenderAgentId: z.string().min(1).nullable().optional(),
}).strict();

// ── v0.14.0 — adds `isTenantOwner` (PFP Gateway ask 2026-12-01, Platform KA prompt
//    2586): whether this agent's linked Rello user holds an owner role in the
//    tenant. Rello's tenant enable push already carries it for PathfinderPro; the
//    per-agent push did not, so agents pushed only that way held a NULL flag.
//      key absent → the sender says nothing: NO CHANGE;
//      true/false → the sender's answer: SET the mirror.
//    A plain optional boolean: no null, so a non-boolean is refused like any
//    other wrong type. `optional` keeps the strict-additive cadence (DL5):
//    projectPayloadForVersion strips it (agent ∈ NESTED_KEYS) for every spoke
//    pinned < v0.14.0 or unprobed, so no strict receiver 400s on it. ───────────
export const AgentPayloadSchema_v0_14_0 = AgentPayloadSchema_v0_13_0.extend({
  isTenantOwner: z.boolean().optional(),
}).strict();

// "Latest" alias points to newest compositional export.
export const AgentPayloadSchema = AgentPayloadSchema_v0_14_0;

// ── v0.3.0 baseline — pre-PFP MLO fields (frozen). ──────────────────────────
export const AgentProfilePayloadSchema_v0_3_0 = z.object({
  specialtySentence: z.string().optional(),
  experienceStatement: z.string().optional(),
  typicalClient: z.array(z.string()),
  areasServed: z.array(z.string()),
  designations: z.array(z.string()),
  emailTone: z.string().optional(),
  soloOrTeam: z.string().optional(),
  preferredContactMethod: z.string().optional(),
  calendarLink: z.string().optional(),
  aboutMeFacts: z.string().optional(),
  avoidTopics: z.array(z.string()),
  emphasizeTopics: z.array(z.string()),
  sensitiveTopics: z.array(z.string()),
  introductionDraft: z.string().optional(),
  signoffStyle: z.string().optional(),
  successStorySeeds: z.unknown().optional(),
  sendFrequency: z.string().optional(),
  newsletterTemplateId: z.string().optional(),
  brandColors: z.unknown().optional(),
  leadSourceContext: z.string().optional(),
}).strict();

// ── v0.4.0 — adds 7 PFP MLO Mini-Wizard fields via .extend(). ───────────────
// Canonical home: ~/Rello/prisma/schema.prisma:10300-10306 @ SHA 202fbbfe.
// Validator mirrored from ~/Rello/src/app/api/v1/agent-profile/route.ts:119-125.
// Read by PFP Mini-Wizard Step 2, SPEC-PFP-MILO-LETTER-COMPOSITION,
// SPEC-PFP-MLO-COMPLIANCE-GATES via push-agent.ts → spoke receiver.
export const AgentProfilePayloadSchema_v0_4_0 = AgentProfilePayloadSchema_v0_3_0.extend({
  licensedStates: z.array(z.string().length(2).regex(/^[A-Z]{2}$/)).optional(),
  pfpDefaultLender: z.string().max(200).optional().nullable(),
  pfpDefaultLoanPrograms: z.array(z.enum(LOAN_PROGRAMS)).optional(),
  pfpDefaultRateSource: z.string().max(100).optional().nullable(),
  pfpEqualHousingLogoPlacement: z.enum(EQUAL_HOUSING_PLACEMENTS).optional().nullable(),
  pfpDefaultCreditPullPreference: z.enum(CREDIT_PULL_PREFERENCES).optional().nullable(),
  pfpWizardCompletedAt: z.coerce.date().optional().nullable(),
}).strict();

// ── v0.7.1 — PROD-INCIDENT PATCH: corrects `aboutMeFacts` from the wrong
//    v0.3.0-baseline `z.string().optional()` to the RESILIENT array shape the
//    Rello source has always sent (array of `{ text, category }` objects).
//    `.passthrough()` tolerates `category` + any future field so the wire is a
//    strict superset of the producer and won't re-break on a new category.
//    All other fields inherited from v0.4.0 unchanged. ─────────────────────
export const AgentProfilePayloadSchema_v0_7_1 = AgentProfilePayloadSchema_v0_4_0.extend({
  aboutMeFacts: z.array(z.object({ text: z.string() }).passthrough()).optional(),
}).strict();

// "Latest" alias points to newest compositional export. Preserved for
// backward-compatible imports per Build Plan Phase 1 step 2.
export const AgentProfilePayloadSchema = AgentProfilePayloadSchema_v0_7_1;

// ── v0.3.0 baseline — the branding block every pin from v0.3.0 to v0.11.0 declares (frozen). ──
export const TenantBrandingPayloadSchema_v0_3_0 = z.object({
  terminology: z.record(z.string(), z.unknown()),
  teamRoleCopy: z.record(z.string(), z.unknown()),
}).strict();

// ── v0.12.0 — TENANT LOGO + COLOURS (Platform KA prompt 2242; SETTINGS-CASCADE C4).
//
// The tenant's logo and two colours ride the agent push's branding block, so a
// Rello TenantBranding save reaches every app through the durable per-agent push
// (before this they reached a spoke only on the tenant ENABLE push).
// Mirrored from Rello `TenantBranding.logoUrl` / `primaryColor` / `accentColor`.
//
// THREE MEANINGS, the v0.9.0 D-349 rule, per field:
//   key absent → the sender says nothing about the field: NO CHANGE;
//   `null`     → Rello holds no value: CLEAR the mirror;
//   a value    → Rello's value: SET the mirror.
// A receiver never writes `?? null` for an absent key.
//
// PROJECTION: project-for-version.ts recurses into `tenantBranding` from v0.12.0,
// so a spoke pinned below v0.12.0 receives the block with exactly the keys its own
// `.strict()` shape declares — byte-equal to what it received before v0.12.0.
const TENANT_BRANDING_ADDITIONS_V0_12_0 = {
  logoUrl: z.string().nullable().optional(),
  primaryColor: z.string().nullable().optional(),
  accentColor: z.string().nullable().optional(),
};

/** The branding keys v0.12.0 adds to `tenantBranding`. */
export const TENANT_BRANDING_FIELDS_V0_12_0 = Object.keys(TENANT_BRANDING_ADDITIONS_V0_12_0) as Array<
  keyof typeof TENANT_BRANDING_ADDITIONS_V0_12_0
>;

export const TenantBrandingPayloadSchema_v0_12_0 = TenantBrandingPayloadSchema_v0_3_0.extend({
  ...TENANT_BRANDING_ADDITIONS_V0_12_0,
}).strict();

// "Latest" alias points to newest compositional export.
export const TenantBrandingPayloadSchema = TenantBrandingPayloadSchema_v0_12_0;

export const WizardAnswerPayloadSchema = z.object({
  questionId: z.string().min(1),
  question: z.string(),
  answer: z.unknown(),
}).strict();

/**
 * Canonical zod schema for per-Agent notification preferences cascaded
 * from Rello to dispatching spokes. Resolves D-14 (per-tenant notification
 * preferences spoke-by-spoke divergence) per build doc § 8 Q5 + Q9 + Q10
 * locks (Walk 2 2026-05-11).
 *
 * Master toggles (cross-spoke reach):
 *   - notifyByEmail, notifyBySms, notifyByPush
 *
 * Per-spoke cadence (digest controls):
 *   - dailyDigest, weeklyAnalytics
 *
 * Defaults are application-side (Prisma @default) — Conservative per Example
 * 6 in ~CASCADING-GUARDRAILS-AND-SETTINGS-README.md §11: notify-on-everything
 * for first interaction class, opt-in for subsequent.
 *
 * Per-event toggles (leadAlerts, eventInvites, newsletterDigest,
 * mortgageUpdates, marketAlerts, videoDrops, engagementSummary,
 * escalationAlerts) DEFERRED to v0.2.x as per-spoke active-dispatch wiring
 * specs need them (Q10 lock — per-spoke wiring is per-spoke Phase 1 KA
 * territory, not this dispatch).
 */
export const AgentNotificationPreferencePayloadSchema = z.object({
  notifyByEmail: z.boolean(),
  notifyBySms: z.boolean(),
  notifyByPush: z.boolean(),
  dailyDigest: z.boolean(),
  weeklyAnalytics: z.boolean(),
}).strict();

// ── v0.3.0 baseline — outer schema with v0.3.0 AgentProfile. ────────────────
export const AgentProvisioningPayloadSchema_v0_3_0 = z.object({
  // tenantId is injected at root by @rello-platform/cascade::pushToSpokes
  // syncedAt is injected at root by @rello-platform/cascade::pushToSpokes
  // force is injected at root by @rello-platform/cascade::pushToSpokes (optional)
  tenantId: z.string().min(1),
  syncedAt: z.string().datetime(),
  force: z.literal(true).optional(),

  action: z.enum(["add", "remove", "update"]),
  physicalAddress: z.string().nullable(),
  tenantBranding: TenantBrandingPayloadSchema_v0_3_0,
  agent: AgentPayloadSchema_v0_3_0,
  agentProfile: AgentProfilePayloadSchema_v0_3_0.optional(),
  wizardAnswers: z.array(WizardAnswerPayloadSchema).optional(),
  agentNotificationPreference: AgentNotificationPreferencePayloadSchema.nullable().optional(),
}).strict();

// ── v0.4.0 — swaps AgentProfile_v0_3_0 for AgentProfile_v0_4_0. ─────────────
export const AgentProvisioningPayloadSchema_v0_4_0 = AgentProvisioningPayloadSchema_v0_3_0.extend({
  agentProfile: AgentProfilePayloadSchema_v0_4_0.optional(),
}).strict();

// ── v0.6.0 — swaps the agent block for AgentPayloadSchema_v0_6_0 (adds
//    `relloUserId`). agentProfile stays at v0.4.0. ─────────────────────────
// (v0.5.0 was infra-only — compositional exports + projectPayloadForVersion —
// with NO payload-shape change, so the next shape change is v0.6.0.)
export const AgentProvisioningPayloadSchema_v0_6_0 = AgentProvisioningPayloadSchema_v0_4_0.extend({
  agent: AgentPayloadSchema_v0_6_0,
}).strict();

// ── v0.7.0 — swaps the agent block for AgentPayloadSchema_v0_7_0 (adds
//    `roles` + `licenses`). agentProfile stays at v0.4.0. ───────────────────
export const AgentProvisioningPayloadSchema_v0_7_0 = AgentProvisioningPayloadSchema_v0_6_0.extend({
  agent: AgentPayloadSchema_v0_7_0,
}).strict();

// ── v0.7.1 — PROD-INCIDENT PATCH: swaps the agentProfile block for
//    AgentProfilePayloadSchema_v0_7_1 (corrects `aboutMeFacts` to the array
//    shape). `agent` block unchanged from v0.7.0. ───────────────────────────
export const AgentProvisioningPayloadSchema_v0_7_1 = AgentProvisioningPayloadSchema_v0_7_0.extend({
  agentProfile: AgentProfilePayloadSchema_v0_7_1.optional(),
}).strict();

// ── v0.9.0 — swaps the agent block for AgentPayloadSchema_v0_9_0 (13 identity
//    strings nullable: absent = no change, null = clear). agentProfile stays
//    at v0.7.1. ───────────────────────────────────────────────────────────
export const AgentProvisioningPayloadSchema_v0_9_0 = AgentProvisioningPayloadSchema_v0_7_1.extend({
  agent: AgentPayloadSchema_v0_9_0,
}).strict();

// ── v0.10.0 — swaps the agent block for AgentPayloadSchema_v0_10_0 (adds
//    `agent.loginless`). agentProfile stays at v0.7.1. ─────────────────────────
export const AgentProvisioningPayloadSchema_v0_10_0 = AgentProvisioningPayloadSchema_v0_9_0.extend({
  agent: AgentPayloadSchema_v0_10_0,
}).strict();

// ── v0.11.0 — swaps the agent block for AgentPayloadSchema_v0_11_0 (brokerage
//    identity on each licence facet). agentProfile stays at v0.7.1. ──────────
export const AgentProvisioningPayloadSchema_v0_11_0 = AgentProvisioningPayloadSchema_v0_10_0.extend({
  agent: AgentPayloadSchema_v0_11_0,
}).strict();

// ── v0.12.0 — swaps the branding block for TenantBrandingPayloadSchema_v0_12_0
//    (tenant logo + colours). agent stays at v0.11.0, agentProfile at v0.7.1. ──
export const AgentProvisioningPayloadSchema_v0_12_0 = AgentProvisioningPayloadSchema_v0_11_0.extend({
  tenantBranding: TenantBrandingPayloadSchema_v0_12_0,
}).strict();

// ── v0.13.0 — swaps the agent block for AgentPayloadSchema_v0_13_0 (adds
//    `agent.sponsorLenderAgentId`). tenantBranding stays at v0.12.0,
//    agentProfile at v0.7.1. ───────────────────────────────────────────────────
export const AgentProvisioningPayloadSchema_v0_13_0 = AgentProvisioningPayloadSchema_v0_12_0.extend({
  agent: AgentPayloadSchema_v0_13_0,
}).strict();

// ── v0.14.0 — swaps the agent block for AgentPayloadSchema_v0_14_0 (adds
//    `agent.isTenantOwner`). tenantBranding stays at v0.12.0, agentProfile at
//    v0.7.1. ───────────────────────────────────────────────────────────────────
export const AgentProvisioningPayloadSchema_v0_14_0 = AgentProvisioningPayloadSchema_v0_13_0.extend({
  agent: AgentPayloadSchema_v0_14_0,
}).strict();

// "Latest" alias points to newest compositional export. Preserved for
// backward-compatible imports per Build Plan Phase 1 step 2.
export const AgentProvisioningPayloadSchema = AgentProvisioningPayloadSchema_v0_14_0;

// Codified fallback for unprobed spokes (DL6).
export const BASELINE_SCHEMA_VERSION = "v0.3.0" as const;

// Heartbeat response value — the schema version this PACKAGE ships (DL1).
// Bumped at each release alongside `package.json` version.
export const PACKAGE_SCHEMA_VERSION = "v0.14.0" as const;

// Version registry — maps semver string → schema object. Consumed by
// projectPayloadForVersion. Add new versions here as they ship.
export const VERSIONED_SCHEMAS = {
  "v0.3.0": AgentProvisioningPayloadSchema_v0_3_0,
  "v0.4.0": AgentProvisioningPayloadSchema_v0_4_0,
  // v0.5.0 was an infra-only release (compositional versioned exports +
  // projectPayloadForVersion) — its payload SHAPE is identical to v0.4.0.
  // Registering it here maps a v0.5.0-pinned spoke to the correct schema
  // instead of silently falling back to BASELINE_SCHEMA_VERSION (v0.3.0),
  // which would wrongly strip the v0.4.0 PFP MLO fields from that spoke's
  // projected payload. (Latent gap before T5D — no spoke had reached v0.5.0
  // except those probed pre-fix; registered for correctness.)
  "v0.5.0": AgentProvisioningPayloadSchema_v0_4_0,
  "v0.6.0": AgentProvisioningPayloadSchema_v0_6_0,
  "v0.7.0": AgentProvisioningPayloadSchema_v0_7_0,
  "v0.7.1": AgentProvisioningPayloadSchema_v0_7_1,
  // v0.8.0 was a build-only release (build→compile) — its payload SHAPE is
  // identical to v0.7.1, and v0.8.0 spokes advertise PACKAGE_SCHEMA_VERSION
  // "v0.7.1". Registered so a spoke that ever reports "v0.8.0" is projected to
  // the v0.7.1 shape, not down to baseline.
  "v0.8.0": AgentProvisioningPayloadSchema_v0_7_1,
  "v0.9.0": AgentProvisioningPayloadSchema_v0_9_0,
  "v0.10.0": AgentProvisioningPayloadSchema_v0_10_0,
  "v0.11.0": AgentProvisioningPayloadSchema_v0_11_0,
  "v0.12.0": AgentProvisioningPayloadSchema_v0_12_0,
  "v0.13.0": AgentProvisioningPayloadSchema_v0_13_0,
  "v0.14.0": AgentProvisioningPayloadSchema_v0_14_0,
} as const;

export type SupportedSchemaVersion = keyof typeof VERSIONED_SCHEMAS;

export type AgentProvisioningPayload = z.infer<typeof AgentProvisioningPayloadSchema>;
export type AgentPayload = z.infer<typeof AgentPayloadSchema>;
export type AgentProfilePayload = z.infer<typeof AgentProfilePayloadSchema>;
export type TenantBrandingPayload = z.infer<typeof TenantBrandingPayloadSchema>;
export type WizardAnswerPayload = z.infer<typeof WizardAnswerPayloadSchema>;
export type AgentNotificationPreferencePayload = z.infer<typeof AgentNotificationPreferencePayloadSchema>;
