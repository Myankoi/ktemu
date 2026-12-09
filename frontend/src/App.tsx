import { useQuery } from '@tanstack/react-query'

interface HealthResponse {
  data: {
    service: string
    db: string
    embed: string
  }
}

export default function App() {
  const { data, isLoading, isError, refetch } = useQuery<HealthResponse>({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/api/health', { credentials: 'include' })
      if (!res.ok) throw new Error('Health check failed')
      return res.json()
    },
  })

  const status = data?.data

  return (
    <main className="min-h-dvh bg-bg-grouped px-4 pt-safe pb-safe flex items-center justify-center">
      <div className="w-full max-w-[390px] space-y-4 py-8">
        <header className="space-y-1">
          <p className="font-display text-2xl font-bold tracking-tight text-label-primary">
            ktemu
          </p>
          <p className="text-sm text-label-secondary">
            Pemeriksaan koneksi penuh: React PWA ke Go API, PostgreSQL pgvector, dan SigLIP 2 ONNX.
          </p>
        </header>

        <section className="rounded-card bg-bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-label-secondary">Go API Gateway</span>
            <span className="rounded-full bg-jade-soft px-2.5 py-1 text-xs font-semibold text-jade-ink">
              {isLoading ? 'Memeriksa...' : isError ? 'Terputus' : status?.service}
            </span>
          </div>
          <div className="h-[0.7px] bg-separator" />
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-label-secondary">PostgreSQL 16 + pgvector</span>
            <span className="rounded-full bg-jade-soft px-2.5 py-1 text-xs font-semibold text-jade-ink">
              {isLoading ? '...' : status?.db ?? 'offline'}
            </span>
          </div>
          <div className="h-[0.7px] bg-separator" />
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-label-secondary">Embed Sidecar (768d)</span>
            <span className="rounded-full bg-jade-soft px-2.5 py-1 text-xs font-semibold text-jade-ink">
              {isLoading ? '...' : status?.embed ?? 'offline'}
            </span>
          </div>
        </section>

        <button
          type="button"
          onClick={() => refetch()}
          className="w-full h-12 rounded-control bg-obsidian text-white font-semibold text-sm active:scale-[0.99] transition"
        >
          Uji Ulang Koneksi
        </button>
      </div>
    </main>
  )
}
