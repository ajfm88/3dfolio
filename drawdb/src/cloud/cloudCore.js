// 3dfolio-owned: pure cloud storage rules (revisions, queue, conflicts, toasts), no imports so Node can test it.
export const MESSAGES = {
  conflict:
    "This diagram was changed somewhere else. Reload the page to get the latest version. Changes made here since then are not saved to the cloud.",
  notLoaded: "This diagram was not loaded from the cloud. Reload the page and try again.",
  saveFailed: (message) => `Cloud save failed: ${message}`,
  loadFailed: (message) => `Could not load the diagram from the cloud: ${message}`,
  versionsNeedCloud:
    "Versions are kept for cloud diagrams only. This diagram is saved in this browser: move it to the cloud with the banner at the top of the editor, or use File > Save as to make a cloud copy.",
  shareNeedsCloud:
    "Only cloud diagrams can be shared. This diagram is saved in this browser: move it to the cloud with the banner at the top of the editor, or use File > Save as to make a cloud copy.",
  shareSnapshot:
    "Anyone with this link can open a copy of the diagram as it was when you opened this dialog. Open Share again to update the copy behind the link.",
  accessLost:
    "This diagram is no longer available to you: it was deleted, or you were removed from it. Changes made here are not saved to the cloud.",
  nowViewer:
    "You can now only view this diagram. Reload the page to see it read only. Changes made here are not saved to the cloud.",
  leaveTitle: "Leave diagram",
  leaveMessage:
    "You will lose access to this diagram until its owner invites you again. The diagram itself stays with its owner.",
  viewerCannotRecord: "Viewers can open and compare versions but cannot record them.",
};

export function serverMessage(error) {
  const message = error?.response?.data?.message;
  return typeof message === "string" && message ? message : null;
}

export const DIAGRAM_FIELDS = [
  "diagramId", "name", "database", "tables", "references", "notes",
  "areas", "views", "enums", "types", "sqlHeader", "pan", "zoom",
];

export function toRequestBody(payload) {
  const body = {};
  for (const key of DIAGRAM_FIELDS) {
    if (payload[key] !== undefined) body[key] = payload[key];
  }
  return body;
}

export function fromServerDiagram(data) {
  return {
    ...data,
    lastModified: new Date(data.lastModified),
    gistId: "",
    loadedFromGistId: "",
  };
}

export function statusOf(error) {
  return error?.response?.status ?? null;
}

export function authTransition(initialUserId, currentUserId) {
  if (initialUserId === undefined || currentUserId === undefined) return "none";
  if (initialUserId === currentUserId) return "none";
  if (currentUserId === null) return "signed-out";
  return "reload";
}

function codedError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function createCloudCore({ api, local, notify, onUserId }) {
  const revisions = new Map();
  const conflicted = new Set();
  const lastSaveError = new Map();
  const notLoadedNotified = new Set();
  const queues = new Map();
  const roles = new Map();
  const lost = new Set();
  let userId = null;
  let userIdRequest = null;

  // Tasks for one id run in call order; a failed task does not block the next.
  function enqueue(id, task) {
    const previous = queues.get(id) ?? Promise.resolve();
    const run = previous.catch(() => {}).then(task);
    const tail = run.catch(() => {});
    queues.set(id, tail);
    tail.then(() => {
      if (queues.get(id) === tail) queues.delete(id);
    });
    return run;
  }

  async function list() {
    const data = await api.list();
    userId = data.userId ?? null;
    for (const diagram of data.diagrams) roles.set(diagram.diagramId, diagram.role);
    onUserId(data.userId);
    return data.diagrams;
  }

  async function currentUserId() {
    if (userId !== null) return userId;
    userIdRequest ??= list().finally(() => {
      userIdRequest = null;
    });
    await userIdRequest;
    return userId;
  }

  function load(id) {
    return enqueue(id, async () => {
      let data;
      try {
        data = await api.get(id);
      } catch (error) {
        if (statusOf(error) === 404) return null;
        notify(MESSAGES.loadFailed(error.message), { sticky: false });
        return null;
      }
      revisions.set(id, data.revision);
      roles.set(id, data.role);
      lost.delete(id);
      conflicted.delete(id);
      lastSaveError.delete(id);
      notLoadedNotified.delete(id);
      return fromServerDiagram(data);
    });
  }

  function save(payload, { isNew } = {}) {
    const id = payload.diagramId;
    return enqueue(id, async () => {
      if (conflicted.has(id)) throw codedError(MESSAGES.conflict, "cloud-conflict");
      if (lost.has(id)) throw codedError(MESSAGES.accessLost, "cloud-access-lost");
      if (!isNew && (await local.has(id))) {
        await local.save(payload);
        return;
      }
      const body = toRequestBody(payload);
      const isUpdate = revisions.has(id);
      let request;
      if (isUpdate) {
        request = () => api.update(id, { ...body, baseRevision: revisions.get(id) });
      } else if (isNew) {
        request = () => api.create(body);
      } else {
        if (!notLoadedNotified.has(id)) {
          notLoadedNotified.add(id);
          notify(MESSAGES.notLoaded, { sticky: false });
        }
        throw codedError(MESSAGES.notLoaded, "cloud-not-loaded");
      }
      let response;
      try {
        response = await request();
      } catch (error) {
        const status = statusOf(error);
        if (status === 409) {
          conflicted.add(id);
          notify(MESSAGES.conflict, { sticky: true });
        } else if (isUpdate && (status === 403 || status === 404)) {
          lost.add(id);
          notify(status === 403 ? MESSAGES.nowViewer : MESSAGES.accessLost, { sticky: true });
        } else if ([400, 403, 404, 413].includes(status)) {
          const text = MESSAGES.saveFailed(error.message);
          if (lastSaveError.get(id) !== text) {
            notify(text, { sticky: false });
            lastSaveError.set(id, text);
          }
        }
        throw error;
      }
      revisions.set(id, response.revision);
      lastSaveError.delete(id);
    });
  }

  function forget(id) {
    revisions.delete(id);
    conflicted.delete(id);
    lastSaveError.delete(id);
    notLoadedNotified.delete(id);
    lost.delete(id);
    roles.delete(id);
  }

  async function leaveCloudDiagram(id) {
    const me = await currentUserId();
    try {
      await api.removeMember(id, me);
    } catch (error) {
      if (statusOf(error) !== 404) throw error;
    }
    forget(id);
  }

  function leave(id) {
    return enqueue(id, () => leaveCloudDiagram(id));
  }

  function remove(id) {
    return enqueue(id, async () => {
      if (await local.has(id)) {
        await local.remove(id);
        return;
      }
      const role = roles.get(id);
      if (role === "editor" || role === "viewer") {
        await leaveCloudDiagram(id);
        return;
      }
      try {
        await api.remove(id);
      } catch (error) {
        if (statusOf(error) !== 404) throw error;
      }
      forget(id);
    });
  }

  return { list, load, save, remove, leave, currentUserId };
}
