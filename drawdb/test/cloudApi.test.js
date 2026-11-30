// 3dfolio-owned: tests for src/cloud/cloudApi.js against a local HTTP server (run with npm test).
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  SHARE_FILENAME,
  VERSION_FILENAME,
  createCloudApi,
  createShareReader,
} from "../src/cloud/cloudApi.js";

let server;
let baseUrl;
let seen;
let reply;

before(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      seen.push({
        method: req.method,
        url: req.url,
        authorization: req.headers.authorization ?? null,
        body: raw ? JSON.parse(raw) : null,
      });
      const { status = 200, body = { ok: true } } = reply(req) ?? {};
      if (status === 204) {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  seen = [];
  reply = () => ({ status: 200, body: { ok: true } });
});

const api = (token = "tok") =>
  createCloudApi({ baseUrl, getToken: async () => token });

test("file names match the server response keys", () => {
  assert.equal(SHARE_FILENAME, "share.json");
  assert.equal(VERSION_FILENAME, "versionned.json");
});

test("C2 diagram methods keep their paths, bodies and token", async () => {
  const client = api();
  await client.list();
  await client.get("d 1");
  await client.create({ diagramId: "d1" });
  await client.update("d1", { baseRevision: 2 });
  reply = () => ({ status: 204 });
  assert.equal(await client.remove("d1"), undefined);
  assert.deepEqual(
    seen.map((r) => [r.method, r.url, r.authorization]),
    [
      ["GET", "/api/diagrams", "Bearer tok"],
      ["GET", "/api/diagrams/d%201", "Bearer tok"],
      ["POST", "/api/diagrams", "Bearer tok"],
      ["PUT", "/api/diagrams/d1", "Bearer tok"],
      ["DELETE", "/api/diagrams/d1", "Bearer tok"],
    ],
  );
  assert.deepEqual(seen[2].body, { diagramId: "d1" });
  assert.deepEqual(seen[3].body, { baseRevision: 2 });
});

test("listVersions sends limit, sends cursor only when set, and returns the body", async () => {
  const body = { data: [{ version: "a".repeat(40) }], pagination: { cursor: null, hasMore: false } };
  reply = () => ({ body });
  const client = api();
  assert.deepEqual(await client.listVersions("d/1", { limit: 10, cursor: null }), body);
  await client.listVersions("d1", { limit: 1, cursor: "b".repeat(40) });
  await client.listVersions("d1", { limit: 10, cursor: "" });
  await client.listVersions("d1");
  assert.deepEqual(
    seen.map((r) => [r.method, r.url]),
    [
      ["GET", "/api/diagrams/d%2F1/versions?limit=10"],
      ["GET", `/api/diagrams/d1/versions?limit=1&cursor=${"b".repeat(40)}`],
      ["GET", "/api/diagrams/d1/versions?limit=10"],
      ["GET", "/api/diagrams/d1/versions"],
    ],
  );
});

test("recordVersion posts the content and returns the server answer", async () => {
  reply = () => ({ status: 201, body: { recorded: true, version: { version: "c".repeat(40) } } });
  const out = await api().recordVersion("d1", '{"tables":[]}');
  assert.deepEqual(out, { recorded: true, version: { version: "c".repeat(40) } });
  assert.deepEqual(seen[0], {
    method: "POST",
    url: "/api/diagrams/d1/versions",
    authorization: "Bearer tok",
    body: { content: '{"tables":[]}' },
  });
});

test("getVersion and compareVersions build their paths, including the null sentinel", async () => {
  const file = { data: { id: "v1", files: { [VERSION_FILENAME]: { content: "{}" } } } };
  reply = () => ({ body: file });
  const client = api();
  assert.deepEqual(await client.getVersion("d1", "v1"), file);
  reply = () => ({ body: { data: { contentA: "{}", contentB: "" } } });
  assert.deepEqual(await client.compareVersions("d1", "a1", "null"), {
    data: { contentA: "{}", contentB: "" },
  });
  assert.deepEqual(
    seen.map((r) => [r.method, r.url]),
    [
      ["GET", "/api/diagrams/d1/versions/v1"],
      ["GET", "/api/diagrams/d1/versions/a1/compare/null"],
    ],
  );
});

test("saveShare puts the content and deleteShare resolves undefined", async () => {
  reply = () => ({ status: 201, body: { shareId: "s".repeat(22), created: true } });
  const client = api();
  assert.deepEqual(await client.saveShare("d1", '{"tables":[]}'), {
    shareId: "s".repeat(22),
    created: true,
  });
  reply = () => ({ status: 204 });
  assert.equal(await client.deleteShare("d1"), undefined);
  assert.deepEqual(
    seen.map((r) => [r.method, r.url, r.body]),
    [
      ["PUT", "/api/diagrams/d1/share", { content: '{"tables":[]}' }],
      ["DELETE", "/api/diagrams/d1/share", null],
    ],
  );
});

test("a server message becomes the error message and the status stays readable", async () => {
  reply = () => ({ status: 413, body: { message: "Storage limit reached" } });
  await assert.rejects(api().recordVersion("d1", "{}"), (error) => {
    assert.equal(error.message, "Storage limit reached");
    assert.equal(error.response.status, 413);
    assert.equal(error.response.data.message, "Storage limit reached");
    return true;
  });
});

test("no token means no Authorization header", async () => {
  await api(null).listVersions("d1", { limit: 10 });
  assert.equal(seen[0].authorization, null);
});

test("the share reader sends no token and returns the Gist-shaped body", async () => {
  const body = { data: { id: "x", files: { [SHARE_FILENAME]: { content: "{}" } } } };
  reply = () => ({ body });
  const read = createShareReader({ baseUrl });
  assert.deepEqual(await read("abc/def"), body);
  assert.deepEqual(seen[0], {
    method: "GET",
    url: "/api/shares/abc%2Fdef",
    authorization: null,
    body: null,
  });
  reply = () => ({ status: 404, body: { message: "Share not found" } });
  await assert.rejects(read("missing"), (error) => {
    assert.equal(error.message, "Share not found");
    assert.equal(error.response.status, 404);
    return true;
  });
});

test("the share reader without a base URL rejects and sends nothing", async () => {
  await assert.rejects(createShareReader({ baseUrl: "" })("abc"), /not available/);
  assert.equal(seen.length, 0);
});

const memberRequests = [
  ["listMembers", ["d/1"], "GET", "members", null],
  ["invite", ["d/1", { email: "ana@example.com", role: "editor", ignored: true }], "POST",
    "invites", { email: "ana@example.com", role: "editor" }],
  ["revokeInvite", ["d/1", "i/1"], "DELETE", "invites/i%2F1", null],
  ["setMemberRole", ["d/1", "u/1", "viewer"], "PATCH", "members/u%2F1", { role: "viewer" }],
  ["removeMember", ["d/1", "u/1"], "DELETE", "members/u%2F1", null],
];

for (const [method, args, verb, path, body] of memberRequests) {
  test(`${method} sends the encoded path, token and expected body`, async () => {
    assert.deepEqual(await api()[method](...args), { ok: true });
    assert.deepEqual(seen, [{
      method: verb,
      url: `/api/diagrams/d%2F1/${path}`,
      authorization: "Bearer tok",
      body,
    }]);
  });
}

test("invite exposes the server's error message", async () => {
  reply = () => ({ status: 400, body: { message: "This email is already invited" } });
  await assert.rejects(
    api().invite("d1", { email: "ana@example.com", role: "viewer" }),
    { message: "This email is already invited" },
  );
});
