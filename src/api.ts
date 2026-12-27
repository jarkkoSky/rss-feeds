import type { Hit, Item, ItemPage, Status, Watch, WatchInput } from "../shared/types.ts";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No connection. Check the network and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new ApiError(data?.error ?? "The server did not answer properly. Try again.", res.status);
  return data as T;
}

export const api = {
  login: (password: string) => call<void>("POST", "/login", { password }),
  hits: () => call<Hit[]>("GET", "/hits"),
  items: (filter: Record<string, string>) => call<ItemPage>("GET", `/items?${new URLSearchParams(filter)}`),
  watches: () => call<Watch[]>("GET", "/watches"),
  status: () => call<Status>("GET", "/status"),
  saveWatch: (watch: WatchInput, id?: number) =>
    id === undefined ? call<Watch>("POST", "/watches", watch) : call<Watch>("PUT", `/watches/${id}`, watch),
  deleteWatch: (id: number) => call<void>("DELETE", `/watches/${id}`),
  preview: (watch: WatchInput) =>
    call<{ checked: number; found: number; examples: Item[] }>("POST", "/watches/preview", watch),
  subscribe: (subscription: PushSubscription) => call<void>("POST", "/subscriptions", subscription.toJSON()),
  unsubscribe: (endpoint: string) => call<void>("POST", "/subscriptions/remove", { endpoint }),
  testPush: () => call<{ accepted: number }>("POST", "/test-push"),
};
