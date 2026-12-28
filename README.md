<div align="center">
  <img src="./frontend/public/mascots/temu-detective.svg" alt="Temu Mascot" width="104" height="104" />

  <h1>ktemu</h1>

  <p>
    <strong>Platform Lost &amp; Found Multimodal Peer-to-Peer (Mobile-First PWA + Desktop)</strong><br />
    Cari barang hilang lewat foto atau Bahasa Indonesia sehari-hari, lindungi privasi lewat verifikasi ciri rahasia, dan kunci serah terima dengan tiket QR.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Go-1.26-00ADD8?style=flat-square&logo=go&logoColor=white" alt="Go 1.26" />
    <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind v4" />
    <img src="https://img.shields.io/badge/PostgreSQL_16-pgvector-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL pgvector" />
    <img src="https://img.shields.io/badge/SigLIP_2-ONNX_768d-0D9468?style=flat-square&logo=onnx&logoColor=white" alt="SigLIP 2 ONNX" />
  </p>
</div>

---

## Ringkasan Masalah & Solusi

Laporan barang hilang di ruang publik masih tersebar di grup pesan dan catatan manual. Data resmi menunjukkan tingkat pengembalian barang temuan masih rendah: **26,5%** di TransJakarta (2025), **47,5%** di PT KAI (Jan-Jul 2026), dan **48,0%** di LRT Jabodebek (Jan-Okt 2026).

Ktemu menyelesaikan tiga akar masalah utamanya:

1. **Pencarian Multimodal Hibrida (`SigLIP 2` + Lexical Postgres + `Haversine`)**
   Pencarian kata kunci kaku gagal ketika penemu menulis *"tumbler matte"* sementara pemilik mencari *"botol minum hitam"* atau hanya mengunggah foto lama. Ktemu menggabungkan kemiripan visual (`image <-> image`) dan lintas-moda (`text <-> image`) terkalibrasi dari **SigLIP 2 768d** dengan pencocokan kata kunci word-boundary PostgreSQL, jarak radius `Haversine`, serta kebaruan laporan.
2. **Privasi Berlapis & Verifikasi Buta (*Blind Verification*)**
   Metadata GPS (`EXIF`) dibersihkan otomatis saat foto diunggah. Foto barang sensitif (`dompet_kartu`, `dokumen_ktp`, `elektronik`) disamarkan di peta publik (`storage/public_blur/`), sedangkan foto asli disimpan terpisah (`storage/private/`, anti-IDOR). Nomor WhatsApp penemu terkunci sampai pengklaim menjawab 1-2 pertanyaan ciri rahasia (maksimal 2 percobaan). Setelah serah terima selesai, akses foto asli dan kontak otomatis tertutup kembali.
3. **Tiket Serah Terima QR Anti-Ghosting (48 Jam) + Auto-Resolve**
   Klaim yang disetujui menerbitkan **Ktemu Pass** berisi QR bertanda tangan `HMAC-SHA256` dan kode manual `KTM-XXXX-XXXX` (verifikasi ACID `SELECT ... FOR UPDATE`, mencegah pemindaian ganda). Jika lewat 48 jam tanpa serah terima, tiket otomatis kedaluwarsa dan barang kembali terbuka di peta. Ketika serah terima berhasil, laporan kehilangan milik pengklaim yang cocok otomatis ditandai `returned`.
4. **Moderasi Admin & Jejak Audit Keamanan**
   Panel `/admin` menyediakan KPI sistem, inspeksi foto asli tanpa blur untuk laporan ditandai warga, pengarsipan/pemulihan laporan, penangguhan akun (langsung mencabut sesi aktif), serta log audit kronologis yang bisa diekspor ke CSV.

---

## Kenalan dengan **Temu** (9 Ekspresi Peta)

Setiap pengguna dapat memilih ekspresi **Temu** sebagai avatar aktif di peta eksplorasi:

<div align="center">
<table>
  <tr>
    <td align="center"><img src="./frontend/public/mascots/temu-happy.svg" width="52" alt="Happy" /><br /><sub><b>Happy</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-cool.svg" width="52" alt="Cool" /><br /><sub><b>Cool</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-detective.svg" width="52" alt="Detective" /><br /><sub><b>Detective</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-panicked.svg" width="52" alt="Panicked" /><br /><sub><b>Panicked</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-radar.svg" width="52" alt="Radar" /><br /><sub><b>Radar</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-shy.svg" width="52" alt="Shy" /><br /><sub><b>Shy</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-thinking.svg" width="52" alt="Thinking" /><br /><sub><b>Thinking</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-sleepy.svg" width="52" alt="Sleepy" /><br /><sub><b>Sleepy</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-ecstatic.svg" width="52" alt="Ecstatic" /><br /><sub><b>Ecstatic</b></sub></td>
  </tr>
</table>
</div>

---

## Arsitektur Sistem

```mermaid
flowchart LR
    Client["Browser / Mobile PWA"]
    Web["Web Proxy (Nginx Unprivileged :8080)<br/>React 19, Tailwind v4, Leaflet, PWA"]
    API["Go API Gateway (:8080)<br/>Echo v4, pgx/v5, Imaging, HMAC QR, RBAC"]
    Embed["Embed Sidecar (:8001 Internal)<br/>FastAPI, FastEmbed ONNX SigLIP 2"]
    DB[("PostgreSQL 16 + pgvector<br/>8 Tabel + HNSW Index")]
    FS[("Volume Storage<br/>private & public_blur")]

    Client -->|"HTTPS / HTTP"| Web
    Web -->|"/api & /uploads"| API
    API -->|"Internal HTTP"| Embed
    API -->|"SQL + ACID TX"| DB
    API --> FS
```

| Direktori | Stack Utama | Tanggung Jawab |
|---|---|---|
| `frontend/` | React 19, TypeScript, Tailwind v4, TanStack Query, Leaflet, `html5-qrcode`, PWA | Antarmuka mobile-first + desktop responsif, pemindai QR kamera/kode manual, Wallet Pass, dan Dashboard Admin |
| `backend/` | Go 1.26, Echo v4, `pgx/v5`, `goose`, `disintegration/imaging`, `bluemonday` | Auth sesi `HttpOnly`, validasi *magic bytes*, strip EXIF + blur, pencarian hibrida, tiket QR `HMAC-SHA256`, RBAC admin, dan `cmd/seed` |
| `embed-service/` | Python 3.12, FastAPI, FastEmbed ONNX (`google/siglip2-base-patch16-224`) | Ekstraksi vektor teks & gambar 768d di CPU secara *stateless* |
| `deploy/` | Caddy 2.9 (`Caddyfile`) + `docker-compose.prod.yml` | Reverse proxy produksi dengan TLS Let's Encrypt otomatis untuk domain `ktemu.app` |

---

## Cara Menjalankan (1 Perintah via Docker)

**Prasyarat:** Docker & Docker Compose (tanpa API key peta atau API key AI eksternal).

```bash
git clone https://github.com/myankoi/ktemu.git
cd ktemu
docker compose up -d --build
```

Setelah container `seeder` selesai (sekitar 1-2 menit pada run pertama untuk mengunduh model ONNX SigLIP 2 dan menanamkan 16 data demo), buka:

- **Aplikasi Web & PWA:** `http://localhost:3000`
- **Health Check API:** `http://localhost:3000/api/health`

Migrasi database (`goose`) dan pengisian data demo (`ktemu-seed`) berjalan otomatis dan idempoten saat pertama kali dijalankan.

### Akun Demo Siap Uji

| Peran | Email | Kata Sandi | Skenario Siap Pakai |
|---|---|---|---|
| **Penemu (User)** | `budi@ktemu.app` | `DemoKtemu2026!` | 12 laporan temuan di Jakarta/Tangerang + **1 Klaim Masuk** siap tinjau & terbitkan tiket QR |
| **Korban (User)** | `siti@ktemu.app` | `DemoKtemu2026!` | 4 laporan kehilangan (dengan foto & tanpa foto) dengan **Pencocokan Otomatis** aktif + 1 klaim `pending` |
| **Administrator** | `admin@ktemu.app` | `AdminKtemu2026!` | Akses `/admin`: KPI sistem, inspeksi foto asli, moderasi laporan, penangguhan akun, & ekspor CSV audit |

---

## Pengembangan Lokal (Hot-Reload)

```bash
cp .env.example .env
make dev-up     # Nyalakan PostgreSQL pgvector (:5433) + SigLIP 2 sidecar (:8001)
make api        # Jalankan Go API (:8080, auto-migrate)
make web        # Jalankan Vite PWA (:5173)
make seed       # (Opsional) Isi 16 barang demo + 3 akun demo ke DB lokal
```

---

## Deploy Produksi (`https://ktemu.app`)

Siapkan 1 server Linux (disarankan minimal 2 vCPU, 4 GB RAM agar model ONNX SigLIP 2 berjalan lega), arahkan DNS `A record` domain ke IP publik server, lalu jalankan:

```bash
cp .env.example .env
# Edit .env: isi POSTGRES_PASSWORD dan HANDOVER_HMAC_SECRET (minimal 32 byte acak)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Caddy otomatis mengurus sertifikat SSL Let's Encrypt untuk `ktemu.app` dan mengaktifkan cookie `Secure` (`APP_ENV=production`).
