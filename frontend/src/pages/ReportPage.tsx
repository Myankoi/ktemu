import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LocationPinPicker } from '../components/map/LocationPinPicker'
import { Button } from '../components/ui/Button'
import { DesktopTopNav } from '../components/ui/DesktopTopNav'
import { TemuMood } from '../components/ui/TemuMood'
import { useAuthMe } from '../features/auth/hooks'
import { useCreateItem } from '../features/items/hooks'
import {
  CATEGORY_OPTIONS,
  getCategoryLabel,
  isSensitiveCategory,
  type ItemCategory,
  type ItemType,
} from '../features/items/types'
import { ApiError } from '../lib/api'
import { useUserLocation } from '../lib/location'

interface RespondToLostContext {
  id: string
  title: string
  category: ItemCategory
  locationLabel: string
}

interface QuestionDraft {
  question_text: string
  expected_hint: string
}

function defaultLocalDateTime() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

export function ReportPage() {
  const { data: auth, isLoading: authLoading } = useAuthMe()
  const createItem = useCreateItem()
  const userLoc = useUserLocation()
  const navigate = useNavigate()
  const location = useLocation()
  const respondToLost = (
    location.state as { respondToLost?: RespondToLostContext } | null
  )?.respondToLost

  const [step, setStep] = useState<1 | 2>(1)
  const [mode, setMode] = useState<ItemType>('found')

  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<ItemCategory | ''>(
    () => respondToLost?.category ?? '',
  )
  const [description, setDescription] = useState('')
  const [isBlurred, setIsBlurred] = useState(() =>
    respondToLost ? isSensitiveCategory(respondToLost.category) : false,
  )
  const [categorySheetOpen, setCategorySheetOpen] = useState(false)

  const [lat, setLat] = useState(() => Number(userLoc.lat.toFixed(6)))
  const [lng, setLng] = useState(() => Number(userLoc.lng.toFixed(6)))
  const [locationLabel, setLocationLabel] = useState('')
  const [gpsStatus, setGpsStatus] = useState<string | null>(null)
  const [eventTimeLocal, setEventTimeLocal] = useState(defaultLocalDateTime)
  const [areaNote, setAreaNote] = useState('')

  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { question_text: '', expected_hint: '' },
  ])

  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  const galleryInputRef = useRef<HTMLInputElement | null>(null)
  const pinTouchedRef = useRef(false)

  useEffect(() => {
    if (userLoc.isRealGPS && !pinTouchedRef.current) {
      setLat(Number(userLoc.lat.toFixed(6)))
      setLng(Number(userLoc.lng.toFixed(6)))
    }
  }, [userLoc.isRealGPS, userLoc.lat, userLoc.lng])

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview)
    }
  }, [imagePreview])

  if (authLoading) {
    return (
      <div className="mx-auto min-h-dvh max-w-md bg-bg-grouped px-4 pt-safe">
        <div className="mt-6 h-64 animate-pulse rounded-card bg-bg-card" />
      </div>
    )
  }

  if (!auth) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-bg-grouped px-5 pt-safe pb-safe">
        <div className="rounded-card bg-bg-card px-5 py-8 text-center">
          <TemuMood mood="shy" size={84} className="mx-auto mb-4" />
          <h1
            className="text-[20px] font-bold text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Masuk untuk Melapor
          </h1>
          <p className="mx-auto mt-2 max-w-[270px] text-[14px] leading-relaxed text-label-secondary">
            Akun diperlukan agar laporan temuan atau kehilanganmu aman dan bisa
            diverifikasi saat serah terima.
          </p>
          <div className="mt-6 space-y-2.5">
            <Button
              onClick={() =>
                navigate('/login', { state: { from: '/report' } })
              }
            >
              Masuk ke Akun
            </Button>
            <Button variant="neutral" onClick={() => navigate(-1)}>
              Kembali
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return
    setImageError(null)

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Format foto harus JPG, PNG, atau WebP')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Ukuran foto maksimal 5 MB')
      return
    }

    if (imagePreview) URL.revokeObjectURL(imagePreview)
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  const handleSelectCategory = (cat: ItemCategory) => {
    setCategory(cat)
    if (mode === 'found') {
      setIsBlurred(isSensitiveCategory(cat))
    }
    setCategorySheetOpen(false)
  }

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Browser tidak mendukung GPS, silakan geser pin manual')
      return
    }
    setGpsStatus('Mengambil titik lokasi...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pinTouchedRef.current = true
        setLat(Number(pos.coords.latitude.toFixed(6)))
        setLng(Number(pos.coords.longitude.toFixed(6)))
        setGpsStatus('Titik GPS berhasil dipasang')
      },
      () => {
        setGpsStatus('Izin lokasi ditolak, silakan geser pin langsung di peta')
      },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  const updateQuestion = (
    idx: number,
    field: keyof QuestionDraft,
    val: string,
  ) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, [field]: val } : q)),
    )
  }

  const step1Valid =
    title.trim().length >= 3 &&
    category !== '' &&
    description.trim().length >= 10 &&
    (mode === 'lost' || imageFile !== null)

  const questionsValid =
    mode === 'lost' ||
    (questions.length >= 1 &&
      questions.every(
        (q) =>
          q.question_text.trim().length >= 5 &&
          q.expected_hint.trim().length >= 1,
      ))

  const step2Valid = locationLabel.trim().length >= 2 && questionsValid

  const handleSubmit = () => {
    if (!category || !step2Valid) return

    const finalDesc =
      mode === 'lost' && areaNote.trim()
        ? `${description.trim()} Catatan area: ${areaNote.trim()}`
        : description.trim()

    const parsedDate = eventTimeLocal ? new Date(eventTimeLocal) : new Date()

    createItem.mutate(
      {
        type: mode,
        title: title.trim(),
        description: finalDesc,
        category,
        latitude: lat,
        longitude: lng,
        location_label: locationLabel.trim(),
        event_time: parsedDate.toISOString(),
        is_blurred: mode === 'found' ? isBlurred : false,
        image: imageFile,
        questions:
          mode === 'found'
            ? questions.map((q) => ({
                question_text: q.question_text.trim(),
                expected_hint: q.expected_hint.trim(),
              }))
            : undefined,
      },
      {
        onSuccess: (res) => {
          if (mode === 'lost') {
            navigate(`/items/${res.item.id}/matches`, { replace: true })
            return
          }
          navigate(`/items/${res.item.id}`, { replace: true })
        },
      },
    )
  }

  const submitErr =
    createItem.error instanceof ApiError
      ? createItem.error.message
      : createItem.error
        ? 'Gagal menerbitkan laporan, silakan coba lagi'
        : null

  return (
    <div className="min-h-dvh bg-bg-grouped">
      <DesktopTopNav />
      <div className="mx-auto max-w-md px-4 pt-safe pb-10 lg:max-w-2xl lg:py-8">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      <header className="flex h-14 items-center justify-between pt-2">
        {step === 1 ? (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="text-[15px] font-medium text-jade-ink active:opacity-70"
          >
            Batal
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep(1)}
            className="inline-flex items-center gap-0.5 text-[15px] font-medium text-jade-ink active:opacity-70"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Kembali</span>
          </button>
        )}

        <h1
          className="text-[17px] font-bold text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {step === 1
            ? 'Lapor Barang'
            : mode === 'found'
              ? 'Lokasi & Verifikasi'
              : 'Lokasi Kehilangan'}
        </h1>

        <span className="tabular-nums text-[13px] font-medium text-label-secondary">
          Langkah {step}/2
        </span>
      </header>

      {step === 1 ? (
        <div className="mt-2 space-y-5">
          <div className="grid grid-cols-2 rounded-[12px] bg-[#E5E5EA] p-1">
            <button
              type="button"
              onClick={() => setMode('found')}
              className={[
                'h-9 rounded-[9px] text-[14px] font-semibold transition-all',
                mode === 'found'
                  ? 'bg-bg-card text-label-primary shadow-xs'
                  : 'text-label-secondary',
              ].join(' ')}
            >
              Saya Menemukan
            </button>
            <button
              type="button"
              onClick={() => setMode('lost')}
              className={[
                'h-9 rounded-[9px] text-[14px] font-semibold transition-all',
                mode === 'lost'
                  ? 'bg-bg-card text-label-primary shadow-xs'
                  : 'text-label-secondary',
              ].join(' ')}
            >
              Saya Kehilangan
            </button>
          </div>

          {respondToLost && mode === 'found' ? (
            <div className="rounded-card bg-jade-soft px-4 py-3.5 text-[13px] leading-snug text-jade-ink">
              <div className="font-bold">
                Menanggapi laporan hilang: {respondToLost.title}
              </div>
              <p className="mt-0.5 opacity-90">
                Kategori sudah diisi otomatis. Unggah foto barang di tanganmu
                supaya pemilik langsung menerima pencocokan aman.
              </p>
            </div>
          ) : null}

          {imageError ? (
            <div className="rounded-control bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger-ink">
              {imageError}
            </div>
          ) : null}

          {mode === 'found' ? (
            imagePreview ? (
              <div className="overflow-hidden rounded-card bg-bg-card">
                <div className="relative h-48 w-full overflow-hidden bg-bg-fill">
                  <img
                    src={imagePreview}
                    alt="Pratinjau barang"
                    className={[
                      'h-full w-full object-cover transition-all duration-300',
                      isBlurred ? 'scale-105 blur-xl' : '',
                    ].join(' ')}
                  />
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="absolute right-3 top-3 rounded-full bg-bg-card/95 px-3.5 py-1.5 text-[13px] font-semibold text-label-primary shadow-sm active:opacity-80"
                  >
                    Ubah Foto
                  </button>
                </div>
                <div className="flex items-center gap-2 px-4 py-3 text-[12px] text-label-secondary">
                  <Check className="h-4 w-4 shrink-0 text-jade" strokeWidth={2.5} />
                  <span>Metadata lokasi GPS pada foto dihapus otomatis</span>
                </div>
              </div>
            ) : (
              <div className="rounded-card border-2 border-dashed border-[#C7C7CC] bg-bg-card px-5 py-7 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-jade-soft text-jade-ink">
                  <Camera className="h-5 w-5" />
                </div>
                <h2
                  className="text-[16px] font-bold text-label-primary"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Tambah Foto Barang Temuan
                </h2>
                <p className="mx-auto mt-1.5 max-w-[270px] text-[13px] leading-relaxed text-label-secondary">
                  Ambil foto atau pilih dari galeri (JPG/PNG maks 5 MB). Data
                  lokasi foto dibersihkan otomatis.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <Button onClick={() => cameraInputRef.current?.click()}>
                    Ambil Foto
                  </Button>
                  <Button
                    variant="tinted"
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    Pilih Galeri
                  </Button>
                </div>
              </div>
            )
          ) : imagePreview ? (
            <div className="overflow-hidden rounded-card bg-bg-card">
              <div className="relative h-40 w-full overflow-hidden bg-bg-fill">
                <img
                  src={imagePreview}
                  alt="Pratinjau barang hilang"
                  className="h-full w-full object-cover"
                />
                <div className="absolute right-3 top-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="rounded-full bg-bg-card/95 px-3 py-1.5 text-[12px] font-semibold text-label-primary shadow-sm"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (imagePreview) URL.revokeObjectURL(imagePreview)
                      setImageFile(null)
                      setImagePreview(null)
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-danger-soft text-danger-ink shadow-sm"
                    aria-label="Hapus foto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-card bg-bg-card p-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-bg-fill text-label-secondary">
                <Camera className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold text-label-primary">
                  Foto Barang (Opsional)
                </div>
                <p className="text-[12px] leading-snug text-label-secondary">
                  Tidak wajib. Unggah jika punya foto lama untuk bantu
                  pencocokan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="shrink-0 rounded-control bg-jade-soft px-3.5 py-2 text-[13px] font-semibold text-jade-ink active:opacity-80"
              >
                Unggah
              </button>
            </div>
          )}

          <section>
            <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
              {mode === 'found' ? 'DETAIL BARANG' : 'DETAIL BARANG HILANG'}
            </h2>

            <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
              <label className="flex items-center gap-4 px-4 py-3.5">
                <span className="w-20 shrink-0 text-[15px] font-medium text-label-primary">
                  Judul
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    mode === 'found'
                      ? 'Contoh: Dompet kulit coklat'
                      : 'Contoh: Dompet lipat hitam polos'
                  }
                  className="min-w-0 flex-1 bg-transparent text-[15px] text-label-primary outline-none placeholder:text-label-tertiary"
                />
              </label>

              <button
                type="button"
                onClick={() => setCategorySheetOpen(true)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left active:bg-bg-fill"
              >
                <span className="text-[15px] font-medium text-label-primary">
                  Kategori
                </span>
                <span className="inline-flex items-center gap-1 text-[15px] text-label-secondary">
                  <span className={category ? 'text-label-primary' : ''}>
                    {category ? getCategoryLabel(category) : 'Pilih kategori'}
                  </span>
                  <ChevronRight className="h-4 w-4 text-label-tertiary" />
                </span>
              </button>

              <label className="block px-4 py-3.5">
                <span className="block text-[13px] font-medium text-label-secondary">
                  {mode === 'found'
                    ? 'Deskripsi Singkat (min. 10 karakter)'
                    : 'Ciri Khusus Barang (min. 10 karakter)'}
                </span>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    mode === 'found'
                      ? 'Jelaskan warna, ukuran, atau kondisi umum barang tanpa membocorkan isi sensitif.'
                      : 'Ada stiker kucing kecil di dalam, berisi KTP dan kartu MRT biru.'
                  }
                  className="mt-1.5 w-full resize-none bg-transparent text-[15px] leading-relaxed text-label-primary outline-none placeholder:text-label-tertiary"
                />
              </label>

              {mode === 'found' ? (
                <div className="flex items-center justify-between px-4 py-3.5">
                  <span className="text-[15px] font-medium text-label-primary">
                    Samarkan Foto Publik
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isBlurred}
                    onClick={() => setIsBlurred((v) => !v)}
                    className={[
                      'relative h-[30px] w-[50px] rounded-full transition-colors duration-200',
                      isBlurred ? 'bg-jade' : 'bg-[#D1D1D6]',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'block h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform duration-200',
                        isBlurred ? 'translate-x-[22px]' : 'translate-x-[2px]',
                      ].join(' ')}
                    />
                  </button>
                </div>
              ) : null}
            </div>
          </section>

          {mode === 'found' && isBlurred ? (
            <div className="flex items-center gap-3 rounded-card bg-jade-soft px-4 py-3.5">
              <TemuMood mood="shy" size={40} className="shrink-0" />
              <p className="text-[13px] leading-snug text-jade-ink">
                Disarankan aktif untuk dompet, identitas, atau elektronik agar
                terhindar dari klaim tebak-tebakan.
              </p>
            </div>
          ) : null}

          {mode === 'lost' ? (
            <div className="flex items-center gap-3 rounded-card bg-bg-card px-4 py-3.5">
              <TemuMood mood="detective" size={40} className="shrink-0" />
              <p className="text-[13px] leading-snug text-label-secondary">
                Laporan kehilangan tampil di peta sekitar agar warga ikut bantu
                mencari.
              </p>
            </div>
          ) : null}

          <Button
            disabled={!step1Valid}
            onClick={() => setStep(2)}
          >
            {mode === 'found'
              ? 'Lanjut ke Lokasi & Verifikasi'
              : 'Lanjut ke Lokasi Kehilangan'}
          </Button>
        </div>
      ) : (
        <div className="mt-2 space-y-5">
          {submitErr ? (
            <div className="rounded-control bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger-ink">
              {submitErr}
            </div>
          ) : null}

          <section>
            <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
              {mode === 'found' ? 'TITIK TEMUAN' : 'PERKIRAAN LOKASI TERAKHIR'}
            </h2>
            <div className="overflow-hidden rounded-card bg-bg-card">
              <LocationPinPicker
                lat={lat}
                lng={lng}
                mode={mode}
                onChange={(newLat, newLng) => {
                  pinTouchedRef.current = true
                  setLat(Number(newLat.toFixed(6)))
                  setLng(Number(newLng.toFixed(6)))
                }}
              />
              <div className="flex items-center gap-2.5 px-3.5 py-3">
                <MapPin
                  className={[
                    'h-5 w-5 shrink-0',
                    mode === 'found' ? 'text-jade' : 'text-lost',
                  ].join(' ')}
                />
                <input
                  type="text"
                  maxLength={160}
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder={
                    mode === 'found'
                      ? 'Stasiun MRT Dukuh Atas'
                      : 'Sekitar Halte TJ Tosari'
                  }
                  className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-label-primary outline-none placeholder:text-label-tertiary"
                />
                <button
                  type="button"
                  onClick={handleUseGPS}
                  className="shrink-0 text-[13px] font-semibold text-jade-ink active:opacity-70"
                >
                  Gunakan GPS
                </button>
              </div>
            </div>
            {gpsStatus ? (
              <p className="mt-1.5 px-1 text-[12px] text-label-secondary">
                {gpsStatus}
              </p>
            ) : null}
          </section>

          {mode === 'found' ? (
            <>
              <section>
                <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
                  PERTANYAAN VERIFIKASI PEMILIK
                </h2>

                <div className="space-y-3">
                  {questions.map((q, idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator"
                    >
                      <div className="px-4 py-3">
                        <div className="flex items-center justify-between">
                          <label className="text-[12px] font-medium text-label-secondary">
                            Pertanyaan {idx + 1}
                          </label>
                          {idx > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-[12px] font-semibold text-danger-ink"
                            >
                              Hapus
                            </button>
                          ) : null}
                        </div>
                        <input
                          type="text"
                          maxLength={200}
                          value={q.question_text}
                          onChange={(e) =>
                            updateQuestion(idx, 'question_text', e.target.value)
                          }
                          placeholder="Kartu atau tanda khusus apa yang ada di dalam?"
                          className="mt-1 w-full bg-transparent text-[15px] text-label-primary outline-none placeholder:text-label-tertiary"
                        />
                      </div>

                      <label className="block px-4 py-3">
                        <span className="block text-[12px] font-semibold text-jade-ink">
                          Kunci Jawaban Anda (Tersembunyi)
                        </span>
                        <input
                          type="text"
                          maxLength={200}
                          value={q.expected_hint}
                          onChange={(e) =>
                            updateQuestion(idx, 'expected_hint', e.target.value)
                          }
                          placeholder="Kartu MRT biru dan stiker kucing di slot kiri"
                          className="mt-1 w-full bg-transparent text-[15px] text-label-primary outline-none placeholder:text-label-tertiary"
                        />
                      </label>

                      {idx === questions.length - 1 && questions.length < 2 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) => [
                              ...prev,
                              { question_text: '', expected_hint: '' },
                            ])
                          }
                          className="flex w-full items-center gap-2 px-4 py-3 text-[14px] font-semibold text-jade-ink active:bg-bg-fill"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Tambah Pertanyaan Kedua (Maks 2)</span>
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex items-center gap-3 rounded-card bg-jade-soft px-4 py-3.5">
                <TemuMood mood="shy" size={40} className="shrink-0" />
                <p className="text-[13px] leading-snug text-jade-ink">
                  {respondToLost
                    ? 'Tanyakan detail khusus yang belum ditulis pada deskripsi laporan hilang agar tetap aman dari klaim tebak-tebakan.'
                    : 'Kunci jawaban tidak pernah tampil ke publik. Hanya Anda yang menilai kecocokan jawaban pengklaim.'}
                </p>
              </div>
            </>
          ) : (
            <>
              <section>
                <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
                  WAKTU &amp; CATATAN AREA
                </h2>
                <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
                  <label className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <span className="text-[15px] font-medium text-label-primary">
                      Waktu Terakhir
                    </span>
                    <input
                      type="datetime-local"
                      value={eventTimeLocal}
                      onChange={(e) => setEventTimeLocal(e.target.value)}
                      className="tabular-nums bg-transparent text-right text-[14px] text-label-secondary outline-none"
                    />
                  </label>
                  <label className="block px-4 py-3.5">
                    <span className="block text-[12px] font-medium text-label-secondary">
                      Catatan Lokasi (Opsional)
                    </span>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={areaNote}
                      onChange={(e) => setAreaNote(e.target.value)}
                      placeholder="Sekitar pintu keluar utara arah Jl. Blora, dekat tangga JPO."
                      className="mt-1 w-full resize-none bg-transparent text-[15px] text-label-primary outline-none placeholder:text-label-tertiary"
                    />
                  </label>
                </div>
              </section>

              <div className="flex items-center gap-3 rounded-card bg-bg-card px-4 py-3.5">
                <TemuMood mood="detective" size={40} className="shrink-0" />
                <p className="text-[13px] leading-snug text-label-secondary">
                  Setelah terbit, Ktemu langsung mencari kecocokan otomatis
                  dengan temuan di sekitar area ini.
                </p>
              </div>
            </>
          )}

          <Button
            disabled={!step2Valid}
            loading={createItem.isPending}
            onClick={handleSubmit}
          >
            {mode === 'found'
              ? 'Terbitkan Laporan Temuan'
              : 'Terbitkan Laporan Kehilangan'}
          </Button>
        </div>
      )}

      {categorySheetOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={() => setCategorySheetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-sheet bg-bg-card px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-obsidian-soft" />
            <div className="mb-3 flex items-center justify-between">
              <h2
                className="text-[18px] font-bold text-label-primary"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Pilih Kategori Barang
              </h2>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setCategorySheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-bg-fill text-label-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y-[0.5px] divide-separator">
              {CATEGORY_OPTIONS.map((opt) => {
                const selected = category === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectCategory(opt.value)}
                    className="flex w-full items-center justify-between py-3.5 text-left active:opacity-70"
                  >
                    <div>
                      <div className="text-[15px] font-medium text-label-primary">
                        {opt.label}
                      </div>
                      {opt.sensitive && mode === 'found' ? (
                        <div className="text-[12px] text-jade-ink">
                          Disarankan samarkan foto otomatis
                        </div>
                      ) : null}
                    </div>
                    {selected ? (
                      <Check className="h-5 w-5 text-jade" strokeWidth={2.5} />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}

      {createItem.isPending ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-6 backdrop-blur-[2px]">
          <div className="w-full max-w-[330px] rounded-sheet bg-bg-card p-6 text-center">
            <TemuMood mood="radar" size={64} className="mx-auto mb-3" />
            <h2
              className="text-[19px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {imageFile ? 'Menyimpan & Memindai Foto' : 'Menyimpan Laporan'}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-label-secondary">
              Sistem mengamankan privasi dan memetakan ciri visual barang Anda.
            </p>

            <div className="mt-4 space-y-2.5 rounded-[14px] bg-bg-grouped p-3.5 text-left text-[13px]">
              <div className="flex items-center gap-2.5 text-label-primary">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-jade-soft text-jade">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span>Data lokasi foto dibersihkan</span>
              </div>
              <div className="flex items-center gap-2.5 text-label-primary">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-jade-soft text-jade">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span>Foto asli diamankan di ruang privat</span>
              </div>
              <div className="flex items-center gap-2.5 font-semibold text-jade-ink">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-jade border-t-transparent" />
                <span>Memetakan ciri visual barang</span>
              </div>
            </div>

            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-bg-fill">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-jade" />
            </div>
            <p className="mt-2.5 text-[12px] text-label-tertiary">
              Estimasi selesai di bawah 2 detik
            </p>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  )
}
