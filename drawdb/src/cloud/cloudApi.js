// 3dfolio-owned: axios clients for the /api/diagrams routes (Clerk session as a Bearer token) and the public /api/shares read.
import axios from "axios";

// File names inside the Gist-shaped version and share responses (server lib/diagramSnapshots.js).
export const SHARE_FILENAME = "share.json";
export const VERSION_FILENAME = "versionned.json";

function withServerMessage(http) {
  http.interceptors.response.use(
    (response) => response,
    (error) => {
      const message = error?.response?.data?.message;
      if (typeof message === "string" && message) error.message = message;
      return Promise.reject(error);
    },
  );
  return http;
}

export function createCloudApi({ baseUrl, getToken }) {
  const http = withServerMessage(axios.create({ baseURL: baseUrl }));

  http.interceptors.request.use(async (config) => {
    const token = await getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  const path = (id) => `/diagrams/${encodeURIComponent(id)}`;
  const versionsPath = (id) => `${path(id)}/versions`;

  return {
    list: async () => (await http.get("/diagrams")).data,
    get: async (id) => (await http.get(path(id))).data,
    create: async (body) => (await http.post("/diagrams", body)).data,
    update: async (id, body) => (await http.put(path(id), body)).data,
    remove: async (id) => {
      await http.delete(path(id));
    },
    listVersions: async (id, { limit, cursor } = {}) =>
      (
        await http.get(versionsPath(id), {
          params: { limit, ...(cursor ? { cursor } : {}) },
        })
      ).data,
    recordVersion: async (id, content) =>
      (await http.post(versionsPath(id), { content })).data,
    getVersion: async (id, versionId) =>
      (await http.get(`${versionsPath(id)}/${encodeURIComponent(versionId)}`))
        .data,
    compareVersions: async (id, versionA, versionB) =>
      (
        await http.get(
          `${versionsPath(id)}/${encodeURIComponent(versionA)}/compare/${encodeURIComponent(versionB)}`,
        )
      ).data,
    saveShare: async (id, content) =>
      (await http.put(`${path(id)}/share`, { content })).data,
    deleteShare: async (id) => {
      await http.delete(`${path(id)}/share`);
    },
    listMembers: async (id) => (await http.get(`${path(id)}/members`)).data,
    invite: async (id, { email, role }) =>
      (await http.post(`${path(id)}/invites`, { email, role })).data,
    revokeInvite: async (id, inviteId) =>
      (await http.delete(`${path(id)}/invites/${encodeURIComponent(inviteId)}`)).data,
    setMemberRole: async (id, userId, role) =>
      (await http.patch(`${path(id)}/members/${encodeURIComponent(userId)}`, { role })).data,
    removeMember: async (id, userId) =>
      (await http.delete(`${path(id)}/members/${encodeURIComponent(userId)}`)).data,
  };
}

export function createShareReader({ baseUrl }) {
  const http = withServerMessage(axios.create({ baseURL: baseUrl }));
  return async (shareId) => {
    if (!baseUrl) throw new Error("Shared diagrams are not available in this build");
    return (await http.get(`/shares/${encodeURIComponent(shareId)}`)).data;
  };
}
