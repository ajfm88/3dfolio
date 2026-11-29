// 3dfolio-owned: tests for src/dbmlAssist/indexNames.js (run with npm test).
import test from "node:test";
import assert from "node:assert/strict";
import { indexNameFor, nameUnnamedIndices } from "../src/dbmlAssist/indexNames.js";

test("a generated name is the table, the columns and _idx or _key", () => {
  assert.equal(indexNameFor("TaskType", ["code"], true), "TaskType_code_key");
  assert.equal(indexNameFor("UserRole", ["roleId"], false), "UserRole_roleId_idx");
  assert.equal(indexNameFor("Task", ["workOrderId", "sequenceNumber"], false), "Task_workOrderId_sequenceNumber_idx");
});

test("characters that are not letters, digits or _ become _", () => {
  assert.equal(indexNameFor("order items", ["lower(email)"], false), "order_items_lower_email_idx");
  assert.equal(indexNameFor("t", ["`created_at` desc"], false), "t_created_at_desc_idx");
  assert.equal(indexNameFor("", [], true), "index_key");
});

test("only unnamed indexes are named, named ones and other fields are kept", () => {
  const input = [
    { name: "", fields: ["code"], unique: true },
    { name: "ix_custom", fields: ["typeName"], unique: false },
    { name: "  ", fields: ["workOrderTypeId"], unique: false },
  ];
  const out = nameUnnamedIndices("TaskType", input);
  assert.deepEqual(out, [
    { name: "TaskType_code_key", fields: ["code"], unique: true },
    { name: "ix_custom", fields: ["typeName"], unique: false },
    { name: "TaskType_workOrderTypeId_idx", fields: ["workOrderTypeId"], unique: false },
  ]);
  assert.equal(input[0].name, "", "the input is not changed");
  assert.equal(out[1], input[1], "a named index is passed through as is");
});

test("names never repeat within a table, also against names written in the DBML", () => {
  const out = nameUnnamedIndices("TaskType", [
    { name: "TaskType_code_idx", fields: ["code"], unique: false },
    { name: "", fields: ["code"], unique: false },
    { name: "", fields: ["code"], unique: false },
  ]);
  assert.deepEqual(out.map((index) => index.name), [
    "TaskType_code_idx",
    "TaskType_code_idx_2",
    "TaskType_code_idx_3",
  ]);
});

test("the same input gives the same names, and an empty list stays empty", () => {
  const input = [
    { name: "", fields: ["a"], unique: false },
    { name: "", fields: ["b"], unique: true },
  ];
  assert.deepEqual(nameUnnamedIndices("t", input), nameUnnamedIndices("t", input));
  assert.deepEqual(nameUnnamedIndices("t", []), []);
});
