// 3dfolio-owned: names for DBML indexes declared without one.
// DBML (and dbdiagram.io) allows `indexes { (code) [unique] }` with no name, but drawDB
// flags an unnamed index as an issue and exports it to SQL without a name. utils/dbml/parse.js
// passes each table's parsed indexes through nameUnnamedIndices(), so a pasted dbdiagram.io
// schema gets stable names such as TaskType_code_key. Pure: no imports, no browser globals.

// Table name plus column names, then _key for a unique index and _idx otherwise
// (PostgreSQL's own default suffixes). Characters other than letters, digits and _
// become _, so expression indexes still give a usable identifier.
export function indexNameFor(tableName, fields, unique) {
  const parts = [tableName, ...(fields ?? [])]
    .map((part) => String(part ?? "").replace(/\W+/g, "_").replace(/^_+|_+$/g, ""))
    .filter(Boolean);
  return `${parts.join("_") || "index"}_${unique ? "key" : "idx"}`;
}

// Returns the indexes with every empty name filled. Named indexes keep their names; a
// generated name that is already taken in this table gets _2, _3 and so on. The same
// input always gives the same names, so re-reading unchanged DBML changes nothing.
export function nameUnnamedIndices(tableName, indices) {
  const taken = new Set(
    indices.map((index) => String(index.name ?? "").trim()).filter(Boolean),
  );
  return indices.map((index) => {
    if (String(index.name ?? "").trim() !== "") return index;
    const base = indexNameFor(tableName, index.fields, index.unique);
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base}_${n}`;
    taken.add(name);
    return { ...index, name };
  });
}
