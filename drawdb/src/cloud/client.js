// 3dfolio-owned: the page's one cloud API client and the public share reader, bound to VITE_API_URL.
import { API_URL } from "./config";
import { createCloudApi, createShareReader } from "./cloudApi";

export { SHARE_FILENAME, VERSION_FILENAME } from "./cloudApi";

export const cloudApi = createCloudApi({
  baseUrl: API_URL,
  getToken: () => window.Clerk?.session?.getToken(),
});

export const getShare = createShareReader({ baseUrl: API_URL });
