// 3dfolio-owned (D15): links the DBML view and the canvas, as dbdiagram-clone's editorNav does.
// - Cursor inside `Table X { }` while typing: table X becomes the selected table on the
//   canvas (blue border), without opening any editor.
// - A table selected on the canvas (or by the cursor): its block in the code is shaded, and
//   when the code editor does not have focus, the code scrolls to it if it is out of view.
// Used by components/EditorSidePanel/DBMLEditor.jsx: call onMount(editor) from its onMount.
import { useCallback, useEffect, useRef, useState } from "react";
import { ObjectType } from "../data/constants";
import { useDiagram, useSelect } from "../hooks";
import { tableBlockFor, tableNameAtOffset } from "./tableSync.js";

export const TABLE_HIGHLIGHT_CLASS = "dbml-table-highlight bg-sky-500/15";

export function useDbmlTableSync() {
  const { tables } = useDiagram();
  const { selectedElement, setSelectedElement } = useSelect();
  const [editor, setEditor] = useState(null);

  const decorationsRef = useRef(null);
  const revealedIdRef = useRef(null);
  const tablesRef = useRef(tables);
  tablesRef.current = tables;

  const onMount = useCallback(
    (mounted) => {
      decorationsRef.current = mounted.createDecorationsCollection();
      mounted.onDidChangeCursorPosition((event) => {
        // Only the person's own cursor moves count, not setValue or a reprint.
        if (!mounted.hasTextFocus()) return;
        const model = mounted.getModel();
        if (!model || model.isDisposed()) return;
        const name = tableNameAtOffset(model.getValue(), model.getOffsetAt(event.position));
        if (!name) return;
        const table = tablesRef.current.find((t) => t.name === name);
        if (!table) return;
        setSelectedElement((prev) =>
          prev.element === ObjectType.TABLE && prev.id === table.id
            ? prev
            : { ...prev, element: ObjectType.TABLE, id: table.id, open: false },
        );
      });
      setEditor(mounted);
    },
    [setSelectedElement],
  );

  useEffect(() => {
    const decorations = decorationsRef.current;
    if (!editor || !decorations) return;
    const model = editor.getModel();
    if (!model || model.isDisposed()) return;

    const table =
      selectedElement.element === ObjectType.TABLE
        ? tables.find((t) => t.id === selectedElement.id)
        : null;
    const block = table ? tableBlockFor(model.getValue(), table.name) : null;
    if (!block) {
      decorations.clear();
      revealedIdRef.current = null;
      return;
    }

    const start = model.getPositionAt(block.from);
    const end = model.getPositionAt(Math.max(block.from, block.to - 1));
    decorations.set([
      {
        range: {
          startLineNumber: start.lineNumber,
          startColumn: 1,
          endLineNumber: end.lineNumber,
          endColumn: 1,
        },
        options: { isWholeLine: true, className: TABLE_HIGHLIGHT_CLASS },
      },
    ]);

    // Scroll once per newly selected table, never while the person is typing.
    if (revealedIdRef.current !== table.id) {
      revealedIdRef.current = table.id;
      if (!editor.hasTextFocus()) editor.revealLineInCenterIfOutsideViewport(start.lineNumber);
    }
  }, [editor, selectedElement.element, selectedElement.id, tables]);

  return { onMount };
}
