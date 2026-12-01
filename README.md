# @rello-platform/agent-provisioning

Canonical zod schema for the Rello → spokes cascade payload (agent
provisioning), Wave 1 of PLATFORM CASCADING SETTINGS ARCHITECTURE.

Ships **schema-only** — no helpers, no network code. Spoke receivers
(via `@rello-platform/cascade::mirrorReceiver`) and the Rello-side
sender (via `@rello-platform/cascade::pushToSpokes`) import and parse
against the same exported schemas, so the contract cannot drift across
the cascade.

## Install

This package is published to GitHub Packages. The consuming repo
needs an `.npmrc`:

```
@rello-platform:registry=https://npm.pkg.github.com
```

Then:

```
npm install @rello-platform/agent-provisioning zod
```

### Peer dependencies

As of v0.1.1, `zod` is a **peer dependency** pinned to `^4.3.5` — the
consumer installs and resolves its own zod copy, so the schema files
in this package compile against the caller's zod. This eliminates the
dual-zod-in-bundle risk and matches the Rello CRM pin + the
`@rello-platform/oven-engagement` sibling pin so the cascade fleet
shares a single zod major across every receiver and sender. v0.1.0
declared zod under `dependencies@^3.23.0`; consumers should bump to
v0.1.1 to align peers.

## Usage

### Spoke side — validate inbound cascade body

```ts
import { mirrorReceiver } from "@rello-platform/cascade";
import { AgentProvisioningPayloadSchema } from "@rello-platform/agent-provisioning";
import { prisma } from "@/lib/prisma";

export const POST = mirrorReceiver(
  process.env.PROVISIONING_API_KEY!,
  AgentProvisioningPayloadSchema,
  async (parsed) => {
    await prisma.user.upsert({
      where: { relloAgentId_tenantId: { relloAgentId: parsed.agent.relloAgentId, tenantId: parsed.tenantId } },
      create: mapToUser(parsed),
      update: mapToUser(parsed),
    });
  },
);
```

### Rello side — validate before fan-out (defense in depth)

```ts
import { pushToSpokes } from "@rello-platform/cascade";
import { AgentProvisioningPayloadSchema, type AgentProvisioningPayload } from "@rello-platform/agent-provisioning";

const payload = {
  action: "update",
  physicalAddress: tenant.physicalAddress,
  tenantBranding: { terminology: ..., teamRoleCopy: ... },
  agent: { relloAgentId: ..., email: ..., ... },
  // agentProfile, wizardAnswers optional
};

// pushToSpokes injects { tenantId, syncedAt, force? } at the root,
// producing the full AgentProvisioningPayload shape on the wire.
const result = await pushToSpokes(tenantId, "agent", payload, { spokes });
```

### Wave 2 — Agent notification preferences (v0.2.0)

The cascade payload extends with an optional `agentNotificationPreference`
field carrying per-agent notification preferences (5 booleans: master
toggles + cadence). See `AgentNotificationPreferencePayloadSchema` in
`src/payload.ts`. Resolves D-14 per build doc § 8 Q5/Q9/Q10 locks
(Walk 2 2026-05-11).

### D-5 — Agent email signature (v0.3.0)

`AgentPayloadSchema` extends with optional+nullable `emailSignature` field
(Rello-canonical per build doc § 6 D-5 / Example 3). NS-side spoke-
canonical legacy column retired alongside in D-5.C-NS dispatch; other 9
spokes ACCEPT-AND-IGNORE the field via strict zod parse.

### Brokerage identity on the licence facets (v0.11.0)

`agent.licenses.mlo` and `agent.licenses.re` each gain six optional, nullable
fields, mirrored from the same Rello `AgentLicense` row as `firmName` /
`firmLicense` (design: `BUILD-|-WORKSTREAM/BROKERAGE-IDENTITY/DESIGN-BROKERAGE-IDENTITY-261127.md`):

| field | shape | meaning |
|---|---|---|
| `firmLegalName` | string | the licensed legal entity ("<trade name> is part of <X>") |
| `firmTradeNames` | string[] | trade names printed before "are part of"; empty = `[firmName]` |
| `firmStateLicenses` | { "ID": "MBL-…" } | the company's state licence numbers |
| `firmHqAddress` | string | the company's headquarters address |
| `firmStateDisclosureTokens` | { "TX": { token: value } } | remaining per-state disclosure tokens |
| `stateNumbers` | { "UT": "…" } | the agent's own state licence numbers (never the NMLS) |

State keys are two capital letters. Each field carries three meanings (the
v0.9.0 rule): **absent = no change, `null` = cleared in Rello, a value = set.**
A receiver never writes `?? null` for an absent key. Linked spokes show these
values read-only; Rello is the only editor.

`projectPayloadForVersion` now recurses into the `agent.licenses` facets, so a
spoke pinned below v0.11.0 receives each facet with exactly the keys its own
strict shape declares: byte-equal to its pre-v0.11.0 payload, with every
dropped key reported as `agent.licenses.<facet>.<key>` in `omittedFields`.

### Tenant logo + colours on the branding block (v0.12.0)

`tenantBranding` gains three optional, nullable fields, mirrored from Rello
`TenantBranding` (Platform KA prompt 2242, SETTINGS-CASCADE C4): `logoUrl`,
`primaryColor` and `accentColor`. A Rello branding save now re-pushes every
agent through the durable agent-mutation path, so these reach each app on that
push, not only on the tenant enable push. Same three meanings: **absent = no
change, `null` = cleared in Rello, a value = set.**

`projectPayloadForVersion` now recurses into `tenantBranding`, so a spoke pinned
below v0.12.0 (or unprobed, on the v0.3.0 baseline) receives the block with
only `terminology` + `teamRoleCopy`: byte-equal to its pre-v0.12.0 payload,
with each dropped key reported as `tenantBranding.<key>` in `omittedFields`.

### Tenant-owner flag on the agent block (v0.14.0)

`agent` gains one optional boolean, `isTenantOwner` (Platform KA prompt 2586, PFP
Gateway ask): whether the agent's linked Rello user holds an owner role in the
tenant. **Absent = no change; `true` / `false` = the sender's answer.** There is
no `null` meaning: a non-boolean, `null` included, is refused.

`agent` is already a nested key, so `projectPayloadForVersion` strips
`isTenantOwner` for every spoke pinned below v0.14.0 (or unprobed) and reports it
as `agent.isTenantOwner` in `omittedFields`: that spoke's payload is byte-equal
to its pre-v0.14.0 one. A body that never carried the key is unchanged.

## Exports

- `AgentProvisioningPayloadSchema` — the top-level wire contract.
- `AgentPayloadSchema` — the `agent` sub-object (required).
- `AgentProfilePayloadSchema` — the `agentProfile` sub-object (optional).
- `TenantBrandingPayloadSchema` — the `tenantBranding` sub-object (required).
- `WizardAnswerPayloadSchema` — single entry of the `wizardAnswers` array (optional).
- `AgentNotificationPreferencePayloadSchema` — the `agentNotificationPreference` sub-object (optional, nullable; added v0.2.0).

Each schema exports a matching `z.infer<>` TypeScript type:
`AgentProvisioningPayload`, `AgentPayload`, `AgentProfilePayload`,
`TenantBrandingPayload`, `WizardAnswerPayload`,
`AgentNotificationPreferencePayload`.

## Contract

- All schemas use `.strict()` — unknown fields cause `safeParse` to
  return `success: false`, surfacing as 400 at the spoke receiver via
  `@rello-platform/cascade::mirrorReceiver`. This closes the
  asymmetric-receiver drift class observed in pre-cascade spokes
  (D-7, D-8, D-9 in the build doc).
- Breaking change from the pre-cascade payload shape: top-level
  `relloTenantId` has been removed. `tenantId` is now injected at the
  body root by `@rello-platform/cascade::pushToSpokes`. Consumers must
  read `parsed.tenantId`, not `parsed.relloTenantId`.
- `action` is one of `"add" | "remove" | "update"`.
- `force` (optional) must be the literal `true` — `false` is rejected
  to keep the happy-path unambiguous; omit the field to keep stale
  rejection enabled at the receiver.
- `syncedAt` is an ISO 8601 datetime string injected by `pushToSpokes`.

## Sibling packages

- `@rello-platform/cascade` — the helper layer (pushToSpokes,
  mirrorReceiver) this schema feeds.
- `@rello-platform/oven-engagement` — sibling schema-only package
  for the Rello → The Oven engagement-config sync.

## License

UNLICENSED — internal Rello Platform use only.

## Local verification (pre-push hook)

CI (`ci.yml`) was retired 2026-05-24 (GH-Actions retirement workstream). Verification
now runs locally via a committed husky-style `.husky/pre-push` hook — the same
`tsc --noEmit && npm run compile && npm test` the workflow ran.

The hook is **not** auto-installed (no `prepare`/`postinstall` script — this is a
git-dep package and a lifecycle script would run in every consumer's install). Enable
it once per clone:

```sh
git config core.hooksPath .husky
```
