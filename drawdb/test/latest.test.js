// 3dfolio-owned: verify how the editor chooses the latest diagram.
import assert from "node:assert/strict";
import test from "node:test";
import { latestDiagramId } from "../src/cloud/latest.js";

test("the newest cloud diagram wins across an unsorted list and local storage", () => {
  const cloud = [
    { diagramId: "old", lastModified: "2026-11-28T00:00:00Z" },
    { diagramId: "newest", lastModified: "2026-11-30T00:00:00Z" },
    { diagramId: "older", lastModified: "2026-11-27T00:00:00Z" },
  ];
  const local = {
    diagramId: "local",
    lastModified: new Date("2026-11-29T00:00:00Z"),
  };

  assert.equal(latestDiagramId(cloud, local), "newest");
});

test("the newest local diagram wins when its Date is later than the cloud ISO timestamp", () => {
  const cloud = [{ diagramId: "cloud", lastModified: "2026-11-30T08:00:00Z" }];
  const local = {
    diagramId: "local",
    lastModified: new Date("2026-11-30T09:01:00+01:00"),
  };

  assert.equal(latestDiagramId(cloud, local), "local");
  assert.equal(latestDiagramId(undefined, local), "local");
});

test("the cloud diagram wins when both timestamps represent the same instant", () => {
  const cloud = [{ diagramId: "cloud", lastModified: "2026-11-30T08:00:00Z" }];
  const local = {
    diagramId: "local",
    lastModified: new Date("2026-11-30T00:00:00-08:00"),
  };

  assert.equal(latestDiagramId(cloud, local), "cloud");
});

test("empty, null and undefined inputs return null", () => {
  assert.equal(latestDiagramId([], null), null);
  assert.equal(latestDiagramId(null, null), null);
  assert.equal(latestDiagramId(), null);
});

test("entries without ids or valid timestamps are skipped", () => {
  const cloud = [
    null,
    { lastModified: "2026-11-30T00:00:00Z" },
    { diagramId: "invalid", lastModified: "invalid" },
    { diagramId: "missing", lastModified: null },
    { diagramId: "valid", lastModified: "1969-12-31T00:00:00Z" },
  ];
  const local = { diagramId: "local", lastModified: new Date(NaN) };

  assert.equal(latestDiagramId(cloud, local), "valid");
  assert.equal(latestDiagramId(cloud.slice(0, -1), local), null);
});
