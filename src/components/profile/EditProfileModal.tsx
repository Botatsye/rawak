'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, ImagePlus } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { updateMediaPathAction, updateProfileAction } from '@/lib/actions/profile'
import { uploadMediaAction } from '@/lib/actions/upload'
import { MEDIA_LIMITS, validateMediaFile } from '@/lib/moderation'
import { publicMediaUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'

interface EditProfileModalProps {
  open: boolean
  onClose: () => void
  profile: {
    full_name: string
    bio: string
    avatar_path: string | null
    cover_path: string | null
  }
}

const BIO_LIMIT = 200

/** نافذة تعديل الملف الشخصي */
export function EditProfileModal({ open, onClose, profile }: EditProfileModalProps) {
  const toast = useToast()
  const router = useRouter()

  const [fullName, setFullName] = useState(profile.full_name)
  const [bio, setBio] = useState(profile.bio)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const avatarInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)

  const pickFile = (file: File | undefined, kind: 'avatar' | 'cover') => {
    if (!file) return

    const validation = validateMediaFile(file, { maxBytes: MEDIA_LIMITS.profileImageMaxBytes })
    if (!validation.ok) {
      toast(validation.message ?? 'الملف غير صالح.', 'error')
      return
    }

    const preview = URL.createObjectURL(file)

    if (kind === 'avatar') {
      setAvatarFile(file)
      setAvatarPreview(preview)
    } else {
      setCoverFile(file)
      setCoverPreview(preview)
    }
  }

  const save = async () => {
    setPending(true)
    setError(null)

    try {
      const profileResult = await updateProfileAction({ fullName, bio })

      if (!profileResult.ok) {
        setError(profileResult.error)
        toast(profileResult.error, 'error')
        setPending(false)
        return
      }

      if (avatarFile) {
        const formData = new FormData()
        formData.append('file', avatarFile)
        const upload = await uploadMediaAction(formData, 'avatars')
        if (!upload.ok) {
          setError(upload.error)
          toast(upload.error, 'error')
          setPending(false)
          return
        }
        const pathResult = await updateMediaPathAction('avatar', upload.data.path)
        if (!pathResult.ok) {
          setError(pathResult.error)
          toast(pathResult.error, 'error')
          setPending(false)
          return
        }
      }

      if (coverFile) {
        const formData = new FormData()
        formData.append('file', coverFile)
        const upload = await uploadMediaAction(formData, 'covers')
        if (!upload.ok) {
          setError(upload.error)
          toast(upload.error, 'error')
          setPending(false)
          return
        }
        const pathResult = await updateMediaPathAction('cover', upload.data.path)
        if (!pathResult.ok) {
          setError(pathResult.error)
          toast(pathResult.error, 'error')
          setPending(false)
          return
        }
      }

      toast('تم تحديث الملف الشخصي.', 'success')
      onClose()
      router.refresh()
    } finally {
      setPending(false)
    }
  }

  const bioLength = bio.length
  const bioCounterClass = cn(
    'font-mono text-[12px] tabular-nums',
    bioLength >= BIO_LIMIT ? 'text-crimson' : bioLength >= 170 ? 'text-amber' : 'text-ink-faint',
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تعديل الملف الشخصي"
      description="حدّث اسمك ونبذتك وصورك."
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ghost" disabled={pending}>
            إلغاء
          </button>
          <button type="button" onClick={() => void save()} className="btn-primary" disabled={pending}>
            {pending ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* صورة الغلاف */}
        <div>
          <span className="mb-1.5 block text-[13px] text-ink-soft">صورة الغلاف</span>
          <div className="relative h-28 overflow-hidden rounded-editorial border border-line bg-surface-raised">
            {coverPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverPreview} alt="معاينة الغلاف" className="h-full w-full object-cover" />
            ) : null}
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              aria-label="تغيير صورة الغلاف"
              className="absolute inset-0 flex items-center justify-center gap-2 bg-canvas/55 text-[12px] text-ink-soft transition hover:bg-canvas/40"
            >
              <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
              {coverPreview ? 'تغيير الغلاف' : 'إضافة غلاف'}
            </button>
          </div>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              pickFile(event.target.files?.[0], 'cover')
              event.target.value = ''
            }}
          />
        </div>

        {/* الصورة الشخصية */}
        <div className="flex items-center gap-4">
          <span className="relative">
            <Avatar
              src={avatarPreview ?? publicMediaUrl(profile.avatar_path, 'avatars')}
              name={fullName || profile.full_name}
              size={64}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label="تغيير الصورة الشخصية"
              className="absolute -bottom-1 -end-1 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-ink-soft transition hover:text-ink"
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </span>
          <div>
            <button type="button" onClick={() => avatarInputRef.current?.click()} className="btn-ghost">
              تغيير الصورة
            </button>
            <p className="mt-1.5 text-[11px] text-ink-faint">
              JPEG أو PNG أو WEBP، بحد أقصى 2 ميغابايت.
            </p>
          </div>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              pickFile(event.target.files?.[0], 'avatar')
              event.target.value = ''
            }}
          />
        </div>

        {/* الاسم والنبذة */}
        <div className="space-y-1.5">
          <label htmlFor="edit-full-name" className="block text-[13px] text-ink-soft">
            الاسم الكامل
          </label>
          <input
            id="edit-full-name"
            type="text"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            maxLength={80}
            className="field"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="edit-bio" className="block text-[13px] text-ink-soft">
              النبذة
            </label>
            <span className={bioCounterClass}>
              {bioLength} / {BIO_LIMIT}
            </span>
          </div>
          <textarea
            id="edit-bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            maxLength={BIO_LIMIT}
            rows={4}
            placeholder="عرّف بنفسك في سطرين…"
            className="field resize-none"
          />
        </div>

        {error ? (
          <p role="alert" className="text-[13px] text-crimson">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
