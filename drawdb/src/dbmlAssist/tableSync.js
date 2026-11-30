// 3dfolio-owned (D15): which table a DBML offset is in, and where a table's block is.
// Built on sourceMap.js (ported from dbdiagram-clone, MIT). Pure: Node can load it.
import { buildTableRanges, tableAtPos } from "./sourceMap.js";

/** Name of the `Table ... { }` block that contains `offset`, or null. */
export function tableNameAtOffset(text, offset) {
  const range = tableAtPos(buildTableRanges(text), offset);
  return range ? range.name : null;
}

/**
 * Offsets of the first block for the table called `name`, or null: `from` is the start of
 * the `Table` line, `headerTo` its opening brace, `to` just past the closing brace.
 */
export function tableBlockFor(text, name) {
  const range = buildTableRanges(text).find((r) => r.name === name);
  return range ? { from: range.headerFrom, headerTo: range.headerTo, to: range.to } : null;
}
