// 3dfolio-owned (D14): tests for src/dbmlAssist (run with npm test). The cases follow
// dbdiagram-clone's completion.test.ts and sourceMap.test.ts (MIT), adapted to node:test.
import test from "node:test";
import assert from "node:assert/strict";
import {
  blankNoise,
  buildTableRanges,
  rangeForTable,
  tableAtPos,
} from "../src/dbmlAssist/sourceMap.js";
import {
  COLUMN_TYPES,
  dbmlSuggestions,
  detectContext,
  readSchema,
} from "../src/dbmlAssist/completion.js";

const SCHEMA_SRC = [
  "Table users {",
  "  id integer [pk]",
  "  name varchar",
  "}",
  "Table posts as P {",
  "  id integer [pk]",
  "  author_id integer",
  "}",
  "Enum status {",
  "  active",
  "  archived",
  "}",
  "Ref: posts.author_id > users.id",
  "",
].join("\n");

// `doc` holds one '|' marking the cursor. The schema is appended after the cursor text so
// the names exist in the same document, as they do in the DBML view.
function at(docWithCursor) {
  const pos = docWithCursor.indexOf("|");
  return { text: docWithCursor.replace("|", ""), pos };
}

function kindAt(docWithCursor) {
  const { text, pos } = at(docWithCursor);
  return detectContext(text, pos).kind;
}

function labels(docWithCursor, options) {
  const { text, pos } = at(`${SCHEMA_SRC}${docWithCursor}`);
  const result = dbmlSuggestions(text, pos, options);
  return result ? result.items.map((item) => item.label) : [];
}

test("blankNoise blanks comments and single-quoted strings and keeps length and newlines", () => {
  const src = "Table a { // brace }\n  n text [note: 'x } y']\n}";
  const out = blankNoise(src);
  assert.equal(out.length, src.length);
  assert.equal(out.split("\n").length, 3);
  assert.ok(!out.includes("brace"));
  assert.ok(!out.includes("x } y"));
  assert.ok(out.includes("Table a {"));
});

test("blankNoise blanks triple-quoted strings and keeps double-quoted identifiers", () => {
  const out = blankNoise("Note: '''\n{ not a brace }\n'''\nTable b { }");
  assert.ok(!out.includes("not a brace"));
  assert.ok(out.includes("Table b"));
  assert.ok(blankNoise('Table "order items" { }').includes("order items"));
});

test("buildTableRanges finds tables, aliases and extents, and skips commented tables", () => {
  const src = [
    "Table users {",
    "  id integer [pk]",
    "}",
    "",
    "Table shop.orders as O {",
    "  note text [note: 'has } brace']",
    "  indexes {",
    "    (id)",
    "  }",
    "}",
    "// Table ghost { }",
    "Enum status { active }",
  ].join("\n");
  const ranges = buildTableRanges(src);
  assert.deepEqual(ranges.map((r) => r.tableId), ["public.users", "shop.orders"]);
  const orders = ranges[1];
  assert.equal(orders.alias, "O");
  assert.ok(src.slice(orders.headerFrom, orders.headerTo).includes("Table shop.orders as O"));
  assert.ok(src.slice(orders.from, orders.to).includes("indexes {"));
  assert.equal(src.slice(orders.to - 1, orders.to), "}");
  assert.equal(tableAtPos(ranges, src.indexOf("id integer"))?.tableId, "public.users");
  assert.equal(tableAtPos(ranges, src.indexOf("Enum")), null);
  assert.equal(rangeForTable(ranges, "shop.orders")?.alias, "O");
  assert.equal(rangeForTable(ranges, "public.nope"), null);
  assert.equal(buildTableRanges('Table "order items" {\n  id int\n}')[0].tableId, "public.order items");
});

test("readSchema reads tables, fields and enums from text that does not parse yet", () => {
  const schema = readSchema(
    [
      "Table users {",
      "  id integer [pk, note: 'Table fake { x int }']",
      '  "full name" varchar(100)',
      "  indexes {",
      "    (id) [unique]",
      "  }",
      "  Note: 'people'",
      "}",
      "Table broken {",
      "  code varchar",
      "  half",
      "Enum \"order status\" { open }",
    ].join("\n"),
  );
  assert.deepEqual(
    schema.tables.map((t) => [t.name, t.fields.map((f) => f.name)]),
    [
      ["users", ["id", "full name"]],
      ["broken", ["code"]],
    ],
  );
  assert.equal(schema.tables[0].fields[1].type, "varchar");
  assert.deepEqual(schema.enums, [{ name: "order status" }]);
});

test("detectContext finds settings, table targets, columns and types", () => {
  assert.equal(kindAt("Table t {\n  id integer [p|\n}"), "settings");
  assert.equal(kindAt("Ref: |"), "table-target");
  assert.equal(kindAt("Ref: posts.author_id > |"), "table-target");
  const { text, pos } = at("Ref: posts.|");
  assert.deepEqual(detectContext(text, pos), { kind: "column-of-table", tableName: "posts", schemaName: undefined });
  assert.equal(kindAt("Table t {\n  title va|\n}"), "field-type");
  assert.equal(kindAt("Table t {\n  |\n}"), "table-body");
  assert.equal(kindAt("Table t {\n  id int\n}\n|"), "top-level");
  assert.equal(kindAt("TableGroup core {\n  |\n}"), "table-target");
  assert.equal(kindAt("Table t {\n  ti|\n}"), "none");
});

test("detectContext copes with a long table header", () => {
  const header =
    "Table ecommerce_analytics.customer_order_history_archive_partitions as coh [headercolor: #3498DB] {";
  assert.equal(kindAt(`${header}\n  |\n}`), "table-body");
  assert.equal(kindAt(`${header}\n  col |\n}`), "field-type");
});

test("setting keywords inside brackets", () => {
  const ls = labels("Table t {\n  id integer [|]\n}");
  for (const keyword of ["pk", "not null", "increment", "ref: "]) assert.ok(ls.includes(keyword), keyword);
});

test("table names and aliases after Ref: and after a relation operator", () => {
  assert.deepEqual(labels("Ref: |"), ["users", "posts", "P"]);
  assert.deepEqual(labels("Ref: posts.author_id > |"), ["users", "posts", "P"]);
});

test("columns after table-dot, resolving aliases", () => {
  assert.deepEqual(labels("Ref: posts.|"), ["id", "author_id"]);
  assert.deepEqual(labels("Ref: P.|"), ["id", "author_id"]);
  assert.deepEqual(labels("Ref: users.|"), ["id", "name"]);
  assert.deepEqual(labels("Ref: nope.|"), []);
});

test("inline ref settings offer tables and columns", () => {
  assert.deepEqual(labels("Table t {\n  author_id integer [ref: > posts.|]\n}"), ["id", "author_id"]);
  assert.ok(labels("Table t {\n  author_id integer [ref: > |]\n}").includes("users"));
  assert.ok(labels("Table t {\n  x integer [ref: |]\n}").includes("users"));
});

test("column types plus enum names in the type position, with a custom type list", () => {
  const ls = labels("Table t {\n  col |\n}");
  assert.ok(ls.includes("varchar"));
  assert.ok(ls.includes("timestamp"));
  assert.ok(ls.includes("status"));
  assert.equal(ls.length, COLUMN_TYPES.length + 1);
  assert.deepEqual(labels("Table t {\n  col |\n}", { types: ["int4"] }), ["int4", "status"]);
});

test("block snippets at top level and in a table body, in Monaco snippet syntax", () => {
  assert.deepEqual(labels("|"), ["Table", "Ref", "Enum"]);
  assert.deepEqual(labels("Table t {\n  |\n}"), ["indexes", "Note"]);
  const { text, pos } = at("Ta|");
  const table = dbmlSuggestions(text, pos).items.find((item) => item.label === "Table");
  assert.equal(table.kind, "snippet");
  assert.equal(table.insertText, "Table ${1:name} {\n\tid integer [pk]\n\t$0\n}");
});

test("the replace range starts at the word being typed", () => {
  const { text, pos } = at("Table t {\n  col varc|\n}");
  const result = dbmlSuggestions(text, pos);
  assert.equal(text.slice(result.from, pos), "varc");
});

test("nothing in the field-name position, and nothing unasked before a word starts", () => {
  assert.deepEqual(labels("Table t {\n  ti|\n}"), []);
  assert.equal(dbmlSuggestions("Ref: ", 5, { explicit: false }), null);
  assert.ok(dbmlSuggestions(`${SCHEMA_SRC}Ref: u`, SCHEMA_SRC.length + 6, { explicit: false }).items.length > 0);
});

test("comments and strings do not open blocks or count as names", () => {
  assert.equal(kindAt("// Table x {\n|"), "top-level");
  assert.deepEqual(labels("Table t {\n  id int [note: '|']\n}").includes("pk"), true);
  assert.deepEqual(readSchema("// Table ghost {\n//  id int\n// }").tables, []);
});
