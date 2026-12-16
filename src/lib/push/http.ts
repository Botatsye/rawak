import { NextResponse } from 'next/server'

/** يتحقق أن الطلب من نفس أصل الموقع (حماية CSRF لمسارات Push). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin || origin === 'null') return false

  try {
    const originHost = new URL(origin).host
    const forwardedHost = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
    const host = forwardedHost ?? new URL(request.url).host
    return originHost === host
  } catch {
    return false
  }
}

/** يقرأ جسم JSON بحدّ حجم صغير، ويعيد null عند الخطأ. */
export async function readJsonBody(request: Request, maxBytes = 8192): Promise<unknown | null> {
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(declared) && declared > maxBytes) return null

  try {
    const text = await request.text()
    if (text.length === 0 || text.length > maxBytes) return null
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

export function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
): NextResponse<Record<string, unknown>> {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}
