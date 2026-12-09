<div align="center">
  <img src="./frontend/public/mascots/temu-detective.svg" alt="Temu Mascot" width="108" height="108" />

  <h1>ktemu</h1>

  <p>
    <strong>Platform Lost &amp; Found Multimodal Peer-to-Peer (Mobile-First PWA)</strong><br />
    Cari barang hilang lewat foto atau Bahasa Indonesia sehari-hari, jaga privasi lewat verifikasi ciri rahasia, dan kunci serah terima dengan tiket QR.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Go-1.24-00ADD8?style=flat-square&logo=go&logoColor=white" alt="Go 1.24" />
    <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind v4" />
    <img src="https://img.shields.io/badge/PostgreSQL_16-pgvector-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL pgvector" />
    <img src="https://img.shields.io/badge/SigLIP_2-ONNX_768d-0D9468?style=flat-square" alt="SigLIP 2 ONNX" />
  </p>
</div>

---

## Apa yang Diselesaikan Ktemu?

1. **Pencarian Multimodal Hibrida (`SigLIP 2` + `pgvector` HNSW)**  
   Pencarian kata kunci biasa gagal saat penemu menulis *"tumbler navy"* sedangkan pemilik mencari *"botol minum biru"*. Ktemu memetakan foto dan teks Bahasa Indonesia ke ruang vektor 768 dimensi yang sama, lalu menggabungkan kemiripan visual, jarak `Haversine`, dan waktu laporan.
2. **Privasi Berlapis & Verifikasi Buta (*Blind Verification*)**  
   Metadata GPS (`EXIF`) otomatis dibersihkan saat foto diunggah. Foto barang sensitif (dompet, KTP, elektronik) disamarkan di peta publik, dan nomor WhatsApp penemu terkunci rapat sampai pengklaim berhasil menjawab pertanyaan ciri rahasia (maksimal 2 percobaan).
3. **Tiket Serah Terima Anti-Ghosting (48 Jam)**  
   Klaim yang disetujui menerbitkan tiket QR sekali pakai (`HMAC-SHA256`) beserta kode manual (`KTM-XXXX-XXXX`) yang diverifikasi secara atomik (`SELECT ... FOR UPDATE`). Jika lewat 48 jam tanpa serah terima, barang otomatis terbuka kembali di peta publik.

---

## Kenalan dengan **Temu** (9 Ekspresi Peta)

Setiap pengguna dapat memilih ekspresi **Temu** sebagai avatar aktif mereka di peta eksplorasi, sekaligus penanda konteks di seluruh alur aplikasi:

<div align="center">
<table>
  <tr>
    <td align="center"><img src="./frontend/public/mascots/temu-happy.svg" width="56" alt="Happy" /><br /><sub><b>Happy</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-cool.svg" width="56" alt="Cool" /><br /><sub><b>Cool</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-detective.svg" width="56" alt="Detective" /><br /><sub><b>Detective</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-panicked.svg" width="56" alt="Panicked" /><br /><sub><b>Panicked</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-radar.svg" width="56" alt="Radar" /><br /><sub><b>Radar</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-shy.svg" width="56" alt="Shy" /><br /><sub><b>Shy</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-thinking.svg" width="56" alt="Thinking" /><br /><sub><b>Thinking</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-sleepy.svg" width="56" alt="Sleepy" /><br /><sub><b>Sleepy</b></sub></td>
    <td align="center"><img src="./frontend/public/mascots/temu-ecstatic.svg" width="56" alt="Ecstatic" /><br /><sub><b>Ecstatic</b></sub></td>
  </tr>
</table>
</div>

---

## Arsitektur Sistem

```mermaid
flowchart LR
    Web["Frontend PWA<br/>React 19, Vite, Tailwind v4, Leaflet"]
    API["Go API Gateway (:8080)<br/>Echo v4, pgx/v5, Imaging, HMAC QR"]
    Embed["Embed Sidecar (:8001 Internal)<br/>FastAPI, FastEmbed ONNX SigLIP 2"]
    DB[("PostgreSQL 16 + pgvector<br/>8 Tabel + HNSW Index")]
    FS[("Local Storage<br/>public_blur & private")]

    Web -->|"REST + HttpOnly Cookie"| API
    API -->|"Internal HTTP"| Embed
    API -->|"SQL + ACID TX"| DB
    API --> FS
```

| Direktori | Stack Utama | Tanggung Jawab |
|---|---|---|
| `frontend/` | React 19, TypeScript, Tailwind v4, TanStack Query, Leaflet, PWA | UI *mobile-first* bebas API key peta berbayar, pemindai QR kamera, & Wallet Pass |
| `backend/` | Go 1.24, Echo v4, `pgx/v5`, `goose`, `disintegration/imaging`, `bluemonday` | Auth sesi `HttpOnly`, validasi *magic bytes*, strip EXIF + blur, fusi vektor, & anti-IDOR |
| `embed-service/` | Python 3.12, FastAPI, FastEmbed ONNX (`google/siglip2-base-patch16-224`) | Ekstraksi vektor teks & gambar 768d secara *stateless* di CPU (~54 ms/teks) |
| `storage/` | Local Volume (`private/` & `public_blur/`) | Pemisahan fisik foto asli terproteksi dari foto publik ter-blur |

---

## Menjalankan Lokal

**Prasyarat:** Docker & Docker Compose, Go `>= 1.24`, Node.js `>= 20`.

```bash
# 1. Siapkan environment (tanpa API key eksternal)
cp .env.example .env

# 2. Nyalakan PostgreSQL pgvector + SigLIP 2 ONNX sidecar
make up

# 3. Jalankan migrasi 8 tabel database
make migrate

# 4. Jalankan Go API (:8080) & React PWA (:5173) di dua terminal
make api
make web
```

### Pintasan `Makefile`

| Perintah | Fungsi |
|---|---|
| `make up` / `make down` | Menyalakan atau menghentikan container Docker |
| `make logs` | Memantau log container secara *real-time* |
| `make migrate` / `make migrate-rollback` | Menjalankan atau membatalkan 1 versi migrasi SQL |
| `make migrate-status` | Melihat daftar migrasi yang sudah diterapkan |
| `make migrate-create name=nama_migrasi` | Membuat berkas migrasi SQL baru (`goose`) |
