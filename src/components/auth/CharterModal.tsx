'use client'

import { Modal } from '@/components/ui/Modal'
import { CharterContent } from '@/components/auth/CharterContent'

interface CharterModalProps {
  open: boolean
  onClose: () => void
}

/** نافذة عرض ميثاق رَواق الأخلاقي */
export function CharterModal({ open, onClose }: CharterModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ميثاق رَواق الأخلاقي"
      description="ستّة مبادئ تحكم المحتوى والنقاش داخل رَواق."
      size="lg"
    >
      <CharterContent />
    </Modal>
  )
}
