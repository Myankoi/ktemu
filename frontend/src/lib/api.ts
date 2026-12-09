export interface ApiErrorPayload {
  code: string
  message: string
  details?: Record<string, string>
}

export class ApiError extends Error {
  status: number
  code: string
  details?: Record<string, string>

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message)
    this.name = 'ApiError'
    this.status = status
    this.code = payload.code
    this.details = payload.details
  }
}

interface DataEnvelope<T> {
  data: T
}

interface ErrorEnvelope {
  error: ApiErrorPayload
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers)
  const isFormData = options.body instanceof FormData
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  })

  const rawText = await res.text()
  const parsed = rawText ? (JSON.parse(rawText) as DataEnvelope<T> | ErrorEnvelope) : null

  if (!res.ok) {
    if (parsed && 'error' in parsed) {
      throw new ApiError(res.status, parsed.error)
    }
    throw new ApiError(res.status, {
      code: 'HTTP_ERROR',
      message: 'Permintaan gagal diproses, silakan coba lagi',
    })
  }

  if (parsed && 'data' in parsed) {
    return parsed.data
  }
  return undefined as T
}
