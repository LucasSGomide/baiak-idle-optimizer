import { environment } from '@/config/environment.config';

interface ApiRequest {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  params?: Record<string, unknown> | undefined;
  headers?: HeadersInit | undefined;
  data?: unknown;
  signal?: AbortSignal | undefined;
}

/**
 * The single fetch instance Orval generates against (`orval.config.ts` → override.mutator). Nothing
 * else in the app calls `fetch` directly — see architecture-web.md, Data access.
 */
export async function apiFetch<TResponse>({
  url,
  method,
  params,
  headers,
  data,
  signal,
}: ApiRequest): Promise<TResponse> {
  const target = new URL(`${environment.apiUrl}${url}`);

  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null) {
      target.searchParams.append(key, String(value));
    }
  }

  const response = await fetch(target.toString(), {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    ...(signal === undefined ? {} : { signal }),
  });

  if (!response.ok) {
    throw new Error(`${method} ${url} failed with ${String(response.status)}`);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return (await response.json()) as TResponse;
}
