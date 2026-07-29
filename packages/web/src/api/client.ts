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
 * The status is data, not prose. A screen that has to tell an expired token (401) from a failing
 * game API (502) cannot do it by reading a message string, and this is the only place that still
 * knows the number.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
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

  // Only a request that carries a body declares its type. Fastify rejects
  // `Content-Type: application/json` with nothing after it — "Body cannot be empty when
  // content-type is set to 'application/json'" — which is what a bodyless POST like
  // `/characters/snapshot` used to send.
  const response = await fetch(target.toString(), {
    method,
    headers: { ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    ...(signal === undefined ? {} : { signal }),
  });

  if (!response.ok) {
    throw new ApiError(response.status, `${method} ${url} failed with ${String(response.status)}`);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return (await response.json()) as TResponse;
}
