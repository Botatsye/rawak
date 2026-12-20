/**
 * ثوابط المنشورات وأنواع مدخلاتها.
 * منفصلة عن ملفات الإجراءات لأن ملف «use server» لا يصدّر إلا دوال async.
 */

/** مهلة تعديل التدوينة على الخادم */
export const EDIT_WINDOW_MS = 15 * 60 * 1000

/** أقصى عدد أجزاء في السلسلة الواحدة */
export const MAX_THREAD_PARTS = 6

export const POLL_DURATIONS = [24, 72, 168] as const
export type PollDuration = (typeof POLL_DURATIONS)[number]

export interface CreatePollInput {
  options: string[]
  durationHours: PollDuration
}

export interface CreatePostInput {
  body: string
  mediaPaths?: string[]
  parentId?: string | null
  repostOfId?: string | null
  quotedPostId?: string | null
  poll?: CreatePollInput | null
  /** إغلاق التعليقات على التدوينة قبل نشرها */
  commentsDisabled?: boolean
}

export interface CreateThreadInput {
  parts: string[]
  mediaPaths?: string[]
}

export interface CreatedPost {
  postId: string
}
