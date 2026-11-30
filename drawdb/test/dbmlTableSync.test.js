// 3dfolio-owned (D15): tests for src/dbmlAssist/tableSync.js (run with npm test).
import test from "node:test";
import assert from "node:assert/strict";
import { tableBlockFor, tableNameAtOffset } from "../src/dbmlAssist/tableSync.js";

const TEXT = [
  "Table users {",
  "\tid integer [pk]",
  "\tname varchar [note: 'Table fake { x int }']",
  "}",
  "",
  'Table "order items" {',
  "\tid integer",
  "\tindexes {",
  "\t\t(id)",
  "\t}",
  "}",
  "",
  "// Table ghost { id int }",
  "Ref: users.id < \"order items\".id",
  "",
].join("\n");

const at = (needle, extra = 0) => TEXT.indexOf(needle) + extra;

test("an offset inside a table block gives that table's name", () => {
  assert.equal(tableNameAtOffset(TEXT, at("id integer [pk]")), "users");
  assert.equal(tableNameAtOffset(TEXT, at("Table users")), "users");
  assert.equal(tableNameAtOffset(TEXT, at("(id)")), "order items");
  assert.equal(tableNameAtOffset(TEXT, at("Table fake")), "users");
});

test("an offset outside every table, or in a comment, gives null", () => {
  assert.equal(tableNameAtOffset(TEXT, at("Ref:")), null);
  assert.equal(tableNameAtOffset(TEXT, at("ghost")), null);
  assert.equal(tableNameAtOffset(TEXT, TEXT.length), null);
  assert.equal(tableNameAtOffset("", 0), null);
  const afterUsers = TEXT.indexOf("}\n\nTable") + 1;
  assert.equal(tableNameAtOffset(TEXT, afterUsers), null, "just past the closing brace");
});

test("tableBlockFor finds a block by name, including quoted names", () => {
  const users = tableBlockFor(TEXT, "users");
  assert.equal(TEXT.slice(users.from, users.headerTo + 1), "Table users {");
  assert.equal(TEXT.slice(users.to - 1, users.to), "}");
  const items = tableBlockFor(TEXT, "order items");
  assert.ok(TEXT.slice(items.from, items.to).includes("indexes {"));
  assert.equal(TEXT.slice(items.to - 1, items.to), "}");
});

test("tableBlockFor gives null for an unknown or commented-out table", () => {
  assert.equal(tableBlockFor(TEXT, "ghost"), null);
  assert.equal(tableBlockFor(TEXT, "Users"), null, "names are case-sensitive, as drawDB's are");
  assert.equal(tableBlockFor("", "users"), null);
});
