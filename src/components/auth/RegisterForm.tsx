'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Eye, EyeOff, ScrollText, UserPlus, XCircle } from 'lucide-react'

import { AuthShell } from '@/components/auth/AuthShell'
import { CharterModal } from '@/components/auth/CharterModal'
import { checkUsernameAvailability, registerAction } from '@/lib/actions/auth'
import type { ActionResult } from '@/lib/actions/types'
import { cn, isValidUsername, normalizeUsername, passwordStrength } from '@/lib/utils'

export function RegisterForm() {
  const [state, formAction, pending] = useActionState<ActionResult<unknown> | null, FormData>(
    registerAction,
    null,
  )

  const [showPassword, setShowPassword] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [usernameState, setUsernameState] = useState<
    { status: 'idle' } | { status: 'checking' } | { status: 'available' } | { status: 'taken' } | { status: 'invalid' }
  >({ status: 'idle' })
  const [charterOpen, setCharterOpen] = useState(false)
  const timerRef = useRef<number | null>(null)
  const requestRef = useRef(0)

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {}
  const generalError = state && !state.ok ? state.error : null
  const successMessage = state && state.ok ? (state.message ?? null) : null
  const normalizedUsername = normalizeUsername(username)

  // التحقق الفوري من توفّر اسم المستخدم
  useEffect(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current)

    requestRef.current += 1
    const requestId = requestRef.current

    const candidate = normalizeUsername(username)

    if (!candidate) {
      setUsernameState({ status: 'idle' })
      return
    }

    if (!isValidUsername(candidate)) {
      setUsernameState({ status: 'invalid' })
      return
    }

    setUsernameState({ status: 'checking' })
    timerRef.current = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(candidate)
      // تجاهُل الاستجابة المتأخّرة إن كان الاسم قد تغيّر أثناء الطلب
      if (requestId !== requestRef.current) return
      if (result.ok) {
        setUsernameState(result.data.available ? { status: 'available' } : { status: 'taken' })
      } else {
        setUsernameState({ status: 'invalid' })
      }
    }, 420)

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [username])

  const strength = passwordStrength(password)

  return (
    <>
      <AuthShell
        title="أنشئ حسابك في رَواق"
        subtitle="حساب مجاني، يكفيه موافقتك على ميثاق رَواق الأخلاقي."
        footer={
          <span>
            لديك حساب بالفعل؟{' '}
            <Link href="/login" className="text-accent-text transition hover:underline">
              سجّل الدخول
            </Link>
          </span>
        }
      >
        <form action={formAction} className="space-y-4" noValidate>
          {generalError ? (
            <p role="alert" className="rounded-editorial border border-crimson/35 bg-crimson/10 px-3 py-2.5 text-[13px] text-ink">
              {generalError}
            </p>
          ) : null}

          {successMessage ? (
            <p role="status" className="rounded-editorial border border-accent/35 bg-accent/10 px-3 py-2.5 text-[13px] text-ink">
              {successMessage}
            </p>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="full_name" className="block text-[13px] text-ink-soft">
              الاسم الكامل
            </label>
            <input
              id="full_name"
              name="full_name"
              type="text"
              autoComplete="name"
              required
              maxLength={80}
              placeholder="مثال: أحمد بن محمد"
              className="field"
              aria-invalid={Boolean(fieldErrors.full_name)}
              aria-describedby={fieldErrors.full_name ? 'register-full_name-error' : undefined}
            />
            {fieldErrors.full_name ? (
              <p id="register-full_name-error" role="alert" className="text-[12px] text-crimson">
                {fieldErrors.full_name}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="username" className="block text-[13px] text-ink-soft">
              اسم المستخدم
            </label>
            <div className="relative" dir="ltr">
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                maxLength={24}
                placeholder="username"
                dir="ltr"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="field ps-9 pe-9"
                aria-invalid={Boolean(fieldErrors.username)}
                aria-describedby={fieldErrors.username ? 'register-username-error' : undefined}
              />
              <span className="absolute start-2.5 top-1/2 -translate-y-1/2">
                {usernameState.status === 'checking' ? (
                  <span className="block h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" />
                ) : usernameState.status === 'available' ? (
                  <CheckCircle2 className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
                ) : usernameState.status === 'taken' ? (
                  <XCircle className="h-4 w-4 text-crimson" strokeWidth={1.75} />
                ) : null}
              </span>
            </div>
            <span className="block text-[12px] text-ink-faint">حروف إنجليزية وأرقام وشرطة سفلية، من 3 إلى 24 محرفاً.</span>
            {normalizedUsername && normalizedUsername !== username.trim() && isValidUsername(normalizedUsername) ? (
              <p className="text-[12px] text-ink-muted">
                سيُحفظ باسم المستخدم: <span dir="ltr">{normalizedUsername}</span>
              </p>
            ) : null}
            {usernameState.status === 'available' ? (
              <p className="text-[12px] text-accent-text">اسم المستخدم متاح.</p>
            ) : usernameState.status === 'taken' ? (
              <p className="text-[12px] text-crimson">اسم المستخدم محجوز؛ جرّب اسماً آخر.</p>
            ) : usernameState.status === 'invalid' && username.trim() ? (
              <p className="text-[12px] text-crimson">
                حروف إنجليزية وأرقام وشرطة سفلية فقط، من 3 إلى 24 محرفاً.
              </p>
            ) : null}
            {fieldErrors.username ? (
              <p id="register-username-error" role="alert" className="text-[12px] text-crimson">
                {fieldErrors.username}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <span className="block text-[13px] text-ink-soft">الجنس</span>
            <div className="flex gap-2">
              <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-editorial border border-line px-3 py-2 text-[13px] text-ink-soft transition hover:border-line-strong">
                <input
                  type="radio"
                  name="gender"
                  value="male"
                  required
                  aria-describedby={fieldErrors.gender ? 'register-gender-error' : undefined}
                  className="h-3.5 w-3.5 accent-[rgb(var(--accent-primary))]"
                />
                ذكر
              </label>
              <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-editorial border border-line px-3 py-2 text-[13px] text-ink-soft transition hover:border-line-strong">
                <input
                  type="radio"
                  name="gender"
                  value="female"
                  required
                  aria-describedby={fieldErrors.gender ? 'register-gender-error' : undefined}
                  className="h-3.5 w-3.5 accent-[rgb(var(--accent-primary))]"
                />
                أنثى
              </label>
            </div>
            {fieldErrors.gender ? (
              <p id="register-gender-error" role="alert" className="text-[12px] text-crimson">
                {fieldErrors.gender}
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
                autoComplete="new-password"
                required
                minLength={8}
                dir="ltr"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="field ps-10"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'register-password-error' : undefined}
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

            {password.length > 0 ? (
              <div className="flex items-center gap-2">
                <div className="flex h-1 flex-1 gap-1">
                  {[0, 1, 2, 3, 4].map((index) => (
                    <span
                      key={index}
                      className={cn(
                        'h-full flex-1 rounded-full',
                        index < strength.score
                          ? strength.score <= 2
                            ? 'bg-crimson'
                            : strength.score === 3
                              ? 'bg-amber'
                              : 'bg-accent'
                          : 'bg-line',
                      )}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-ink-muted">القوة: {strength.label}</span>
              </div>
            ) : (
              <p className="text-[12px] text-ink-faint">
                10 أحرف على الأقل، أو 8 أحرف تضمّ حروفاً وأرقاماً على الأقل.
              </p>
            )}
            {fieldErrors.password ? (
              <p id="register-password-error" role="alert" className="text-[12px] text-crimson">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password_confirm" className="block text-[13px] text-ink-soft">
              تأكيد كلمة المرور
            </label>
            <div className="relative" dir="ltr">
              <input
                id="password_confirm"
                name="password_confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                dir="ltr"
                placeholder="••••••••"
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
                className="field ps-10"
                aria-invalid={Boolean(fieldErrors.password_confirm)}
                aria-describedby={fieldErrors.password_confirm ? 'register-password_confirm-error' : undefined}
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
            {passwordConfirm && passwordConfirm !== password ? (
              <p className="text-[12px] text-crimson">كلمتا المرور غير متطابقتين.</p>
            ) : null}
            {fieldErrors.password_confirm ? (
              <p id="register-password_confirm-error" role="alert" className="text-[12px] text-crimson">
                {fieldErrors.password_confirm}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-ink-soft">
              <input
                type="checkbox"
                name="charter"
                required
                className="mt-0.5 h-3.5 w-3.5 accent-[rgb(var(--accent-primary))]"
                aria-invalid={Boolean(fieldErrors.charter)}
                aria-describedby={fieldErrors.charter ? 'register-charter-error' : undefined}
              />
              <span>
                أقرأ وأوافق على{' '}
                <button
                  type="button"
                  onClick={() => setCharterOpen(true)}
                  className="inline-flex items-center gap-1 text-accent-text underline underline-offset-4 hover:text-accent-hover"
                >
                  <ScrollText className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ميثاق رَواق الأخلاقي
                </button>{' '}
                وأتعهّد بالامتناع عن المحتوى المخالف.
              </span>
            </label>
            {fieldErrors.charter ? (
              <p id="register-charter-error" role="alert" className="text-[12px] text-crimson">
                {fieldErrors.charter}
              </p>
            ) : null}
          </div>

          <button type="submit" disabled={pending} className="btn-primary w-full justify-center py-2.5">
            <UserPlus className="h-4 w-4" strokeWidth={1.75} />
            {pending ? 'جارٍ إنشاء الحساب…' : 'إنشاء الحساب'}
          </button>
        </form>
      </AuthShell>

      <CharterModal open={charterOpen} onClose={() => setCharterOpen(false)} />
    </>
  )
}
