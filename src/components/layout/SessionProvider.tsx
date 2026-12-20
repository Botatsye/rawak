'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Gender, UserRole } from '@/lib/database.types'

export interface SessionUser {
  id: string
  username: string
  fullName: string
  avatarPath: string | null
  role: UserRole
  gender: Gender | null
  usernameChangedAt: string | null
  seenHints: string[]
  isSuspended: boolean
  suspendedUntil: string | null
  suspendReason: string | null
}

interface SessionValue {
  user: SessionUser | null
  isSignedIn: boolean
  unreadNotifications: number
  unreadMessages: number
  setUnreadNotifications: (value: number | ((previous: number) => number)) => void
  setUnreadMessages: (value: number | ((previous: number) => number)) => void
}

const SessionContext = createContext<SessionValue | null>(null)

export const NOTIFICATION_EVENT = 'rawak:notification'

interface SessionProviderProps {
  user: SessionUser | null
  initialNotifications: number
  initialMessages: number
  children: React.ReactNode
}

/**
 * سياق الجلسة: بيانات المستخدم وعدّادات الشارات.
 * اشتراكات Realtime المركزية تعيش في useRealtimeBadges داخل AppShell.
 */
export function SessionProvider({
  user,
  initialNotifications,
  initialMessages,
  children,
}: SessionProviderProps) {
  const [unreadNotifications, setUnreadNotifications] = useState(initialNotifications)
  const [unreadMessages, setUnreadMessages] = useState(initialMessages)

  useEffect(() => {
    setUnreadNotifications(initialNotifications)
    setUnreadMessages(initialMessages)
  }, [initialNotifications, initialMessages])

  const value = useMemo<SessionValue>(
    () => ({
      user,
      isSignedIn: Boolean(user),
      unreadNotifications,
      unreadMessages,
      setUnreadNotifications,
      setUnreadMessages,
    }),
    [user, unreadNotifications, unreadMessages],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext)
  if (!context) {
    throw new Error('useSession يجب أن يُستخدم داخل SessionProvider')
  }
  return context
}

/** يفتح نافذة «تدوينة جديدة» من أي مكان في الواجهة */
export function useComposeModal() {
  const [open, setOpen] = useState(false)
  const openCompose = useCallback(() => setOpen(true), [])
  const closeCompose = useCallback(() => setOpen(false), [])
  return { open, openCompose, closeCompose }
}
