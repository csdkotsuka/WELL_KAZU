export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const noCacheHeaders: Record<string, string> = {
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
  };
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers:
      init?.body instanceof FormData
        ? { ...noCacheHeaders, ...init.headers }
        : { 'Content-Type': 'application/json', ...noCacheHeaders, ...init?.headers },
  });

  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'request_failed',
      json?.error?.message ?? '通信エラーが発生しました',
    );
  }
  if (!json || !('data' in json)) {
    throw new ApiClientError(res.status, 'invalid_response', '応答形式が正しくありません');
  }
  return json.data as T;
}

export const api = {
  get: <T>(path: string): Promise<T> => request<T>(path),
  post: <T>(path: string, body?: unknown): Promise<T> =>
    request<T>(path, { method: 'POST', body: body === undefined ? null : JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown): Promise<T> =>
    request<T>(path, { method: 'PUT', body: body === undefined ? null : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown): Promise<T> =>
    request<T>(path, { method: 'PATCH', body: body === undefined ? null : JSON.stringify(body) }),
  del: <T>(path: string): Promise<T> => request<T>(path, { method: 'DELETE' }),
  upload: async (file: Blob, memberId: string, kind: 'posture' | 'audio'): Promise<{ key: string; url: string }> => {
    const fd = new FormData();
    fd.append('file', file, kind === 'audio' ? 'memo.webm' : 'photo.jpg');
    fd.append('memberId', memberId);
    fd.append('kind', kind);
    return request<{ key: string; url: string }>('/media/upload', { method: 'POST', body: fd });
  },
};
