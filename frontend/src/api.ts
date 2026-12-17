export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly requestId?: string) {
    super(message);
  }
}

let tokenSource: () => Promise<string | undefined> = async () => undefined;
export const setTokenSource = (source: typeof tokenSource) => { tokenSource = source; };

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = await tokenSource();
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'No hay conexión con el servidor. Revise la red e intente de nuevo.');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(response.status, data?.code ?? 'ERROR',
      data?.detail ?? 'No se pudo completar la solicitud.', data?.requestId);
  return data as T;
}
