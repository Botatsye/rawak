'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { Download, Share, X } from 'lucide-react'

import {
  getInstallPromptSnapshot,
  getServerInstallPromptSnapshot,
  promptInstall,
  subscribeInstallPrompt,
} from '@/components/pwa/PwaRegistrar'

const DISMISS_KEY = 'rawaq-install-dismissed-until'
const DISMISS_DAYS = 14

function isStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIosSafari() {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  return /iP(hone|ad|od)/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

/** بطاقة تثبيت هادئة أعلى الإعدادات. */
export function InstallPwaBanner() {
  const prompt = useSyncExternalStore(
    subscribeInstallPrompt,
    getInstallPromptSnapshot,
    getServerInstallPromptSnapshot,
  )
  const [mounted, setMounted] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    setMounted(true)
    try {
      const until = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0)
      setDismissed(Number.isFinite(until) && until > Date.now())
    } catch {
      setDismissed(false)
    }
  }, [])

  if (!mounted || dismissed || isStandalone()) return null

  const ios = isIosSafari()
  if (!prompt && !ios) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(
        DISMISS_KEY,
        String(Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000),
      )
    } catch {
      // التخزين قد يكون معطلاً؛ نخفي البطاقة لهذه الجلسة فقط.
    }
  }

  const install = async () => {
    if (installing) return
    setInstalling(true)
    try {
      const outcome = await promptInstall()
      if (outcome === 'accepted') setDismissed(true)
    } finally {
      setInstalling(false)
    }
  }

  return (
    <section className="relative overflow-hidden rounded-editorial border border-line bg-surface/55 p-4">
      <button
        type="button"
        onClick={dismiss}
        aria-label="تأجيل تثبيت التطبيق"
        className="absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-editorial text-ink-faint transition hover:bg-surface-hover hover:text-ink"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>

      <div className="flex items-start gap-3 pe-7">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-editorial border border-accent/30 bg-accent/10 text-accent-text">
          <Download className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-ink">ثبّت تطبيق رَواق على جهازك</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
            افتح رَواق كتطبيق مستقل، وأبقِ إشعاراتك قريبة منك.
          </p>

          {ios ? (
            <p className="mt-2 flex items-start gap-1.5 text-[12px] leading-relaxed text-ink-soft">
              <Share className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" strokeWidth={1.75} />
              من شريط المشاركة في Safari، اختر «إضافة إلى الشاشة الرئيسية».
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void install()}
              disabled={installing}
              className="btn-primary mt-3 min-h-9 px-3 text-[12px]"
            >
              {installing ? 'جارٍ التثبيت…' : 'تثبيت التطبيق'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
