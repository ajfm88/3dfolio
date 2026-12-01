// 3dfolio-owned: which diagram the signed-in editor root opens.
export function latestDiagramId(cloudDiagrams, localLatest) {
  let latestId = null;
  let latestTime = -Infinity;

  for (const diagram of [...(cloudDiagrams ?? []), localLatest]) {
    if (!diagram?.diagramId || diagram.lastModified == null) continue;
    const time = new Date(diagram.lastModified).getTime();
    if (time > latestTime) {
      latestId = diagram.diagramId;
      latestTime = time;
    }
  }

  return latestId;
}
