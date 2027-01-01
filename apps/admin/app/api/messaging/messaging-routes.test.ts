import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { GET as listCampaignsRoute } from "./campaigns/route";
import { POST as retryRoute } from "./retry/route";
import { POST as sendRoute } from "./send/route";

const SECRET = "messaging-test-secret";
const auth = { authorization: `Bearer ${SECRET}` };

function send(body: unknown, headers: Record<string, string> = auth) {
  return sendRoute(
    new Request("https://admin.example.test/api/messaging/send", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

function quiet(t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown } }) {
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "error", () => {});
}

const writesTo = (calls: FakeCall[], table: string) =>
  calls.filter((call) => call.method === "POST" && call.path === `/rest/v1/${table}`);

/** Campaign save succeeds and returns an id. */
function savingCampaigns(extra?: (call: FakeCall) => ReturnType<Parameters<typeof installFakePostgrest>[0]>) {
  return (call: FakeCall) => {
    const custom = extra?.(call);
    if (custom) return custom;
    if (call.method === "POST" && call.path === "/rest/v1/message_campaigns") return { status: 201, body: [{ id: "camp-1" }] };
    if (call.method === "POST" && call.path === "/rest/v1/message_recipients") return { status: 201 };
  };
}

describe("POST /api/messaging/send", () => {
  it("refuses requests without an admin session and sends nothing", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    quiet(t);
    const fake = installFakePostgrest(savingCampaigns());
    t.after(fake.restore);
    const res = await send({ text: "Hi", recipients: [{ phone: "03001234567" }] }, {});
    assert.equal(res.status, 401);
    const wrong = await send({ text: "Hi", recipients: [{ phone: "03001234567" }] }, { authorization: "Bearer nope" });
    assert.equal(wrong.status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("validates text, recipients and length before sending", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    quiet(t);
    const fake = installFakePostgrest(savingCampaigns());
    t.after(fake.restore);
    const cases: [unknown, RegExp][] = [
      [{ recipients: [{ phone: "03001234567" }] }, /text is required/i],
      [{ text: "   ", recipients: [{ phone: "03001234567" }] }, /text is required/i],
      [{ text: "Hi" }, /at least one recipient/i],
      [{ text: "Hi", recipients: [] }, /at least one recipient/i],
      [{ text: "x".repeat(4097), recipients: [{ phone: "03001234567" }] }, /too long/i],
      [{ text: "Hi", recipients: [{ phone: "12345" }, { phone: "abc" }, {}] }, /no valid pakistani/i],
    ];
    for (const [body, message] of cases) {
      const res = await send(body);
      assert.equal(res.status, 400, JSON.stringify(body).slice(0, 60));
      assert.match((await res.json()).error, message);
    }
    assert.equal(fake.calls.length, 0);
  });

  it("normalizes and de-duplicates numbers, personalizes {name} and saves the campaign report", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    const sent: string[] = [];
    t.mock.method(console, "info", (line: string) => sent.push(line));
    const fake = installFakePostgrest(savingCampaigns());
    t.after(fake.restore);
    const res = await send({
      name: "Eid sale",
      text: "Hi {name}, 10% off today",
      recipients: [
        { phone: "0300 1234567", name: "Ali" },
        { phone: "+92 300 1234567", name: "Ali again" },
        { phone: "3001234567" },
        { phone: "03111234567" },
        { phone: "not a number" },
      ],
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.campaignId, "camp-1");
    assert.deepEqual(json.totals, { total: 2, sent: 2, failed: 0 });
    assert.deepEqual(json.results.map((r: { phone: string }) => r.phone), ["+923001234567", "+923111234567"]);
    assert.equal(json.results[0].name, "Ali");
    assert.equal(sent.length, 2);
    assert.ok(sent.some((line) => line.includes("Hi Ali, 10% off today")));
    assert.ok(sent.some((line) => line.includes("Hi valued customer, 10% off today")));

    const campaign = writesTo(fake.calls, "message_campaigns")[0].body as Record<string, unknown>;
    assert.equal(campaign.name, "Eid sale");
    assert.equal(campaign.sent, 2);
    assert.equal(campaign.failed, 0);
    const rows = writesTo(fake.calls, "message_recipients")[0].body as { phone: string; status: string }[];
    assert.equal(rows.length, 2);
    assert.ok(rows.every((row) => row.status === "sent"));
  });

  it("records a per-recipient failure when the provider is not configured and never calls the provider", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: "whatsapp", WHATSAPP_PHONE_ID: undefined, WHATSAPP_TOKEN: undefined });
    quiet(t);
    const fake = installFakePostgrest(savingCampaigns());
    t.after(fake.restore);
    const res = await send({ text: "Hello", recipients: [{ phone: "03001234567" }, { phone: "03111234567" }] });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.deepEqual(json.totals, { total: 2, sent: 0, failed: 2 });
    assert.match(json.results[0].error, /not configured/i);
    assert.equal((writesTo(fake.calls, "message_campaigns")[0].body as { failed: number }).failed, 2);
  });

  it("still reports what was sent (status 500) when the campaign report cannot be saved", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    quiet(t);
    const fake = installFakePostgrest((call) => {
      if (call.path === "/rest/v1/message_campaigns") return { status: 500, body: { message: "db down" } };
    });
    t.after(fake.restore);
    const res = await send({ text: "Hello", recipients: [{ phone: "03001234567" }] });
    assert.equal(res.status, 500);
    const json = await res.json();
    assert.equal(json.ok, false);
    assert.deepEqual(json.totals, { total: 1, sent: 1, failed: 0 });
    assert.equal(json.results.length, 1);
  });
});

describe("POST /api/messaging/retry", () => {
  const retry = (body: unknown, headers: Record<string, string> = auth) =>
    retryRoute(new Request("https://admin.example.test/api/messaging/retry", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }));

  const campaignRow = { id: "camp-1", name: "Eid", text: "Hi {name}", sent: 1, failed: 1, queued: 0, created_at: "2026-12-01T00:00:00Z" };
  const recipients = [
    { phone: "+923001234567", name: "Ali", status: "sent", message_id: "m1", sent_at: "2026-12-01T00:00:00Z" },
    { phone: "+923111234567", name: "Sara", status: "failed", error: "boom" },
  ];
  const campaignReads = (call: FakeCall) => {
    if (call.method === "GET" && call.path === "/rest/v1/message_campaigns") return { body: [campaignRow] };
    if (call.method === "GET" && call.path === "/rest/v1/message_recipients") return { body: recipients };
    if (call.method === "PATCH" || call.method === "DELETE" || call.method === "POST") return { status: 204 };
  };

  it("requires admin access and a campaign id, and 404s for an unknown campaign", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    quiet(t);
    const fake = installFakePostgrest((call) => (call.path === "/rest/v1/message_campaigns" ? { body: [] } : undefined));
    t.after(fake.restore);
    assert.equal((await retry({ campaignId: "camp-1" }, {})).status, 401);
    assert.equal((await retry({})).status, 400);
    assert.equal((await retry({ campaignId: "missing" })).status, 404);
  });

  it("re-sends only the failed recipients and rewrites the report", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    const sent: string[] = [];
    t.mock.method(console, "info", (line: string) => sent.push(line));
    t.mock.method(console, "error", () => {});
    const fake = installFakePostgrest(campaignReads);
    t.after(fake.restore);
    const res = await retry({ campaignId: "camp-1" });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.resent, 1);
    assert.equal(json.stillFailed, 0);
    assert.equal(sent.length, 1);
    assert.ok(sent[0].includes("+923111234567"));
    const counts = fake.calls.find((call) => call.method === "PATCH")!.body as { sent: number; failed: number };
    assert.deepEqual(counts, { sent: 2, failed: 0, queued: 0 });
    const rewritten = writesTo(fake.calls, "message_recipients")[0].body as { phone: string; status: string }[];
    assert.deepEqual(rewritten.map((row) => row.status), ["sent", "sent"]);
  });

  it("does nothing when no recipient failed", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    quiet(t);
    const allSent = recipients.map((row) => ({ ...row, status: "sent", error: undefined }));
    const fake = installFakePostgrest((call) => {
      if (call.method === "GET" && call.path === "/rest/v1/message_campaigns") return { body: [campaignRow] };
      if (call.method === "GET" && call.path === "/rest/v1/message_recipients") return { body: allSent };
    });
    t.after(fake.restore);
    const res = await retry({ campaignId: "camp-1" });
    assert.deepEqual(await res.json(), { ok: true, resent: 0 });
    assert.equal(fake.calls.some((call) => call.method !== "GET"), false);
  });

  it("answers 500 when the refreshed report cannot be stored", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, MSG_PROVIDER: undefined });
    quiet(t);
    const fake = installFakePostgrest((call) => {
      if (call.method === "PATCH") return { status: 500, body: { message: "db down" } };
      return campaignReads(call);
    });
    t.after(fake.restore);
    const res = await retry({ campaignId: "camp-1" });
    assert.equal(res.status, 500);
    assert.equal((await res.json()).ok, false);
  });
});

describe("GET /api/messaging/campaigns", () => {
  it("requires admin access and returns campaigns with their recipients", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest((call) => {
      if (call.path === "/rest/v1/message_campaigns") return { body: [{ id: "c1", text: "Hi", sent: 1, failed: 0, queued: 0, created_at: "2026-12-01T00:00:00Z" }] };
      if (call.path === "/rest/v1/message_recipients") return { body: [{ phone: "+923001234567", status: "sent" }] };
    });
    t.after(fake.restore);
    const denied = await listCampaignsRoute(new Request("https://admin.example.test/api/messaging/campaigns"));
    assert.equal(denied.status, 401);
    const res = await listCampaignsRoute(new Request("https://admin.example.test/api/messaging/campaigns", { headers: auth }));
    const json = await res.json();
    assert.equal(json.campaigns.length, 1);
    assert.equal(json.campaigns[0]._id, "c1");
    assert.equal(json.campaigns[0].recipients[0].phone, "+923001234567");
  });
});
