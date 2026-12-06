import { cached } from "@/lib/cache";
export const cache = <T,>(key: string, loader: () => Promise<T>) => cached(key, 60, loader);
