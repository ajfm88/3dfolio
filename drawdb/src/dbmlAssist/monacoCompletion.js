// 3dfolio-owned (D14): DBML autocomplete for every Monaco editor with language "dbml".
// setUpDBML() runs on each code editor mount, so the provider is registered once per Monaco
// instance and only the column type list follows the database of the editor mounted last.
import { dbToTypes } from "../data/datatypes";
import { COLUMN_TYPES, dbmlSuggestions } from "./completion.js";

const registered = new WeakSet();
let currentTypes = COLUMN_TYPES;

// drawDB's type names for this database, written the way the DBML view prints them.
export function typesFor(database) {
  const known = Object.keys(dbToTypes[database] || {})
    .map((type) => type.toLowerCase())
    .filter((type) => /^[a-z_][a-z0-9_]*$/.test(type));
  return known.length ? [...new Set(known)] : COLUMN_TYPES;
}

function itemKind(monaco, kind) {
  const kinds = monaco.languages.CompletionItemKind;
  switch (kind) {
    case "table":
      return kinds.Class;
    case "column":
      return kinds.Field;
    case "type":
      return kinds.TypeParameter;
    case "enum":
      return kinds.Enum;
    case "snippet":
      return kinds.Snippet;
    default:
      return kinds.Keyword;
  }
}

export function registerDbmlCompletion(monaco, database) {
  currentTypes = typesFor(database);
  if (registered.has(monaco)) return;
  registered.add(monaco);

  monaco.languages.registerCompletionItemProvider("dbml", {
    triggerCharacters: [".", "["],
    provideCompletionItems(model, position) {
      const offset = model.getOffsetAt(position);
      const result = dbmlSuggestions(model.getValue(), offset, { types: currentTypes });
      if (!result) return { suggestions: [] };

      const start = model.getPositionAt(result.from);
      const range = {
        startLineNumber: start.lineNumber,
        startColumn: start.column,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      };
      return {
        suggestions: result.items.map((item, index) => ({
          label: item.label,
          kind: itemKind(monaco, item.kind),
          detail: item.detail,
          insertText: item.insertText,
          insertTextRules:
            item.kind === "snippet"
              ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
              : undefined,
          range,
          sortText: String(index).padStart(4, "0"),
        })),
      };
    },
  });
}
