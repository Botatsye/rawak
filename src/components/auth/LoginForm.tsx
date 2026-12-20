'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, LogIn } from 'lucide-react'

import { AuthShell } from '@/components/auth/AuthShell'
import { loginAction } from '@/lib/actions/auth'
import type { ActionResult } from '@/lib/actions/types'

export function LoginForm({ nextPath = '/' }: { nextPath?: string }) {
  const [state, formAction, pending] = useActionState<ActionResult<unknown> | null, FormData>(
    loginAction,
    null,
  )
  const [showPassword, setShowPassword] = useState(false)

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {}
  const generalError = state && !state.ok ? state.error : null

  return (
    <AuthShell
      title="أهلاً بعودتك إلى رَواق"
      subtitle="سجّل الدخول لمتابعة النقاش وكتابة تدويناتك."
      footer={
        <span>
          ليس لديك حساب؟{' '}
          <Link href="/register" className="text-accent-text transition hover:underline">
            أنشئ حساباً جديداً
          </Link>
        </span>
      }
    >
      {/* التحقق والرسائل بالعربية من الخادم؛ لا نستخدم فقاعات المتصفح الإنجليزية */}
      <form action={formAction} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={nextPath} />

        {generalError ? (
          <p role="alert" className="rounded-editorial border border-crimson/35 bg-crimson/10 px-3 py-2.5 text-[13px] text-ink">
            {generalError}
          </p>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="username" className="block text-[13px] text-ink-soft">
            اسم المستخدم
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            maxLength={30}
            placeholder="username"
            dir="ltr"
            className="field"
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={fieldErrors.username ? 'login-username-error' : undefined}
          />
          {fieldErrors.username ? (
            <p id="login-username-error" role="alert" className="text-[12px] text-crimson">
              {fieldErrors.username}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-[13px] text-ink-soft">
            كلمة المرور
          </label>
          <div className="relative" dir="ltr">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              dir="ltr"
              placeholder="••••••••"
              className="field ps-10"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute start-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-editorial text-ink-faint transition hover:bg-surface-hover hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="login-password-error" role="alert" className="text-[12px] text-crimson">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <button type="submit" disabled={pending} className="btn-primary w-full justify-center py-2.5">
          <LogIn className="h-4 w-4" strokeWidth={1.75} />
          {pending ? 'جارٍ الدخول…' : 'تسجيل الدخول'}
        </button>
      </form>
    </AuthShell>
  )
}
