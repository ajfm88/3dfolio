// 3dfolio-owned (D14). Context detection ported from dbdiagram-clone src/editor/completion.ts
// (https://github.com/msiShariful/dbdiagram-clone, MIT License, Copyright (c) 2026 msiShariful,
// see LICENSE-dbdiagram-clone.txt in this folder). The CodeMirror parts are replaced by the
// editor-neutral dbmlSuggestions(); monacoCompletion.js turns its result into Monaco items.
// Table, column and enum names are read from the DBML text itself (readSchema), so they work
// while the text does not parse yet. Pure: no Monaco, no React, no browser globals.
import { blankNoise, buildTableRanges } from "./sourceMap.js";

export const COLUMN_TYPES = [
  "int", "integer", "bigint", "smallint", "serial", "bigserial",
  "varchar", "char", "text",
  "boolean", "bool",
  "timestamp", "timestamptz", "datetime", "date", "time",
  "decimal", "numeric", "float", "double", "real",
  "json", "jsonb", "uuid", "blob", "bytea",
];

export const SETTING_OPTIONS = [
  "pk", "primary key", "unique", "not null", "null", "increment",
  "default: ", "note: ", "ref: ",
];

const BLOCK_OPENER_RE =
  /(table|enum|tablegroup|indexes|project|note|ref)\s*(?:"[^"]*"|[\w.]+)?\s*(?:as\s+\w+\s*)?(?:\[[^\]]*\]\s*)?\{$/i;

// Which block keyword encloses `pos`? Lowercase keyword, "?" for an unknown block, or null.
function enclosingBlock(blanked, pos) {
  const stack = [];
  for (let i = 0; i < pos; i++) {
    const ch = blanked[i];
    if (ch === "{") {
      const before = blanked.slice(blanked.lastIndexOf("\n", i) + 1, i + 1).trimEnd();
      const m = BLOCK_OPENER_RE.exec(before);
      stack.push(m ? m[1].toLowerCase() : "?");
    } else if (ch === "}") {
      stack.pop();
    }
  }
  return stack.length ? stack[stack.length - 1] : null;
}

// column-of-table: word(.word)? '.' partial-word at the cursor
const COLUMN_DOT_RE = /(?:([A-Za-z_]\w*)\s*\.\s*)?([A-Za-z_]\w*)\.\w*$/;

/**
 * What the cursor at `pos` is asking for: { kind, tableName?, schemaName? } with kind one of
 * settings, column-of-table, table-target, field-type, table-body, top-level, none.
 */
export function detectContext(text, pos) {
  const blanked = blankNoise(text);
  const lineStart = blanked.lastIndexOf("\n", pos - 1) + 1;
  const linePrefix = blanked.slice(lineStart, pos);

  // settings: an unclosed '[' on this line before the cursor
  const opens = (linePrefix.match(/\[/g) ?? []).length;
  const closes = (linePrefix.match(/\]/g) ?? []).length;
  if (opens > closes) {
    // inside an inline `ref:` setting, targets beat setting keywords
    const bracketStack = [];
    for (let i = 0; i < linePrefix.length; i++) {
      if (linePrefix[i] === "[") bracketStack.push(i);
      else if (linePrefix[i] === "]") bracketStack.pop();
    }
    const lastOpen = bracketStack.length ? bracketStack[bracketStack.length - 1] : -1;
    const segment = linePrefix.slice(lastOpen + 1);
    if (/ref\s*:[^,\]]*$/i.test(segment)) {
      const dm = COLUMN_DOT_RE.exec(segment);
      if (dm) return { kind: "column-of-table", tableName: dm[2], schemaName: dm[1] };
      if (/ref\s*:\s*[<>-]?\s*[\w."]*$/i.test(segment)) return { kind: "table-target" };
    }
    return { kind: "settings" };
  }

  const dotMatch = COLUMN_DOT_RE.exec(linePrefix);
  if (dotMatch) {
    return { kind: "column-of-table", tableName: dotMatch[2], schemaName: dotMatch[1] };
  }

  const block = enclosingBlock(blanked, pos);
  const trimmed = linePrefix.trimStart();

  // Ref targets: "Ref:", "Ref name:", or after a relation operator
  if (/^ref\b[^:]*:\s*[\w."]*$/i.test(trimmed)) return { kind: "table-target" };
  if (/[<>-]\s*[\w."]*$/.test(trimmed) && (block === "ref" || /^ref\b/i.test(trimmed) || block === null)) {
    return { kind: "table-target" };
  }
  if (block === "ref") return { kind: "table-target" };
  if (block === "tablegroup") return { kind: "table-target" };

  if (block === "table") {
    // field-type: exactly one word already typed, then whitespace, then the (partial) cursor word
    if (/^[A-Za-z_"][\w"]*\s+[\w()]*$/.test(trimmed)) return { kind: "field-type" };
    if (trimmed === "") return { kind: "table-body" };
    return { kind: "none" };
  }
  if (block === null) {
    if (/^[\w]*$/.test(trimmed)) return { kind: "top-level" };
    return { kind: "none" };
  }
  return { kind: "none" };
}

const FIELD_RE = /^("([^"]+)"|[A-Za-z_]\w*)\s+("[^"]+"|[A-Za-z_][\w.]*)/;
const ENUM_RE =
  /(^|\n)[ \t]*enum[ \t]+(?:(?:"[^"]+"|[A-Za-z_]\w*)[ \t]*\.[ \t]*)?("([^"]+)"|[A-Za-z_]\w*)[^\n{]*\{/gi;
const NOT_A_FIELD = new Set(["indexes", "note"]);
// A table that is not closed yet ends where the next top-level block starts.
const NEXT_BLOCK_RE = /^(?:(?:table|enum|tablegroup|project)\b[^{]*\{|ref\b[^:]*:)/i;

function readFields(blanked, range) {
  const body = blanked.slice(range.headerTo + 1, Math.max(range.headerTo + 1, range.to - 1));
  const fields = [];
  let depth = 0;
  for (const line of body.split("\n")) {
    const trimmed = line.trim();
    if (depth === 0 && NEXT_BLOCK_RE.test(trimmed)) break;
    if (depth === 0 && trimmed) {
      const m = FIELD_RE.exec(trimmed);
      if (m && !NOT_A_FIELD.has(m[1].toLowerCase())) {
        fields.push({ name: m[2] ?? m[1], type: m[3] });
      }
    }
    depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
    if (depth < 0) depth = 0;
  }
  return fields;
}

/** Tables (with fields) and enums named in the DBML text: { tables, enums }. */
export function readSchema(text) {
  const blanked = blankNoise(text);
  const tables = buildTableRanges(text).map((range) => ({
    name: range.name,
    schemaName: range.schemaName,
    alias: range.alias,
    fields: readFields(blanked, range),
  }));
  const enums = [];
  ENUM_RE.lastIndex = 0;
  let m;
  while ((m = ENUM_RE.exec(blanked)) !== null) {
    enums.push({ name: m[3] ?? m[2] });
  }
  return { tables, enums };
}

function tableItems(schema) {
  const out = [];
  for (const t of schema.tables) {
    if (!t.name) continue;
    out.push({
      label: t.name,
      kind: "table",
      detail: t.schemaName !== "public" ? t.schemaName : undefined,
      insertText: t.schemaName === "public" ? t.name : `${t.schemaName}.${t.name}`,
    });
    if (t.alias) {
      out.push({ label: t.alias, kind: "table", detail: `alias of ${t.name}`, insertText: t.alias });
    }
  }
  return out;
}

function resolveTable(schema, ctx) {
  return schema.tables.find((t) => {
    if (ctx.schemaName) return t.schemaName === ctx.schemaName && t.name === ctx.tableName;
    return t.name === ctx.tableName || t.alias === ctx.tableName;
  });
}

// Monaco snippet syntax. Only blocks drawDB's DBML view applies are offered
// (it does not read TableGroup or sticky Note blocks).
const TOP_SNIPPETS = [
  { label: "Table", kind: "snippet", detail: "block", insertText: "Table ${1:name} {\n\tid integer [pk]\n\t$0\n}" },
  { label: "Ref", kind: "snippet", detail: "relationship", insertText: "Ref: ${1:from_table}.${2:from_column} > ${3:to_table}.${4:to_column}" },
  { label: "Enum", kind: "snippet", detail: "block", insertText: "Enum ${1:name} {\n\t${2:value}\n}" },
];

const TABLE_BODY_SNIPPETS = [
  { label: "indexes", kind: "snippet", detail: "block", insertText: "indexes {\n\t(${1:columns})\n}" },
  { label: "Note", kind: "snippet", detail: "table note", insertText: "Note: '${1:text}'" },
];

/**
 * Suggestions for the cursor at `offset` in `text`, or null for none.
 * Returns { from, items }: `from` is the offset where the word being typed starts (the
 * replace range is from..offset). Each item is { label, kind, detail?, insertText }, kind one
 * of keyword, table, column, type, enum, snippet; snippet items use Monaco snippet syntax.
 * `explicit` is false for suggestions that opened by themselves: then nothing is offered
 * until a word has been started. `types` is the column type list (default COLUMN_TYPES).
 */
export function dbmlSuggestions(text, offset, { explicit = true, types = COLUMN_TYPES } = {}) {
  const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
  const word = /\w*$/.exec(text.slice(lineStart, offset))[0];
  const from = offset - word.length;
  if (!explicit && word === "") return null;

  const ctx = detectContext(text, offset);
  switch (ctx.kind) {
    case "settings":
      return { from, items: SETTING_OPTIONS.map((s) => ({ label: s, kind: "keyword", insertText: s })) };
    case "table-target":
      return { from, items: tableItems(readSchema(text)) };
    case "column-of-table": {
      const table = resolveTable(readSchema(text), ctx);
      if (!table) return null;
      return {
        from,
        items: table.fields.map((f) => ({ label: f.name, kind: "column", detail: f.type, insertText: f.name })),
      };
    }
    case "field-type": {
      const typeItems = types.map((t) => ({ label: t, kind: "type", insertText: t }));
      const enumItems = readSchema(text).enums.map((e) => ({
        label: e.name,
        kind: "enum",
        detail: "enum",
        insertText: e.name,
      }));
      return { from, items: [...typeItems, ...enumItems] };
    }
    case "top-level":
      return { from, items: TOP_SNIPPETS };
    case "table-body":
      return { from, items: TABLE_BODY_SNIPPETS };
    default:
      return null;
  }
}
