/** النتيجة الموحّدة لكل إجراءات الخادم */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

export function actionOk<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message }
}

export function actionFail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors }
}

/** يتحقق من وجود المستخدم الحالي؛ يعيد رسالة خطأ عربية عند غيابه */
export async function requireUser(): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'يلزم تسجيل الدخول لإتمام هذه العملية.' }
  }
  return { ok: true, userId: user.id }
}
