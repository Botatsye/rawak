import type { Metadata } from 'next'

import { AppShell } from '@/components/layout/AppShell'
import { CharterContent } from '@/components/auth/CharterContent'

export const metadata: Metadata = {
  title: 'ميثاق رَواق',
  description: 'ميثاق رَواق الأخلاقي: ستّة مبادئ تحكم المحتوى والنقاش داخل المنصة.',
}

export default function CharterPage() {
  return (
    <AppShell>
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/95 px-4 py-4 backdrop-blur-md sm:px-5">
        <h1 className="text-[17px] font-semibold text-ink">ميثاق رَواق الأخلاقي</h1>
        <p className="mt-0.5 text-[12px] text-ink-muted">
          المبادئ التي التزمنا بها ليبقى رَواق مساحةً نظيفة ومحترمة.
        </p>
      </div>

      <div className="px-4 py-6 sm:px-5">
        <CharterContent />
      </div>
    </AppShell>
  )
}
