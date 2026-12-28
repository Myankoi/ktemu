import {
  AlertTriangle,
  Download,
  Package,
  Shield,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import {
  getAdminAuditExportURL,
} from '../features/admin/api'
import {
  useAdminAuditLogs,
  useAdminItems,
  useAdminStats,
  useAdminUsers,
  useArchiveAdminItem,
  useDismissAdminItemFlags,
  useRestoreAdminItem,
  useUpdateAdminUserStatus,
} from '../features/admin/hooks'
import type {
  AdminItem,
  AdminUserRow,
  AuditLogEntry,
} from '../features/admin/types'
import { useAuthMe } from '../features/auth/hooks'
import { MOOD_OPTIONS } from '../features/auth/types'
import { getCategoryLabel } from '../features/items/types'
import { ApiError } from '../lib/api'

type AdminTab = 'overview' | 'audit' | 'users'
type ItemFilterKey = 'all' | 'flagged' | 'archived'
type AuditGroupKey = 'all' | 'qr' | 'claims' | 'moderation' | 'uploads'
type UserFilterKey = 'all' | 'flagged' | 'inactive'

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'AD'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function formatAuditTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

function formatHourMin(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

function getActionTone(action: string): string {
  if (
    action.includes('VERIFIED') ||
    action.includes('APPROVED') ||
    action.includes('AUTO_RESOLVED') ||
    action.includes('RESTORED') ||
    action.includes('REACTIVATED')
  ) {
    return 'bg-jade-soft text-jade-ink'
  }
  if (
    action.includes('ARCHIVED') ||
    action.includes('SUSPENDED') ||
    action.includes('REJECTED')
  ) {
    return 'bg-danger-soft text-danger-ink'
  }
  if (
    action.includes('FLAG') ||
    action.includes('EXPIRED') ||
    action.includes('LIMIT')
  ) {
    return 'bg-lost-soft text-lost-ink'
  }
  return 'bg-bg-fill text-label-secondary'
}

function summarizeAuditEntry(entry: AuditLogEntry): string {
  const meta = entry.metadata ?? {}
  const str = (k: string) => (typeof meta[k] === 'string' ? (meta[k] as string) : '')

  switch (entry.action) {
    case 'HANDOVER_VERIFIED':
      return `${entry.actor_name} memverifikasi tiket ${str('short_code') || 'QR'}, status barang dikunci selesai.`
    case 'TICKET_ISSUED':
      return `Tiket serah terima ${str('short_code')} diterbitkan dengan masa berlaku 48 jam.`
    case 'CLAIM_APPROVED':
      return `Klaim disetujui oleh ${entry.actor_name}, akses foto asli dan titik temu dibuka.`
    case 'CLAIM_SUBMITTED':
      return `${entry.actor_name} mengirim jawaban verifikasi ciri rahasia.`
    case 'CLAIM_REJECTED':
      return `${entry.actor_name} menolak jawaban klaim yang tidak sesuai.`
    case 'CLAIM_CANCELLED':
      return `Klaim dibatalkan dan barang dibuka kembali untuk pencarian.`
    case 'TICKET_AUTO_EXPIRED':
      return `Tiket melewati batas 48 jam dan barang dibuka kembali otomatis.`
    case 'LOST_ITEM_AUTO_RESOLVED':
      return `Laporan kehilangan milik pengklaim otomatis ditandai selesai setelah serah terima.`
    case 'EXIF_STRIPPED':
      return `Metadata lokasi GPS pada foto dibersihkan sebelum versi publik dibuat.`
    case 'ITEM_CREATED':
      return `${entry.actor_name} menerbitkan laporan ${str('type') === 'lost' ? 'kehilangan' : 'temuan'} baru.`
    case 'ITEM_FLAGGED':
      return `Warga menandai laporan dengan alasan: ${str('reason') || 'perlu ditinjau'}.`
    case 'ITEM_ARCHIVED_ADMIN':
      return `Admin mengarsipkan laporan: ${str('reason') || 'melanggar ketentuan'}.`
    case 'ITEM_RESTORED_ADMIN':
      return `Admin memulihkan laporan kembali aktif di peta.`
    case 'ITEM_FLAG_DISMISSED_ADMIN':
      return `Admin meninjau laporan dan membersihkan tanda peringatan.`
    case 'USER_SUSPENDED_ADMIN':
      return `Admin menangguhkan akun dan mencabut seluruh sesi aktif (${str('reason') || 'pelanggaran'}).`
    case 'USER_REACTIVATED_ADMIN':
      return `Admin mengaktifkan kembali akun pengguna.`
    default:
      return `${entry.actor_name} menjalankan ${entry.action} pada ${entry.entity}.`
  }
}

export function AdminDashboardPage() {
  const navigate = useNavigate()
  const { data: auth, isLoading: authLoading } = useAuthMe()
  const isAdmin = auth?.user.role === 'admin'

  const [tab, setTab] = useState<AdminTab>('overview')
  const [itemFilter, setItemFilter] = useState<ItemFilterKey>('all')
  const [selectedItem, setSelectedItem] = useState<AdminItem | null>(null)
  const [archiveReason, setArchiveReason] = useState('')

  const [auditGroup, setAuditGroup] = useState<AuditGroupKey>('all')
  const [auditPage, setAuditPage] = useState(1)

  const [userFilter, setUserFilter] = useState<UserFilterKey>('all')
  const [userModalTarget, setUserModalTarget] = useState<AdminUserRow | null>(null)
  const [userActionReason, setUserActionReason] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2600)
  }

  const statsQ = useAdminStats(isAdmin)
  const itemsQ = useAdminItems(
    {
      flagged: itemFilter === 'flagged',
      status: itemFilter === 'archived' ? 'archived' : undefined,
      limit: 30,
    },
    isAdmin,
  )
  const recentAuditQ = useAdminAuditLogs({ limit: 8 }, isAdmin && tab === 'overview')
  const fullAuditQ = useAdminAuditLogs(
    { group: auditGroup, page: auditPage, limit: 25 },
    isAdmin && tab === 'audit',
  )
  const usersQ = useAdminUsers({ filter: userFilter, limit: 30 }, isAdmin && tab === 'users')

  const archiveMut = useArchiveAdminItem()
  const restoreMut = useRestoreAdminItem()
  const dismissMut = useDismissAdminItemFlags()
  const userStatusMut = useUpdateAdminUserStatus()

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-bg-grouped p-6">
        <div className="mx-auto max-w-[1280px] space-y-4">
          <div className="h-14 animate-pulse rounded-card bg-bg-card" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-card bg-bg-card" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-grouped px-4">
        <div className="w-full max-w-md rounded-[24px] bg-bg-card p-8 text-center">
          <TemuMood mood="shy" size={80} className="mx-auto mb-4" />
          <h1
            className="text-[22px] font-bold text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Akses Khusus Administrator
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-label-secondary">
            Halaman moderasi dan log audit keamanan hanya tersedia untuk akun
            administrator Ktemu.
          </p>
          <div className="mt-6 space-y-2.5">
            {!auth ? (
              <Button onClick={() => navigate('/login')}>Masuk sebagai Admin</Button>
            ) : null}
            <Button variant="neutral" onClick={() => navigate('/')}>
              Kembali ke Peta
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const stats = statsQ.data?.stats
  const adminItems = itemsQ.data?.data.items ?? []
  const recentAudits = recentAuditQ.data?.data.audit_logs ?? []
  const fullAudits = fullAuditQ.data?.data.audit_logs ?? []
  const fullAuditMeta = fullAuditQ.data?.meta ?? { page: 1, limit: 25, total: 0 }
  const adminUsers = usersQ.data?.data.users ?? []

  const openInspect = (item: AdminItem) => {
    setSelectedItem(item)
    setArchiveReason(
      item.last_flag_reason
        ? `Diarsipkan moderator: ${item.last_flag_reason}`
        : '',
    )
    archiveMut.reset()
    restoreMut.reset()
    dismissMut.reset()
  }

  const handleArchive = () => {
    if (!selectedItem || archiveReason.trim().length < 3) return
    archiveMut.mutate(
      { itemId: selectedItem.id, reason: archiveReason.trim() },
      {
        onSuccess: () => {
          setSelectedItem(null)
          setArchiveReason('')
          showToast('Laporan diarsipkan dan dicatat di log audit')
        },
      },
    )
  }

  const handleRestore = (item: AdminItem) => {
    restoreMut.mutate(
      { itemId: item.id, reason: 'Dipulihkan kembali oleh moderator' },
      {
        onSuccess: () => {
          if (selectedItem?.id === item.id) setSelectedItem(null)
          showToast('Laporan dipulihkan kembali ke peta publik')
        },
      },
    )
  }

  const handleDismissFlags = () => {
    if (!selectedItem) return
    dismissMut.mutate(
      { itemId: selectedItem.id, reason: 'Laporan diverifikasi layak oleh moderator' },
      {
        onSuccess: () => {
          setSelectedItem(null)
          showToast('Tanda peringatan dibersihkan, laporan tetap aktif')
        },
      },
    )
  }

  const handleConfirmUserStatus = () => {
    if (!userModalTarget) return
    const nextActive = !userModalTarget.is_active
    userStatusMut.mutate(
      {
        userId: userModalTarget.id,
        isActive: nextActive,
        reason: userActionReason.trim() || (nextActive ? 'Akun dipulihkan moderator' : 'Pelanggaran kebijakan platform'),
      },
      {
        onSuccess: () => {
          setUserModalTarget(null)
          setUserActionReason('')
          showToast(
            nextActive
              ? 'Akun pengguna berhasil diaktifkan kembali'
              : 'Akun ditangguhkan dan seluruh sesi aktif dicabut',
          )
        },
      },
    )
  }

  const moderationErr =
    (archiveMut.error instanceof ApiError ? archiveMut.error.message : null) ??
    (restoreMut.error instanceof ApiError ? restoreMut.error.message : null) ??
    (dismissMut.error instanceof ApiError ? dismissMut.error.message : null)

  const userActionErr =
    userStatusMut.error instanceof ApiError ? userStatusMut.error.message : null

  return (
    <div className="min-h-dvh bg-bg-grouped pb-16">
      <header className="sticky top-0 z-40 border-b-[0.5px] border-separator bg-bg-card">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-[22px] font-bold tracking-tight text-label-primary"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                ktemu
              </button>
              <span className="inline-flex items-center gap-1 rounded-pill bg-jade-soft px-3 py-1 text-[12px] font-semibold text-jade-ink">
                <Shield className="h-3.5 w-3.5" />
                <span>Admin Moderasi</span>
              </span>
            </div>

            <nav aria-label="Navigasi admin" className="flex items-center gap-1">
              {[
                { key: 'overview' as const, label: 'Ringkasan & Moderasi' },
                { key: 'audit' as const, label: 'Audit Keamanan' },
                { key: 'users' as const, label: 'Pengguna' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTab(t.key)
                    setSelectedItem(null)
                  }}
                  className={`rounded-pill px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    tab === t.key
                      ? 'bg-obsidian text-white'
                      : 'text-label-secondary hover:text-label-primary'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-[13px] font-semibold text-jade-ink hover:opacity-80"
            >
              Kembali ke Peta
            </button>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-jade text-[13px] font-bold text-white">
              {getInitials(auth.user.name)}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 pt-6 sm:px-6 lg:pt-8">
        {toast ? (
          <div className="mb-5 rounded-control bg-obsidian px-4 py-3 text-center text-[13px] font-medium text-white">
            {toast}
          </div>
        ) : null}

        {tab === 'overview' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1
                  className="text-[26px] font-bold tracking-tight text-label-primary sm:text-[28px]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Moderasi &amp; Keamanan Sistem
                </h1>
                <p className="mt-1 text-[14px] text-label-secondary">
                  Pantau kelayakan laporan publik, serah terima tiket QR, dan
                  catatan audit keamanan.
                </p>
              </div>
              <a
                href={getAdminAuditExportURL('all')}
                className="inline-flex items-center gap-2 rounded-control bg-jade-soft px-4 py-2.5 text-[13px] font-semibold text-jade-ink hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                <span>Ekspor Log CSV</span>
              </a>
            </div>

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Laporan Aktif"
                value={String(stats?.active_items_count ?? 0)}
                sub={`+${stats?.today_items_count ?? 0} laporan 24 jam terakhir`}
                tone="jade"
              />
              <KpiCard
                label="Barang Kembali"
                value={String(stats?.returned_items_count ?? 0)}
                sub="Terverifikasi tiket QR"
                tone="jade"
              />
              <KpiCard
                label="Perlu Ditinjau"
                value={String(stats?.flagged_items_count ?? 0)}
                sub="Laporan ditandai warga"
                tone="lost"
              />
              <KpiCard
                label="Integritas Tiket"
                value={`${Math.round(stats?.ticket_integrity_pct ?? 100)}%`}
                sub="Nol pemindaian ganda"
                tone="jade"
              />
            </section>

            <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.55fr_1fr] lg:items-start">
              <div className="rounded-[22px] bg-bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
                  <h2
                    className="text-[18px] font-bold text-label-primary"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {selectedItem
                      ? 'Antrean Laporan Moderasi'
                      : 'Moderasi Laporan Terbaru'}
                  </h2>

                  <div className="inline-flex rounded-[10px] bg-bg-fill p-1 text-[12px] font-semibold">
                    {[
                      { key: 'all' as const, label: 'Semua' },
                      {
                        key: 'flagged' as const,
                        label: `Ditandai (${stats?.flagged_items_count ?? 0})`,
                      },
                      {
                        key: 'archived' as const,
                        label: `Arsip (${stats?.archived_items_count ?? 0})`,
                      },
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setItemFilter(f.key)}
                        className={`rounded-[8px] px-3 py-1.5 transition-colors ${
                          itemFilter === f.key
                            ? 'bg-bg-card text-label-primary shadow-xs'
                            : 'text-label-secondary'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {itemsQ.isLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-16 animate-pulse rounded-control bg-bg-grouped" />
                    ))}
                  </div>
                ) : adminItems.length === 0 ? (
                  <div className="py-10 text-center text-[14px] text-label-secondary">
                    Tidak ada laporan pada filter ini.
                  </div>
                ) : (
                  <div className="divide-y-[0.5px] divide-separator">
                    {adminItems.map((it) => {
                      const isPicked = selectedItem?.id === it.id
                      const statusPill =
                        it.status === 'returned'
                          ? { label: 'Selesai QR', cls: 'bg-jade-soft text-jade-ink' }
                          : it.status === 'archived'
                            ? { label: 'Disembunyikan', cls: 'bg-danger-soft text-danger-ink' }
                            : it.flag_count > 0
                              ? { label: 'Perlu Tinjau', cls: 'bg-lost-soft text-lost-ink' }
                              : it.status === 'claimed'
                                ? { label: 'Diklaim', cls: 'bg-lost-soft text-lost-ink' }
                                : { label: 'Aktif', cls: 'bg-jade-soft text-jade-ink' }

                      return (
                        <div
                          key={it.id}
                          onClick={() => openInspect(it)}
                          className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-[14px] px-2.5 py-3.5 transition-colors hover:bg-bg-grouped/70 ${
                            isPicked ? 'bg-lost-soft/75' : ''
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {it.image_public_url ? (
                              <img
                                src={it.image_public_url}
                                alt={it.title}
                                className="h-12 w-12 shrink-0 rounded-[12px] bg-bg-fill object-cover"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-bg-fill text-label-tertiary">
                                {it.flag_count > 0 ? (
                                  <AlertTriangle className="h-5 w-5 text-danger" />
                                ) : (
                                  <Package className="h-5 w-5" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-[14px] font-bold text-label-primary">
                                {it.title}
                              </div>
                              <div className="truncate text-[12px] text-label-secondary">
                                {it.location_label}
                                {it.flag_count > 0
                                  ? `, Ditandai (${it.flag_count}x)`
                                  : it.is_blurred
                                    ? ', Foto Disamarkan'
                                    : ''}
                              </div>
                            </div>
                          </div>

                          <div className="hidden text-[13px] text-label-secondary md:block">
                            {it.reporter_name}
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-pill px-2.5 py-1 text-[11px] font-semibold ${statusPill.cls}`}
                            >
                              {statusPill.label}
                            </span>

                            {it.status === 'archived' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleRestore(it)
                                }}
                                className="rounded-pill bg-bg-fill px-3 py-1 text-[12px] font-semibold text-label-primary hover:opacity-80"
                              >
                                Pulihkan
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openInspect(it)
                                }}
                                className={`rounded-pill px-3 py-1 text-[12px] font-semibold ${
                                  it.flag_count > 0
                                    ? 'bg-jade-soft text-jade-ink'
                                    : 'bg-bg-fill text-label-primary'
                                }`}
                              >
                                {it.flag_count > 0 ? 'Tinjau' : 'Detail'}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {selectedItem ? (
                <aside className="rounded-[22px] bg-bg-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-pill bg-jade-soft px-3 py-1 text-[11px] font-bold tracking-wider text-jade-ink uppercase">
                      Inspeksi Admin (Foto Asli Terbuka)
                    </span>
                    <button
                      type="button"
                      aria-label="Tutup panel inspeksi"
                      onClick={() => setSelectedItem(null)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-bg-fill text-label-secondary"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {selectedItem.has_original_image ? (
                    <div className="mt-4 overflow-hidden rounded-[16px] bg-bg-fill">
                      <img
                        src={`/api/items/${selectedItem.id}/original-image`}
                        alt={selectedItem.title}
                        className="h-52 w-full object-cover"
                      />
                    </div>
                  ) : null}

                  <h3
                    className="mt-4 text-[20px] font-bold text-label-primary"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {selectedItem.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-label-secondary">
                    Pelapor: {selectedItem.reporter_name} ({selectedItem.reporter_email}),
                    Lokasi: {selectedItem.location_label}, Kategori:{' '}
                    {getCategoryLabel(selectedItem.category)}
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-label-primary">
                    {selectedItem.description}
                  </p>

                  {selectedItem.flag_count > 0 ? (
                    <div className="mt-4 rounded-[14px] bg-lost-soft p-3.5 text-[13px]">
                      <div className="font-bold text-lost-ink">
                        Alasan Penandaan Warga ({selectedItem.flag_count} Laporan)
                      </div>
                      <p className="mt-1 text-label-primary">
                        {selectedItem.last_flag_reason || 'Dilaporkan oleh warga untuk ditinjau.'}
                      </p>
                    </div>
                  ) : null}

                  {selectedItem.status !== 'returned' && selectedItem.status !== 'archived' ? (
                    <>
                      <div className="mt-4 rounded-[14px] bg-bg-grouped p-3.5">
                        <label className="block text-[11px] font-bold tracking-wider text-label-secondary uppercase">
                          Alasan Arsipkan / Moderasi (Tercatat di Audit Log)
                        </label>
                        <textarea
                          rows={2}
                          value={archiveReason}
                          onChange={(e) => setArchiveReason(e.target.value)}
                          placeholder="Contoh: Duplikat laporan atau konten spam promosi, diarsipkan agar peta tetap bersih."
                          className="mt-1.5 w-full resize-none bg-transparent text-[13px] text-label-primary outline-none placeholder:text-label-tertiary"
                        />
                      </div>

                      {moderationErr ? (
                        <div className="mt-3 rounded-control bg-danger-soft px-3.5 py-2 text-[12px] text-danger-ink">
                          {moderationErr}
                        </div>
                      ) : null}

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <Button
                          variant="neutral"
                          loading={dismissMut.isPending}
                          onClick={handleDismissFlags}
                        >
                          Biarkan Tetap Aktif
                        </Button>
                        <button
                          type="button"
                          disabled={archiveReason.trim().length < 3 || archiveMut.isPending}
                          onClick={handleArchive}
                          className="flex h-12 items-center justify-center rounded-pill bg-danger-soft px-4 text-[14px] font-semibold text-danger-ink disabled:opacity-45"
                        >
                          {archiveMut.isPending ? 'Mengarsipkan...' : 'Arsipkan Laporan'}
                        </button>
                      </div>
                    </>
                  ) : selectedItem.status === 'archived' ? (
                    <div className="mt-4">
                      <Button
                        variant="positive"
                        loading={restoreMut.isPending}
                        onClick={() => handleRestore(selectedItem)}
                      >
                        Pulihkan Laporan ke Peta
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-[14px] bg-jade-soft p-3.5 text-[13px] font-semibold text-jade-ink">
                      Barang ini sudah dikembalikan sah melalui tiket QR.
                    </div>
                  )}
                </aside>
              ) : (
                <aside className="rounded-[22px] bg-bg-card p-5">
                  <div className="flex items-center justify-between gap-2 pb-4">
                    <h2
                      className="text-[18px] font-bold text-label-primary"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Jejak Audit Keamanan
                    </h2>
                    <span className="rounded-pill bg-jade-soft px-3 py-1 text-[12px] font-semibold text-jade-ink">
                      Real-time
                    </span>
                  </div>

                  <div className="divide-y-[0.5px] divide-separator">
                    {recentAudits.map((entry) => (
                      <div key={entry.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-pill px-2.5 py-0.5 font-mono text-[11px] font-bold ${getActionTone(entry.action)}`}
                          >
                            {entry.action}
                          </span>
                          <span className="tabular-nums text-[12px] text-label-tertiary">
                            {formatHourMin(entry.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] leading-snug text-label-primary">
                          {summarizeAuditEntry(entry)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setTab('audit')}
                    className="mt-4 flex h-10 w-full items-center justify-center rounded-pill bg-bg-grouped text-[13px] font-semibold text-label-primary hover:opacity-85"
                  >
                    Lihat Semua Log Audit
                  </button>
                </aside>
              )}
            </section>
          </div>
        ) : null}

        {tab === 'audit' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1
                  className="text-[26px] font-bold tracking-tight text-label-primary sm:text-[28px]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Log Audit Keamanan Sistem
                </h1>
                <p className="mt-1 text-[14px] text-label-secondary">
                  Rekam jejak kronologis untuk setiap verifikasi serah terima,
                  batas klaim, pembersihan foto, dan aksi admin.
                </p>
              </div>
              <a
                href={getAdminAuditExportURL(auditGroup)}
                className="inline-flex items-center gap-2 rounded-control bg-obsidian px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                <span>Ekspor Log CSV</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: 'all' as const, label: 'Semua Aktivitas' },
                  { key: 'qr' as const, label: 'Serah Terima QR' },
                  { key: 'claims' as const, label: 'Klaim & Batas' },
                  { key: 'moderation' as const, label: 'Moderasi Admin' },
                  { key: 'uploads' as const, label: 'Unggahan Foto' },
                ].map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => {
                      setAuditGroup(g.key)
                      setAuditPage(1)
                    }}
                    className={`rounded-pill px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                      auditGroup === g.key
                        ? 'bg-obsidian text-white'
                        : 'bg-bg-grouped text-label-primary hover:bg-bg-fill'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <span className="tabular-nums rounded-pill bg-jade-soft px-3 py-1 text-[12px] font-semibold text-jade-ink">
                {fullAuditMeta.total} Entri Tercatat
              </span>
            </div>

            <div className="overflow-x-auto rounded-[22px] bg-bg-card">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-b-[0.5px] border-separator text-[11px] font-semibold tracking-wider text-label-secondary uppercase">
                    <th className="px-5 py-3.5">Waktu</th>
                    <th className="px-4 py-3.5">Kode Aksi</th>
                    <th className="px-4 py-3.5">Aktor</th>
                    <th className="px-4 py-3.5">Entitas / IP</th>
                    <th className="px-5 py-3.5">Ringkasan Kejadian</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.5px] divide-separator">
                  {fullAudits.map((entry) => (
                    <tr key={entry.id} className="hover:bg-bg-grouped/50">
                      <td className="tabular-nums whitespace-nowrap px-5 py-3.5 text-label-secondary">
                        {formatAuditTime(entry.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`rounded-pill px-2.5 py-1 font-mono text-[11px] font-bold ${getActionTone(entry.action)}`}
                        >
                          {entry.action}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-label-primary">
                        {entry.actor_name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[12px] text-label-secondary">
                        {entry.entity}
                        {entry.entity_id ? ` #${entry.entity_id.slice(0, 6)}` : ''}
                        {entry.ip_address ? `, ${entry.ip_address}` : ''}
                      </td>
                      <td className="px-5 py-3.5 text-label-primary">
                        {summarizeAuditEntry(entry)}
                      </td>
                    </tr>
                  ))}
                  {!fullAuditQ.isLoading && fullAudits.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-label-secondary">
                        Belum ada catatan log audit untuk kategori ini.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>

              {fullAuditMeta.total > fullAuditMeta.limit ? (
                <div className="flex items-center justify-between border-t-[0.5px] border-separator px-5 py-3 text-[13px]">
                  <span className="tabular-nums text-label-secondary">
                    Halaman {auditPage} dari{' '}
                    {Math.max(1, Math.ceil(fullAuditMeta.total / fullAuditMeta.limit))}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={auditPage <= 1}
                      onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                      className="rounded-pill bg-bg-grouped px-3.5 py-1.5 font-semibold text-label-primary disabled:opacity-40"
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      disabled={auditPage * fullAuditMeta.limit >= fullAuditMeta.total}
                      onClick={() => setAuditPage((p) => p + 1)}
                      className="rounded-pill bg-bg-grouped px-3.5 py-1.5 font-semibold text-label-primary disabled:opacity-40"
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {tab === 'users' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1
                  className="text-[26px] font-bold tracking-tight text-label-primary sm:text-[28px]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Manajemen Pengguna &amp; Keamanan Akun
                </h1>
                <p className="mt-1 text-[14px] text-label-secondary">
                  Pantau aktivitas laporan serta tangguhkan akun yang melakukan
                  spam atau penyalahgunaan klaim.
                </p>
              </div>

              <div className="inline-flex rounded-[10px] bg-bg-fill p-1 text-[12px] font-semibold">
                {[
                  {
                    key: 'all' as const,
                    label: `Semua (${stats?.total_users_count ?? 0})`,
                  },
                  {
                    key: 'flagged' as const,
                    label: `Ditandai (${stats?.flagged_users_count ?? 0})`,
                  },
                  {
                    key: 'inactive' as const,
                    label: `Nonaktif (${stats?.suspended_users_count ?? 0})`,
                  },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setUserFilter(f.key)}
                    className={`rounded-[8px] px-3 py-1.5 transition-colors ${
                      userFilter === f.key
                        ? 'bg-bg-card text-label-primary shadow-xs'
                        : 'text-label-secondary'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <KpiCard
                label="Total Akun Terdaftar"
                value={String(stats?.total_users_count ?? 0)}
                sub="Semua pengguna terverifikasi"
                tone="jade"
              />
              <KpiCard
                label="Pengguna Aktif"
                value={String(stats?.active_users_count ?? 0)}
                sub="Dapat melapor & mengajukan klaim"
                tone="jade"
              />
              <KpiCard
                label="Akun Ditangguhkan"
                value={String(stats?.suspended_users_count ?? 0)}
                sub="Dibatasi karena pelanggaran berulang"
                tone="danger"
              />
            </section>

            <div className="overflow-x-auto rounded-[22px] bg-bg-card">
              <table className="w-full min-w-[740px] text-left text-[13px]">
                <thead>
                  <tr className="border-b-[0.5px] border-separator text-[11px] font-semibold tracking-wider text-label-secondary uppercase">
                    <th className="px-5 py-3.5">Pengguna</th>
                    <th className="px-4 py-3.5">Mood Peta</th>
                    <th className="px-4 py-3.5">Aktivitas</th>
                    <th className="px-4 py-3.5">Status Akun</th>
                    <th className="px-5 py-3.5">Tindakan Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.5px] divide-separator">
                  {adminUsers.map((u) => {
                    const needsReview =
                      u.is_active &&
                      (u.flagged_items_count > 0 || u.rejected_claims_count >= 2)
                    const moodLabel =
                      MOOD_OPTIONS.find((m) => m.value === u.avatar_mood)?.label ??
                      u.avatar_mood

                    return (
                      <tr key={u.id} className="hover:bg-bg-grouped/50">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                                !u.is_active
                                  ? 'bg-danger-soft text-danger-ink'
                                  : 'bg-jade-soft text-jade-ink'
                              }`}
                            >
                              {getInitials(u.name)}
                            </span>
                            <div>
                              <div className="font-bold text-label-primary">
                                {u.name}
                                {u.role === 'admin' ? (
                                  <span className="ml-2 rounded-pill bg-jade-soft px-2 py-0.5 text-[10px] font-bold text-jade-ink">
                                    Admin
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[12px] text-label-secondary">
                                {u.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-label-primary">
                          {moodLabel}
                        </td>
                        <td className="tabular-nums px-4 py-3.5 text-label-secondary">
                          {u.reports_count} laporan, {u.returned_count} serah terima selesai
                          {u.rejected_claims_count > 0
                            ? `, ${u.rejected_claims_count}x klaim ditolak`
                            : ''}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-pill px-2.5 py-1 text-[11px] font-semibold ${
                              !u.is_active
                                ? 'bg-danger-soft text-danger-ink'
                                : needsReview
                                  ? 'bg-lost-soft text-lost-ink'
                                  : 'bg-jade-soft text-jade-ink'
                            }`}
                          >
                            {!u.is_active
                              ? 'Nonaktif'
                              : needsReview
                                ? 'Perlu Tinjau'
                                : 'Aktif'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          {u.role === 'admin' ? (
                            <span className="text-[12px] text-label-tertiary">
                              Terlindungi
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setUserModalTarget(u)
                                setUserActionReason('')
                                userStatusMut.reset()
                              }}
                              className={`min-w-[144px] rounded-[10px] px-4 py-2 text-[13px] font-semibold transition-opacity hover:opacity-90 ${
                                !u.is_active
                                  ? 'bg-jade-soft text-jade-ink'
                                  : 'bg-danger-soft text-danger-ink'
                              }`}
                            >
                              {!u.is_active
                                ? 'Aktifkan Kembali'
                                : needsReview
                                  ? 'Tangguhkan Akun'
                                  : 'Nonaktifkan'}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                  {!usersQ.isLoading && adminUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-label-secondary">
                        Tidak ada pengguna pada filter ini.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </main>

      {userModalTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-5 backdrop-blur-[2px]"
          onClick={() => setUserModalTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-bg-card p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              className="text-[20px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {userModalTarget.is_active
                ? `Tangguhkan ${userModalTarget.name}?`
                : `Aktifkan kembali ${userModalTarget.name}?`}
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-label-secondary">
              {userModalTarget.is_active
                ? 'Seluruh sesi login pengguna ini akan langsung dicabut dan akun tidak dapat masuk sampai diaktifkan kembali.'
                : 'Pengguna akan kembali dapat masuk, melapor, dan mengajukan klaim barang.'}
            </p>

            <div className="mt-4 rounded-[14px] bg-bg-grouped p-3.5">
              <label className="block text-[11px] font-bold tracking-wider text-label-secondary uppercase">
                Catatan Audit Admin
              </label>
              <textarea
                rows={2}
                value={userActionReason}
                onChange={(e) => setUserActionReason(e.target.value)}
                placeholder={
                  userModalTarget.is_active
                    ? 'Contoh: Pengiriman klaim spam berulang pada beberapa laporan.'
                    : 'Contoh: Verifikasi ulang selesai, akses dipulihkan.'
                }
                className="mt-1.5 w-full resize-none bg-transparent text-[14px] text-label-primary outline-none placeholder:text-label-tertiary"
              />
            </div>

            {userActionErr ? (
              <div className="mt-3 rounded-control bg-danger-soft px-3.5 py-2 text-[12px] text-danger-ink">
                {userActionErr}
              </div>
            ) : null}

            <div className="mt-5 flex gap-2.5">
              <Button
                variant="neutral"
                onClick={() => setUserModalTarget(null)}
              >
                Batal
              </Button>
              <Button
                variant={userModalTarget.is_active ? 'destructive' : 'positive'}
                loading={userStatusMut.isPending}
                onClick={handleConfirmUserStatus}
              >
                {userModalTarget.is_active ? 'Ya, Tangguhkan' : 'Ya, Aktifkan'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function KpiCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub: string
  tone: 'jade' | 'lost' | 'danger'
}) {
  const subCls =
    tone === 'jade'
      ? 'text-jade-ink'
      : tone === 'lost'
        ? 'text-lost-ink'
        : 'text-danger-ink'

  return (
    <div className="rounded-[20px] bg-bg-card p-5">
      <div className="text-[13px] font-medium text-label-secondary">{label}</div>
      <div
        className="tabular-nums mt-1.5 text-[34px] font-bold leading-none text-label-primary"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {value}
      </div>
      <div className={`mt-2.5 text-[12px] font-semibold ${subCls}`}>{sub}</div>
    </div>
  )
}
