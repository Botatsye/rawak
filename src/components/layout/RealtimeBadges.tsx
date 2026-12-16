'use client'

import { useRealtimeBadges } from '@/lib/realtime/useRealtimeBadges'

/** نقطة تركيب اشتراك Realtime المركزي في هيكل التطبيق. */
export function RealtimeBadges() {
  useRealtimeBadges()
  return null
}
