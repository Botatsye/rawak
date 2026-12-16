import type { Metadata } from 'next'

import { RegisterForm } from '@/components/auth/RegisterForm'

export const metadata: Metadata = {
  title: 'إنشاء حساب',
  description: 'أنشئ حسابك في رَواق وابدأ نقاشاً هادئاً بميثاقٍ أخلاقي.',
}

export default function RegisterPage() {
  return <RegisterForm />
}
