'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Check,
  Flag,
  History,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import {
  adminClearSuspensionAction,
  adminModerateReportAction,
  adminSetRoleAction,
  adminSetSuspensionAction,
  adminSyncCountersAction,
} from '@/lib/actions/admin'
import type {
  AdminLogRow,
  AdminReportRow,
  AdminStats,
  AdminUserRow,
} from '@/lib/data/admin'
import type { UserRole } from '@/lib/database.types'
import { REPORT_CATEGORIES } from '@/lib/report-categories'
import { cn, formatCount } from '@/lib/utils'

const CATEGORY_LABELS = new Map<string, string>(REPORT_CATEGORIES.map((item) => [item.value, item.label]))

const ACTION_LABELS: Record<string, string> = {
  suspend_user: 'إيقاف حساب',
  unsuspend_user: 'رفع إيقاف',
  set_role: 'تغيير دور',
  report_dismiss: 'رفض بلاغ',
  report_resolve: 'حل بلاغ',
  report_hide: 'إخفاء محتوى',
  report_delete: 'حذف محتوى',
  report_suspend_user: 'إيقاف من بلاغ',
}

interface AdminPanelProps {
  activeTab: 'reports' | 'users' | 'logs'
  reportStatus: 'open' | 'all'
  userQuery: string
  stats: AdminStats
  reports: AdminReportRow[]
  users: AdminUserRow[]
  logs: AdminLogRow[]
  viewerRole: UserRole
  viewerId: string
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86400_000).toISOString()
}

export function AdminPanel({
  activeTab,
  reportStatus,
  userQuery,
  stats,
  reports,
  users,
  logs,
  viewerRole,
  viewerId,
}: AdminPanelProps) {
  const toast = useToast()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [reasonByReport, setReasonByReport] = useState<Record<string, string>>({})
  const [reasonByUser, setReasonByUser] = useState<Record<string, string>>({})
  const [daysByUser, setDaysByUser] = useState<Record<string, string>>({})
  const isAdmin = viewerRole === 'admin'

  const run = (work: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    startTransition(async () => {
      const result = await work()
      if (!result.ok) {
        toast(result.error ?? 'تعذّر تنفيذ الإجراء.', 'error')
        return
      }
      toast(result.message ?? 'تم تنفيذ الإجراء.', 'success')
      router.refresh()
    })
  }

  const tabHref = (tab: string) => (tab === 'reports' ? '/admin' : `/admin?tab=${tab}`)
  const cards = [
    { label: 'الحسابات', value: stats.users },
    { label: 'التدوينات الظاهرة', value: stats.posts },
    { label: 'بلاغات مفتوحة', value: stats.openReports, accent: stats.openReports > 0 },
    { label: 'حسابات موقوفة', value: stats.suspended },
    { label: 'قصص نشطة', value: stats.activeStories },
  ]

  return (
    <div className="pb-6">
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div>
            <h1 className="flex items-center gap-2 text-[17px] font-semibold text-ink">
              <ShieldCheck className="h-5 w-5 text-accent-text" strokeWidth={1.75} />
              لوحة الإشراف
            </h1>
            <p className="mt-0.5 text-[12px] text-ink-muted">
              دورك: {viewerRole === 'admin' ? 'مدير' : 'مشرف'} · كل إجراء يُسجَّل في سجل الإشراف.
            </p>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => adminSyncCountersAction())}
            className="btn-ghost shrink-0"
            title="إعادة حساب عدّادات الإعجابات والردود وإعادة النشر والحسابات"
          >
            <RefreshCw className={cn('h-4 w-4', pending && 'animate-spin')} strokeWidth={1.75} />
            <span className="hidden sm:inline">مزامنة العدّادات</span>
          </button>
        </div>

        <nav aria-label="أقسام الإشراف" className="flex overflow-x-auto px-2">
          {[
            { key: 'reports', label: 'البلاغات', icon: Flag, count: stats.openReports },
            { key: 'users', label: 'الحسابات', icon: Users },
            { key: 'logs', label: 'السجل', icon: History },
          ].map((item) => (
            <Link
              key={item.key}
              href={tabHref(item.key)}
              aria-current={activeTab === item.key ? 'page' : undefined}
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 text-[13px] transition',
                activeTab === item.key
                  ? 'border-b-2 border-accent text-ink'
                  : 'border-b-2 border-transparent text-ink-muted hover:text-ink-soft',
              )}
            >
              <item.icon className="h-3.5 w-3.5" strokeWidth={1.75} />
              {item.label}
              {item.count ? (
                <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[rgb(var(--text-on-accent))]">
                  {item.count}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
      </div>

      <section className="grid grid-cols-2 gap-2 px-4 py-4 sm:grid-cols-5 sm:px-5">
        {cards.map((card) => (
          <div
            key={card.label}
            className={cn(
              'rounded-editorial border border-line bg-surface px-3 py-2.5',
              card.accent && 'border-accent/40 bg-accent/[0.06]',
            )}
          >
            <p className="text-[11px] text-ink-muted">{card.label}</p>
            <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
              {formatCount(card.value)}
            </p>
          </div>
        ))}
      </section>

      {activeTab === 'reports' ? (
        <section className="px-4 sm:px-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-ink-soft">البلاغات</h2>
            <div className="flex gap-1 text-[12px]">
              <Link
                href="/admin"
                className={cn('rounded-editorial px-2.5 py-1', reportStatus === 'open' ? 'bg-accent/10 text-ink' : 'text-ink-muted hover:text-ink')}
              >
                المفتوحة
              </Link>
              <Link
                href="/admin?status=all"
                className={cn('rounded-editorial px-2.5 py-1', reportStatus === 'all' ? 'bg-accent/10 text-ink' : 'text-ink-muted hover:text-ink')}
              >
                الكل
              </Link>
            </div>
          </div>

          {reports.length === 0 ? (
            <EmptyState
              icon={Flag}
              title="لا توجد بلاغات"
              description="لا توجد بلاغات تطابق هذا التصنيف حالياً."
            />
          ) : (
            <ul className="space-y-3">
              {reports.map((report) => {
                const reason = reasonByReport[report.id] ?? ''
                return (
                  <li key={report.id} className="rounded-editorial border border-line bg-surface p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[12px] text-ink-muted">
                        <span className="rounded-editorial border border-line px-2 py-0.5 text-ink-soft">
                          {CATEGORY_LABELS.get(report.category) ?? report.category}
                        </span>
                        <span>
                          أبلغ <span className="text-ink-soft">{report.reporterName}</span> عن{' '}
                          {report.targetType === 'post' ? 'تدوينة' : report.targetType === 'story' ? 'قصة' : 'حساب'}{' '}
                          <span className="text-ink-soft">{report.targetAuthorName}</span>
                        </span>
                      </span>
                      <span className="text-[11px] text-ink-faint">
                        {new Date(report.createdAt).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' })}
                        {' · '}
                        {report.status === 'open' ? 'مفتوح' : report.status === 'resolved' ? 'محلول' : 'مرفوض'}
                      </span>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap rounded-editorial bg-canvas px-3 py-2 text-[13px] leading-relaxed text-ink-soft">
                      {report.targetExcerpt}
                    </p>
                    {report.notes ? (
                      <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">
                        ملاحظات المُبلِّغ: {report.notes}
                      </p>
                    ) : null}

                    {report.status === 'open' ? (
                      <div className="mt-3 space-y-2">
                        <label className="sr-only" htmlFor={`reason-${report.id}`}>
                          سبب الإجراء
                        </label>
                        <input
                          id={`reason-${report.id}`}
                          value={reason}
                          onChange={(event) =>
                            setReasonByReport((prev) => ({ ...prev, [report.id]: event.target.value }))
                          }
                          maxLength={300}
                          placeholder="سبب الإجراء (مطلوب ويُسجَّل في سجل الإشراف)"
                          className="field h-9 text-[13px]"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {report.targetType === 'post' ? (
                            <>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => run(() => adminModerateReportAction({ reportId: report.id, action: 'hide', reason }))}
                                className="btn-ghost h-9 px-3 text-[12px]"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
                                إخفاء التدوينة
                              </button>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => run(() => adminModerateReportAction({ reportId: report.id, action: 'delete', reason }))}
                                className="btn-danger h-9 px-3 text-[12px]"
                              >
                                حذف التدوينة
                              </button>
                            </>
                          ) : null}
                          {report.targetType === 'story' ? (
                            <>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => run(() => adminModerateReportAction({ reportId: report.id, action: 'hide', reason }))}
                                className="btn-ghost h-9 px-3 text-[12px]"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
                                إخفاء القصة
                              </button>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => run(() => adminModerateReportAction({ reportId: report.id, action: 'delete', reason }))}
                                className="btn-danger h-9 px-3 text-[12px]"
                              >
                                حذف القصة
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() =>
                              run(() =>
                                adminModerateReportAction({ reportId: report.id, action: 'suspend_user', reason, until: daysFromNow(7) }),
                              )
                            }
                            className="btn-danger h-9 px-3 text-[12px]"
                          >
                            إيقاف ٧ أيام
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => run(() => adminModerateReportAction({ reportId: report.id, action: 'resolve', reason }))}
                            className="btn-ghost h-9 px-3 text-[12px]"
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                            وسم كمحلول
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => run(() => adminModerateReportAction({ reportId: report.id, action: 'dismiss', reason }))}
                            className="btn-ghost h-9 px-3 text-[12px]"
                          >
                            رفض البلاغ
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}

      {activeTab === 'users' ? (
        <section className="px-4 sm:px-5">
          <form action="/admin" method="get" className="mb-3 flex items-center gap-2">
            <input type="hidden" name="tab" value="users" />
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" strokeWidth={1.75} />
              <input
                type="search"
                name="uq"
                defaultValue={userQuery}
                placeholder="ابحث باسم المستخدم أو الاسم…"
                aria-label="بحث الحسابات"
                className="field ps-9"
                dir="auto"
              />
            </div>
            <button type="submit" className="btn-ghost">بحث</button>
          </form>

          {users.length === 0 ? (
            <EmptyState icon={Users} title="لا توجد حسابات" description="جرّب استعلام بحث آخر." />
          ) : (
            <ul className="divide-y divide-line rounded-editorial border border-line bg-surface">
              {users.map((user) => {
                const isSelf = user.id === viewerId
                const reason = reasonByUser[user.id] ?? ''
                const days = daysByUser[user.id] ?? '7'
                return (
                  <li key={user.id} className="px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <Avatar src={null} name={user.fullName} size={36} />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/profile/${user.username}`}
                          className="block truncate text-[13px] font-medium text-ink hover:text-accent-text"
                        >
                          {user.fullName}
                        </Link>
                        <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                          @{user.username} · {formatCount(user.postCount)} تدوينة
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {user.isSuspended ? (
                          <span className="rounded-editorial border border-crimson/40 bg-crimson/10 px-2 py-0.5 text-[11px] text-crimson">
                            موقوف
                          </span>
                        ) : null}
                        {isAdmin && !isSelf ? (
                          <select
                            aria-label={`دور ${user.username}`}
                            value={user.role}
                            disabled={pending}
                            onChange={(event) =>
                              run(() => adminSetRoleAction({ userId: user.id, role: event.target.value as UserRole }))
                            }
                            className="field h-8 w-auto px-2 text-[12px]"
                          >
                            <option value="user">عضو</option>
                            <option value="moderator">مشرف</option>
                            <option value="admin">مدير</option>
                          </select>
                        ) : (
                          <span className="rounded-editorial border border-line px-2 py-0.5 text-[11px] text-ink-muted">
                            {user.role === 'admin' ? 'مدير' : user.role === 'moderator' ? 'مشرف' : 'عضو'}
                          </span>
                        )}
                      </div>
                    </div>

                    {!isSelf && (user.role !== 'admin' || isAdmin) ? (
                      <div className="mt-2.5 space-y-2">
                        {user.isSuspended ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[12px] text-ink-muted">
                              السبب: {user.suspendReason || 'غير محدد'}
                              {user.suspendedUntil
                                ? ` · حتى ${new Date(user.suspendedUntil).toLocaleDateString('ar-LY', { dateStyle: 'medium' })}`
                                : ' · دائم'}
                            </span>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => run(() => adminClearSuspensionAction(user.id))}
                              className="btn-ghost h-8 px-3 text-[12px]"
                            >
                              رفع الإيقاف
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap gap-2">
                              <input
                                value={reason}
                                onChange={(event) =>
                                  setReasonByUser((prev) => ({ ...prev, [user.id]: event.target.value }))
                                }
                                maxLength={300}
                                placeholder="سبب الإيقاف"
                                aria-label={`سبب إيقاف ${user.username}`}
                                className="field h-8 min-w-0 flex-1 text-[12px]"
                              />
                              <select
                                value={days}
                                onChange={(event) =>
                                  setDaysByUser((prev) => ({ ...prev, [user.id]: event.target.value }))
                                }
                                aria-label={`مدة إيقاف ${user.username}`}
                                className="field h-8 w-auto px-2 text-[12px]"
                              >
                                <option value="1">يوم</option>
                                <option value="3">٣ أيام</option>
                                <option value="7">٧ أيام</option>
                                <option value="30">٣٠ يوماً</option>
                                <option value="perm">دائم</option>
                              </select>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() =>
                                  run(() =>
                                    adminSetSuspensionAction({
                                      userId: user.id,
                                      until: days === 'perm' ? null : daysFromNow(Number(days)),
                                      reason,
                                    }),
                                  )
                                }
                                className="btn-danger h-8 px-3 text-[12px]"
                              >
                                إيقاف الحساب
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}

      {activeTab === 'logs' ? (
        <section className="px-4 sm:px-5">
          {logs.length === 0 ? (
            <EmptyState icon={History} title="السجل فارغ" description="ستظهر إجراءات الإشراف هنا فور تنفيذها." />
          ) : (
            <ul className="divide-y divide-line rounded-editorial border border-line bg-surface">
              {logs.map((log) => (
                <li key={log.id} className="px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-medium text-ink-soft">
                      {ACTION_LABELS[log.action] ?? log.action}
                      <span className="font-normal text-ink-muted"> · {log.actorName}</span>
                    </span>
                    <span className="text-[11px] text-ink-faint">
                      {new Date(log.createdAt).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                  {log.reason ? (
                    <p className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">{log.reason}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  )
}
