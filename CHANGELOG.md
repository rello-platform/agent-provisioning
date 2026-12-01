# Changelog

Earlier releases are described in their merge commits (`git log`) and in README.md.

## v0.14.0 — `agent.isTenantOwner` (draft; untagged)

- `agent` gains `isTenantOwner`: `z.boolean().optional()`, whether the agent's linked Rello
  user holds an owner role in the tenant. Rello's tenant enable push already carried it for
  PathfinderPro; the per-agent push did not, and 18 of 23 active PathfinderPro agents held a
  NULL owner flag. PFP Gateway ask 2026-12-01, Platform KA prompt 2586. Absent = no change;
  `true` / `false` = the sender's answer. There is no `null`: a non-boolean (including
  `null`) is refused like any other wrong type.
- New exports: `AgentPayloadSchema_v0_14_0`, `AgentProvisioningPayloadSchema_v0_14_0`.
  `VERSIONED_SCHEMAS["v0.14.0"]`; the latest aliases (`AgentPayloadSchema`,
  `AgentProvisioningPayloadSchema`) and `PACKAGE_SCHEMA_VERSION` move to v0.14.0.
- No projection change: `agent` is already in `NESTED_KEYS`, so a spoke pinned v0.3.0–
  v0.13.0, or unprobed, has the key stripped and reported in `omittedFields` (pinned by
  `src/is-tenant-owner-v0-14-0.test.ts`). Every schema stays `.strict()`. A body without the
  key parses and projects exactly as it did at v0.13.0.

## v0.13.0 — `agent.sponsorLenderAgentId` (draft; untagged)

- `agent` gains `sponsorLenderAgentId`: `z.string().min(1).nullable().optional()`, the
  Rello Agent.id of the loan officer sponsoring this agent's Home Insight seat (absent =
  no change, `null` = no sponsor / cleared, a value = set). Home Insight HI-55 (spec
  RELLO-HOME-INSIGHT §9; KA ruling 2026-11-28 09:24Z: the field goes through this
  package, never merged in after a parse).
- New exports: `AgentPayloadSchema_v0_13_0`, `AgentProvisioningPayloadSchema_v0_13_0`.
  `VERSIONED_SCHEMAS["v0.13.0"]`; the latest aliases (`AgentPayloadSchema`,
  `AgentProvisioningPayloadSchema`) and `PACKAGE_SCHEMA_VERSION` move to v0.13.0.
- No projection change: `agent` is already in `NESTED_KEYS`, so a spoke pinned v0.3.0–
  v0.12.0, or unprobed, has the key stripped and reported in `omittedFields` (pinned by
  `src/sponsor-lender-agent-id-v0-13-0.test.ts`). Every schema stays `.strict()`.

## v0.12.0 — tenant logo + colours on the branding block (unreleased)

- `tenantBranding` gains `logoUrl`, `primaryColor` and `accentColor`: all optional and
  nullable (absent = no change, `null` = cleared, a value = set). Mirrored from Rello
  `TenantBranding`, so a branding save reaches every app on the durable agent push.
  Platform KA prompt 2242 (SETTINGS-CASCADE C4; ruling on a5-2236 BLOCKER 1).
- New exports: `TenantBrandingPayloadSchema_v0_3_0` (the frozen pre-v0.12.0 block),
  `TenantBrandingPayloadSchema_v0_12_0`, `AgentProvisioningPayloadSchema_v0_12_0`,
  `TENANT_BRANDING_FIELDS_V0_12_0`. `VERSIONED_SCHEMAS["v0.12.0"]`; the latest aliases
  (`TenantBrandingPayloadSchema`, `AgentProvisioningPayloadSchema`) and
  `PACKAGE_SCHEMA_VERSION` move to v0.12.0.
- `projectPayloadForVersion` recurses into `tenantBranding`. Before this the block rode to
  a spoke whole: any new branding key would have 400'd every strict receiver pinned below
  the producer. A spoke pinned v0.3.0–v0.11.0, or unprobed, now receives byte-for-byte its
  pre-v0.12.0 payload (pinned by `src/tenant-branding-v0-12-0.test.ts`).

## v0.11.0 — brokerage identity on the licence facets (unreleased)

- `agent.licenses.mlo` / `agent.licenses.re` gain `firmLegalName`, `firmTradeNames`,
  `firmStateLicenses`, `firmHqAddress`, `firmStateDisclosureTokens` and `stateNumbers`:
  all optional and nullable (absent = no change, `null` = cleared, a value = set).
  Platform KA prompt 2140; design DESIGN-BROKERAGE-IDENTITY-261127.md §2, §4.1.
- New exports: `AgentPayloadSchema_v0_11_0`, `AgentProvisioningPayloadSchema_v0_11_0`,
  `LICENCE_FACET_FIELDS_V0_11_0`. `VERSIONED_SCHEMAS["v0.11.0"]`; the latest aliases and
  `PACKAGE_SCHEMA_VERSION` move to v0.11.0.
- `projectPayloadForVersion` recurses into `agent.licenses` facets. Before this, the
  facets rode to a spoke whole: any new facet key would have 400'd every strict receiver
  pinned below the producer. A spoke pinned v0.7.0–v0.10.0 now receives byte-for-byte its
  pre-v0.11.0 payload (pinned by `src/brokerage-identity-v0-11-0.test.ts`).
