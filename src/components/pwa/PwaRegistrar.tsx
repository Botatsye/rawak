'use client'

import { useEffect } from 'react'

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getInstallPromptSnapshot() {
  return deferredPrompt
}

export function getServerInstallPromptSnapshot() {
  return null
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = deferredPrompt
  if (!prompt) return 'unavailable'

  await prompt.prompt()
  const choice = await prompt.userChoice
  if (choice.outcome === 'accepted') {
    deferredPrompt = null
    notify()
  }
  return choice.outcome
}

/** يسجّل عامل الخدمة في الإنتاج فقط، ويلتقط حدث التثبيت مبكراً. */
export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined') return

    if (process.env.NODE_ENV !== 'production') {
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker
          .getRegistrations()
          .then((registrations) => Promise.all(registrations.map((item) => item.unregister())))
          .catch(() => undefined)
      }
      return
    }

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
    }

    const onPrompt = (event: Event) => {
      event.preventDefault()
      deferredPrompt = event as BeforeInstallPromptEvent
      notify()
    }

    const onInstalled = () => {
      deferredPrompt = null
      notify()
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  return null
}
