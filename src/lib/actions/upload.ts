'use server'

import { createClient } from '@/lib/supabase/server'
import { MEDIA_LIMITS, validateMediaFile, verifyImageSignature } from '@/lib/moderation'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'

export interface UploadResult {
  path: string
  publicUrl: string
}

/**
 * رفع وسائط إلى Supabase Storage.
 * يتحقق من النوع والحجم على العميل، ومن سياسات التخزين على الخادم.
 */
export async function uploadMediaAction(
  formData: FormData,
  bucket: 'post-media' | 'avatars' | 'covers' | 'stories',
): Promise<ActionResult<UploadResult>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول لرفع الصور.')

  const file = formData.get('file')
  if (!(file instanceof File)) return actionFail('لم يتم اختيار ملف.')

  // فحص واحد للنوع والامتداد والحجم، مشترك مع الواجهة
  const maxBytes =
    bucket === 'stories'
      ? MEDIA_LIMITS.storyImageMaxBytes
      : bucket === 'post-media'
        ? MEDIA_LIMITS.postImageMaxBytes
        : MEDIA_LIMITS.profileImageMaxBytes
  const check = validateMediaFile(file, { maxBytes })
  if (!check.ok) {
    return actionFail(check.message ?? 'الملف غير صالح.')
  }

  // 15 ملفاً كل 10 دقائق
  if (!(await consumeRateLimit(supabase, `upload:${user.id}`, 600, 15))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  // التحقق من البصمة الثنائية: لا نقبل ملفاً متنكّراً بامتداد صورة
  const signature = await verifyImageSignature(file)
  if (!signature.ok) {
    return actionFail(signature.message ?? 'الملف ليس صورة صالحة.')
  }

  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : 'jpg'
  const safeExtension = MEDIA_LIMITS.allowedExtensions.includes(`.${extension}` as never)
    ? extension
    : 'jpg'
  const randomName = `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}.${safeExtension}`
  const path = `${user.id}/${randomName}`

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  })

  if (error) {
    return actionFail('تعذّر رفع الصورة؛ يرجى المحاولة مجدداً.')
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path)

  return actionOk({ path, publicUrl: data.publicUrl })
}
