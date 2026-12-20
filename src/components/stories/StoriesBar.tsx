'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Plus } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { StoryEditorModal } from '@/components/stories/StoryEditorModal'
import type { StoryAuthor, StoryGroup, StoryItem } from '@/lib/data/stories'
import { publicMediaUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'

interface StoriesBarProps {
  currentUser: StoryAuthor | null
  initialGroups: StoryGroup[]
  unavailable: boolean
}

const StoryViewerModal = dynamic(
  () => import('@/components/stories/StoryViewerModal').then((module) => module.StoryViewerModal),
  { ssr: false },
)

/**
 * شريط القصص أعلى الخلاصة فقط.
 * حلقة عقيق-شامبانيا للقصص غير المشاهَدة، وحلقة حجرية هادئة للمشاهَدة.
 */
export function StoriesBar({ currentUser, initialGroups, unavailable }: StoriesBarProps) {
  const [groups, setGroups] = useState<StoryGroup[]>(initialGroups)
  const [editorOpen, setEditorOpen] = useState(false)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [startIndex, setStartIndex] = useState(0)
  const seenRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    setGroups(initialGroups)
  }, [initialGroups])

  const ownGroup = useMemo(
    () => (currentUser ? groups.find((group) => group.user.id === currentUser.id) ?? null : null),
    [currentUser, groups],
  )

  const markSeen = useCallback((storyId: string, groupUserId: string) => {
    seenRef.current.add(storyId)

    setGroups((previous) =>
      previous.map((group) =>
        group.user.id === groupUserId
          ? { ...group, seen: group.stories.every((story) => seenRef.current.has(story.id)) }
          : group,
      ),
    )
  }, [])

  const handleDeleted = useCallback((storyId: string, groupUserId: string) => {
    setGroups((previous) =>
      previous
        .map((group) =>
          group.user.id === groupUserId
            ? { ...group, stories: group.stories.filter((story) => story.id !== storyId) }
            : group,
        )
        .filter((group) => group.stories.length > 0),
    )
  }, [])

  const handlePublished = (story: StoryItem) => {
    if (!currentUser) return

    setGroups((previous) => {
      const storyWithOwner: StoryItem = { ...story, userId: currentUser.id }
      const existing = previous.find((group) => group.user.id === currentUser.id)

      if (existing) {
        return previous.map((group) =>
          group.user.id === currentUser.id
            ? { ...group, stories: [...group.stories, storyWithOwner] }
            : group,
        )
      }

      return [
        {
          user: currentUser,
          stories: [storyWithOwner],
          seen: true,
        },
        ...previous,
      ]
    })
  }

  const openViewer = (groupUserId: string) => {
    const index = groups.findIndex((group) => group.user.id === groupUserId)
    if (index < 0) return
    setStartIndex(index)
    setViewerOpen(true)
  }

  if (unavailable) return null
  if (!currentUser && groups.length === 0) return null

  return (
    <>
      <section
        aria-label="القصص"
        className="border-b border-line bg-surface/30 px-2 py-3.5"
      >
        <div className="no-scrollbar flex gap-3 overflow-x-auto px-1 pb-0.5">
          {/* قصتك: حلقة + زر إضافة */}
          {currentUser ? (
            <div className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    ownGroup ? openViewer(currentUser.id) : setEditorOpen(true)
                  }
                  aria-label={ownGroup ? 'عرض قصتك' : 'إنشاء قصة جديدة'}
                  className={cn(
                    'block rounded-full p-[2.5px] transition active:scale-95',
                    ownGroup ? 'story-ring-unseen' : 'border-2 border-dashed border-line-strong',
                  )}
                >
                  <span className="block rounded-full border-[3px] border-canvas">
                    <Avatar
                      src={publicMediaUrl(currentUser.avatar_path, 'avatars')}
                      name={currentUser.full_name}
                      size={54}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  aria-label="إضافة قصة جديدة"
                  className="absolute -bottom-0.5 -end-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[rgb(var(--text-on-accent))] shadow-[inset_0_1px_0_var(--bevel-top),0_2px_5px_rgba(0,0,0,0.35)] ring-2 ring-surface transition active:scale-95"
                >
                  <Plus className="h-3 w-3" strokeWidth={2.8} />
                </button>
              </div>
              <span className="w-full truncate text-center text-[11px] text-ink-muted">
                قصتك
              </span>
            </div>
          ) : null}

          {/* قصص الحسابات */}
          {groups.map((group) => {
            if (currentUser && group.user.id === currentUser.id) return null

            return (
              <div
                key={group.user.id}
                className="flex w-[68px] shrink-0 flex-col items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => openViewer(group.user.id)}
                  aria-label={`قصة ${group.user.full_name}${group.seen ? ' (شوهدت)' : ''}`}
                  className={cn(
                    'block rounded-full p-[2.5px] transition active:scale-95',
                    group.seen ? 'story-ring-seen' : 'story-ring-unseen',
                  )}
                >
                  <span className="block rounded-full border-[3px] border-canvas">
                    <Avatar
                      src={publicMediaUrl(group.user.avatar_path, 'avatars')}
                      name={group.user.full_name}
                      size={54}
                    />
                  </span>
                </button>
                <span className="w-full truncate text-center text-[11px] text-ink-muted">
                  {group.user.full_name}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <StoryEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onPublished={handlePublished}
      />

      {viewerOpen ? (
        <StoryViewerModal
          open
          groups={groups}
          initialGroupIndex={startIndex}
          viewerId={currentUser?.id ?? null}
          onClose={() => setViewerOpen(false)}
          onSeen={markSeen}
          onDeleted={handleDeleted}
        />
      ) : null}
    </>
  )
}
