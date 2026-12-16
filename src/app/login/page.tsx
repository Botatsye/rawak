import type { Metadata } from 'next'

import { LoginForm } from '@/components/auth/LoginForm'
import { safeRedirectPath } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'تسجيل الدخول',
  description: 'سجّل الدخول إلى رَواق لمتابعة النقاش وكتابة تدويناتك.',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const nextPath = safeRedirectPath(next)

  return <LoginForm nextPath={nextPath} />
}
