import { env } from "../env";
import { MemoryStore } from "./memory";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";

const globalForStore = globalThis as unknown as { __rosarioStore?: Store };

/** Un solo almacén por proceso. En memoria sobrevive a las recargas de `next dev`. */
export function getStore(): Store {
  if (!globalForStore.__rosarioStore) {
    globalForStore.__rosarioStore = env.storeMode === "memory" ? new MemoryStore() : new SupabaseStore();
  }
  return globalForStore.__rosarioStore;
}

/** Solo para pruebas. */
export function setStore(store: Store | undefined): void {
  globalForStore.__rosarioStore = store;
}

export type { Store } from "./types";
