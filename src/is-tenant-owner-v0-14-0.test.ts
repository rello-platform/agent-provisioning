import { test } from "node:test";
import assert from "node:assert/strict";
import * as pkg from "./index.js";

// PFP Gateway ask 2026-12-01 (Platform KA prompt 2586): v0.14.0 adds the
// optional `agent.isTenantOwner` to the per-agent push. Rello's tenant enable
// push already sends it for PathfinderPro; the per-agent push did not, so 18 of
// 23 active PathfinderPro agents held a NULL owner flag.
//   key absent → the sender says nothing: NO CHANGE (a body without it parses
//                exactly as before, and a receiver that ignores it is untouched);
//   true/false → the sender's answer: SET the mirror.
// There is no null: the field is a plain optional boolean, so a non-boolean
// (including null) is refused the way the schema refuses other wrong types.
// Every schema is `.strict()`: a spoke pinned below v0.14.0 must never see it,
// so projectPayloadForVersion strips it (agent ∈ NESTED_KEYS) for every older or
// unprobed target.

const { AgentProvisioningPayloadSchema, VERSIONED_SCHEMAS, projectPayloadForVersion, PACKAGE_SCHEMA_VERSION } = pkg;
const schemas = VERSIONED_SCHEMAS as Record<string, { safeParse: (v: unknown) => { success: boolean } } | undefined>;
const S = (v: string) => {
  const s = schemas[v];
  if (!s) throw new Error(`schema ${v} is not registered`);
  return s;
};

const NEW = "v0.14.0";

const agent = (owner?: unknown) => ({
  relloAgentId: "agent_1",
  relloUserId: null,
  email: "owner-flag-agent@example.test",
  firstName: "Ana",
  lastName: "Agent",
  slug: "ana-agent",
  role: "AGENT",
  phone: null,
  emailSignature: null,
  roles: [],
  licenses: {},
  ...(owner === undefined ? {} : { isTenantOwner: owner }),
});
const payload = (owner?: unknown) => ({
  tenantId: "t_1",
  syncedAt: "2026-12-01T11:30:00.000Z",
  action: "add",
  physicalAddress: null,
  tenantBranding: { terminology: {}, teamRoleCopy: {} },
  agent: agent(owner),
});
const agentOf = (p: unknown) => (p as { agent: Record<string, unknown> }).agent;

test("v0.14.0 is registered and is the package's version and latest alias", () => {
  assert.equal(PACKAGE_SCHEMA_VERSION, NEW);
  assert.equal(VERSIONED_SCHEMAS[NEW as keyof typeof VERSIONED_SCHEMAS], AgentProvisioningPayloadSchema);
});

test("a v0.14.0 payload carrying isTenantOwner true or false parses and keeps it", () => {
  for (const value of [true, false]) {
    const r = S(NEW).safeParse(payload(value)) as { success: boolean; data?: unknown };
    assert.equal(r.success, true, `isTenantOwner ${String(value)} must parse`);
    assert.equal(agentOf(r.data).isTenantOwner, value);
  }
});

test("a body without isTenantOwner parses unchanged at v0.14.0 (the key stays absent)", () => {
  const r = S(NEW).safeParse(payload()) as { success: boolean; data?: unknown };
  assert.equal(r.success, true);
  assert.equal("isTenantOwner" in agentOf(r.data), false);
});

test("a non-boolean isTenantOwner is refused (string, number, null, object)", () => {
  for (const bad of ["true", "yes", 1, 0, null, {}, []]) {
    assert.equal(S(NEW).safeParse(payload(bad)).success, false, `isTenantOwner ${JSON.stringify(bad)} must be refused`);
  }
});

test("every older version's strict schema refuses agent.isTenantOwner (so an old spoke never sees it)", () => {
  const older = Object.keys(VERSIONED_SCHEMAS).filter((v) => v !== NEW);
  assert.ok(older.length >= 12, `older versions: ${older.join(",")}`);
  for (const v of older) {
    const projected = projectPayloadForVersion(payload(), v).projected;
    assert.equal(S(v).safeParse(projected).success, true, `${v}: the projected payload without the field parses`);
    const withField = { ...projected, agent: { ...agentOf(projected), isTenantOwner: true } };
    assert.equal(S(v).safeParse(withField).success, false, `${v} must not declare agent.isTenantOwner`);
  }
});

test("projection to every older (and an unprobed) version drops the field, reports it, and the result parses", () => {
  const targets: Array<string | null> = [...Object.keys(VERSIONED_SCHEMAS).filter((v) => v !== NEW), null, "v9.9.9"];
  for (const v of targets) {
    for (const value of [true, false]) {
      const out = projectPayloadForVersion(payload(value), v);
      assert.equal("isTenantOwner" in agentOf(out.projected), false, `${String(v)} (${String(value)}) kept the field`);
      assert.ok(out.omittedFields.includes("agent.isTenantOwner"), `${String(v)}: omittedFields ${out.omittedFields.join(",")}`);
      assert.equal(S(out.resolvedVersion).safeParse(out.projected).success, true, `${String(v)} projected payload must parse`);
    }
  }
});

test("projection of a body without the field to an older version is byte-equal to today's (nothing omitted)", () => {
  for (const v of Object.keys(VERSIONED_SCHEMAS).filter((x) => x !== NEW)) {
    const out = projectPayloadForVersion(payload(), v);
    assert.equal(out.omittedFields.includes("agent.isTenantOwner"), false, `${v} reported a field the body never carried`);
    assert.equal(JSON.stringify(agentOf(out.projected)).includes("isTenantOwner"), false);
  }
});

test("projection to v0.14.0 keeps true and false, and v0.13.0's sponsorLenderAgentId still rides with it", () => {
  for (const value of [true, false]) {
    const out = projectPayloadForVersion(payload(value), NEW);
    assert.equal(agentOf(out.projected).isTenantOwner, value);
    assert.deepEqual(out.omittedFields, []);
    assert.deepEqual(out.droppedNulls, []);
    assert.equal(S(NEW).safeParse(out.projected).success, true);
  }
  const both = { ...payload(true), agent: { ...agent(true), sponsorLenderAgentId: "agent_mlo_1" } };
  assert.equal(S(NEW).safeParse(both).success, true);
});
