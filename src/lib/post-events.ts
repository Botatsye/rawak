/** أحداث فورية بين مكوّنات التدوينة (تحديث حالة التعليقات دون انتظار الخادم) */
export const POST_COMMENTS_EVENT = 'rawak:post-comments'

export interface PostCommentsEventDetail {
  postId: string
  disabled: boolean
}

export function dispatchPostComments(postId: string, disabled: boolean): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<PostCommentsEventDetail>(POST_COMMENTS_EVENT, {
      detail: { postId, disabled },
    }),
  )
}
