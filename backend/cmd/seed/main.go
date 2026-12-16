package main

import (
	"context"
	"embed"
	"log"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/myankoi/ktemu/backend/internal/config"
	"github.com/myankoi/ktemu/backend/internal/db"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/repository"
	"github.com/myankoi/ktemu/backend/internal/service"
	"golang.org/x/crypto/bcrypt"
)

//go:embed assets/*.jpg
var seedAssets embed.FS

type demoUser struct {
	Key        string
	Name       string
	Email      string
	Phone      string
	Password   string
	Role       string
	AvatarMood string
}

type demoQuestion struct {
	Question string
	Hint     string
}

type demoItem struct {
	OwnerKey      string
	Type          string
	Title         string
	Description   string
	Category      string
	Lat           float64
	Lng           float64
	LocationLabel string
	HoursAgo      int
	IsBlurred     bool
	AssetFile     string
	Questions     []demoQuestion
}

var demoUsers = []demoUser{
	{
		Key:        "admin",
		Name:       "Admin Ktemu",
		Email:      "admin@ktemu.app",
		Phone:      "6281290001000",
		Password:   "AdminKtemu2026!",
		Role:       "admin",
		AvatarMood: "cool",
	},
	{
		Key:        "budi",
		Name:       "Budi Santoso",
		Email:      "budi@ktemu.app",
		Phone:      "6281290001001",
		Password:   "DemoKtemu2026!",
		Role:       "user",
		AvatarMood: "happy",
	},
	{
		Key:        "siti",
		Name:       "Siti Rahma",
		Email:      "siti@ktemu.app",
		Phone:      "6281290001002",
		Password:   "DemoKtemu2026!",
		Role:       "user",
		AvatarMood: "detective",
	},
}

var demoItems = []demoItem{
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Dompet Kulit Coklat Lipat",
		Description:   "Dompet kulit warna coklat tua ditemukan di bangku peron dekat eskalator pintu keluar.",
		Category:      "dompet_kartu",
		Lat:           -6.2008,
		Lng:           106.8228,
		LocationLabel: "Stasiun MRT Dukuh Atas",
		HoursAgo:      4,
		IsBlurred:     true,
		AssetFile:     "assets/wallet_brown.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa merek dompet dan warna kartu transportasi di slot depan?",
				Hint:     "Eiger, kartu MRT warna biru",
			},
			{
				Question: "Ada stiker atau foto kecil apa di bagian dalam?",
				Hint:     "Stiker kucing kecil di slot kiri",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Tumbler Stainless Hitam Matte",
		Description:   "Tumbler minum hitam doff ukuran 500ml tertinggal di meja pojok dekat jendela kafe.",
		Category:      "botol_tumbler",
		Lat:           -6.2245,
		Lng:           106.8095,
		LocationLabel: "Kafe Area SCBD Sudirman",
		HoursAgo:      6,
		IsBlurred:     false,
		AssetFile:     "assets/tumbler_black.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa merek tumbler dan tanda kecil di bagian bawah botol?",
				Hint:     "Corkcicle, ada sedikit goresan di dasar botol",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Earbuds Wireless Putih + Casing",
		Description:   "Casing earbuds wireless warna putih tertinggal di meja kopi lantai 2.",
		Category:      "elektronik",
		Lat:           -6.2442,
		Lng:           106.7982,
		LocationLabel: "Kedai Kopi Blok M Square",
		HoursAgo:      9,
		IsBlurred:     true,
		AssetFile:     "assets/earbuds_white.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa nama Bluetooth perangkat saat terhubung ke ponsel?",
				Hint:     "AirPods Budi / Sinta Pro",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Kunci Motor Gantungan Kulit Coklat",
		Description:   "Satu kunci motor dengan gantungan kulit coklat ditemukan di depan konter resepsionis.",
		Category:      "kunci",
		Lat:           -6.2186,
		Lng:           106.8022,
		LocationLabel: "Lobby Pintu 5 GBK Senayan",
		HoursAgo:      11,
		IsBlurred:     false,
		AssetFile:     "assets/key_motor.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa merek motor dan tulisan pada gantungan kulitnya?",
				Hint:     "Honda Vario, gantungan bertuliskan Jogja",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Ransel Laptop Kanvas Hitam",
		Description:   "Tas ransel hitam polos tertinggal di kursi tunggu ruang publik stasiun.",
		Category:      "tas_ransel",
		Lat:           -6.1951,
		Lng:           106.8205,
		LocationLabel: "Halte TransJakarta Tosari",
		HoursAgo:      14,
		IsBlurred:     false,
		AssetFile:     "assets/backpack_black.jpg",
		Questions: []demoQuestion{
			{
				Question: "Barang utama apa yang ada di kompartemen depan ransel?",
				Hint:     "Buku catatan sampul hijau dan mouse wireless hitam",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Powerbank Hitam Slim + Kabel USB-C",
		Description:   "Powerbank warna hitam dengan kabel pendek USB-C ditemukan di meja baca perpustakaan.",
		Category:      "elektronik",
		Lat:           -6.1812,
		Lng:           106.8269,
		LocationLabel: "Perpustakaan Nasional Medan Merdeka",
		HoursAgo:      16,
		IsBlurred:     true,
		AssetFile:     "assets/powerbank_black.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa merek powerbank dan kapasitas mAh yang tertera?",
				Hint:     "Anker 10000mAh",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Kacamata Frame Hitam Kotak",
		Description:   "Kacamata minus frame hitam bentuk kotak tertinggal terlipat di atas meja makan.",
		Category:      "aksesoris_pakaian",
		Lat:           -6.2297,
		Lng:           106.8271,
		LocationLabel: "Food Court Kuningan City",
		HoursAgo:      19,
		IsBlurred:     false,
		AssetFile:     "assets/glasses_black.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa merek yang tercetak di gagang bagian dalam kacamata?",
				Hint:     "Owndays warna gagang dalam abu-abu",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Payung Lipat Biru Dongker",
		Description:   "Payung lipat otomatis warna biru dongker tertinggal di bangku halte bus.",
		Category:      "lainnya",
		Lat:           -6.2735,
		Lng:           106.7254,
		LocationLabel: "Halte Sektor 7 Bintaro Jaya",
		HoursAgo:      22,
		IsBlurred:     false,
		AssetFile:     "assets/umbrella_navy.jpg",
		Questions: []demoQuestion{
			{
				Question: "Ada tanda apa pada tali pegangan payung?",
				Hint:     "Pita kuning kecil diikat di gagang",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Card Holder Kulit Hitam Tipis",
		Description:   "Dompet kartu tipis warna hitam berisi beberapa kartu ditemukan di bangku taman mal.",
		Category:      "dompet_kartu",
		Lat:           -6.1956,
		Lng:           106.8219,
		LocationLabel: "West Mall Grand Indonesia",
		HoursAgo:      26,
		IsBlurred:     true,
		AssetFile:     "assets/cardholder_black.jpg",
		Questions: []demoQuestion{
			{
				Question: "Sebutkan dua kartu bank atau akses yang ada di dalamnya?",
				Hint:     "Kartu Flazz BCA dan kartu akses gedung Menara Thamrin",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Map Plastik Biru Berisi Dokumen",
		Description:   "Map plastik transparan warna biru berisi berkas penting tertinggal di ruang tunggu.",
		Category:      "dokumen_ktp",
		Lat:           -6.1857,
		Lng:           106.8108,
		LocationLabel: "Stasiun KRL Tanah Abang",
		HoursAgo:      30,
		IsBlurred:     true,
		AssetFile:     "assets/folder_blue.jpg",
		Questions: []demoQuestion{
			{
				Question: "Nama lengkap dan jenis dokumen utama di dalam map?",
				Hint:     "Salinan ijazah dan surat keterangan kerja",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Lanyard Abu-Abu & Holder ID Card",
		Description:   "Tali lanyard abu-abu dengan tempat kartu akses plastik ditemukan di dekat kasir.",
		Category:      "dokumen_ktp",
		Lat:           -6.2119,
		Lng:           106.8214,
		LocationLabel: "Stasiun MRT Setiabudi Astra",
		HoursAgo:      34,
		IsBlurred:     true,
		AssetFile:     "assets/lanyard_id.jpg",
		Questions: []demoQuestion{
			{
				Question: "Apa nama perusahaan atau instansi yang tertera di kartu akses?",
				Hint:     "Karyawan lantai 18 Menara Astra",
			},
		},
	},
	{
		OwnerKey:      "budi",
		Type:          "found",
		Title:         "Charger Laptop USB-C Putih",
		Description:   "Adaptor charger laptop USB-C warna putih tergulung rapi di meja coworking space.",
		Category:      "elektronik",
		Lat:           -6.3016,
		Lng:           106.6525,
		LocationLabel: "The Breeze BSD City",
		HoursAgo:      38,
		IsBlurred:     true,
		AssetFile:     "assets/charger_usbc.jpg",
		Questions: []demoQuestion{
			{
				Question: "Berapa watt daya adaptor dan ada stiker apa di bodinya?",
				Hint:     "65W, ada stiker inisial huruf R di samping colokan",
			},
		},
	},
	{
		OwnerKey:      "siti",
		Type:          "lost",
		Title:         "Tumbler Hitam Matte Hilang",
		Description:   "Tumbler stainless warna hitam matte 500ml tertinggal saat pulang kerja di area Sudirman SCBD.",
		Category:      "botol_tumbler",
		Lat:           -6.2252,
		Lng:           106.8101,
		LocationLabel: "Sekitar SCBD Sudirman",
		HoursAgo:      5,
		IsBlurred:     false,
		AssetFile:     "assets/tumbler_black.jpg",
	},
	{
		OwnerKey:      "siti",
		Type:          "lost",
		Title:         "Gantungan 3 Kunci Rumah Tag Hijau",
		Description:   "Tiga buah kunci rumah warna perak dengan tag plastik hijau terjatuh di jalur pejalan kaki taman.",
		Category:      "kunci",
		Lat:           -6.2414,
		Lng:           106.7995,
		LocationLabel: "Taman Literasi Blok M",
		HoursAgo:      8,
		IsBlurred:     false,
		AssetFile:     "assets/keys_house.jpg",
	},
	{
		OwnerKey:      "siti",
		Type:          "lost",
		Title:         "Ransel Laptop Hitam Polos Tertinggal",
		Description:   "Tas ransel laptop kanvas hitam polos berisi buku catatan hijau dan mouse wireless tertinggal di sekitar halte Tosari.",
		Category:      "tas_ransel",
		Lat:           -6.1955,
		Lng:           106.8208,
		LocationLabel: "Sekitar Halte Tosari Sudirman",
		HoursAgo:      12,
		IsBlurred:     false,
		AssetFile:     "",
	},
	{
		OwnerKey:      "siti",
		Type:          "lost",
		Title:         "Jam Tangan Rantai Silver Dial Gelap",
		Description:   "Jam tangan analog rantai stainless steel warna silver dengan dial gelap terlepas di area lobi.",
		Category:      "aksesoris_pakaian",
		Lat:           -6.2241,
		Lng:           106.8049,
		LocationLabel: "Plaza Senayan Lantai Dasar",
		HoursAgo:      15,
		IsBlurred:     false,
		AssetFile:     "assets/watch_silver.jpg",
	},
}

func main() {
	if strings.EqualFold(os.Getenv("SEED_DEMO_ENABLED"), "false") {
		log.Println("demo seeder skipped (SEED_DEMO_ENABLED=false)")
		return
	}

	cfg := config.Load()

	if err := db.RunMigrations(cfg.DatabaseURL); err != nil {
		log.Fatalf("seed migration failed: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()

	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("seed db connect failed: %v", err)
	}
	defer pool.Close()

	imagePipeline, err := service.NewImagePipeline(cfg.StoragePrivateDir, cfg.StoragePublicDir, cfg.MaxUploadMB)
	if err != nil {
		log.Fatalf("seed storage init failed: %v", err)
	}
	embedClient := service.NewEmbedClient(cfg.EmbedServiceURL, cfg.EmbedDim)
	itemRepo := repository.NewItemRepository(pool)
	claimRepo := repository.NewClaimRepository(pool)

	userIDs := make(map[string]string, len(demoUsers))
	for _, u := range demoUsers {
		id, err := ensureUser(ctx, pool, u)
		if err != nil {
			log.Fatalf("seed user %s failed: %v", u.Email, err)
		}
		userIDs[u.Key] = id
	}

	var (
		createdCount int
		skippedCount int
		walletItemID string
		walletQIDs   []string
	)

	for _, it := range demoItems {
		ownerID := userIDs[it.OwnerKey]

		existingID, err := findItemByOwnerAndTitle(ctx, pool, ownerID, it.Title)
		if err != nil {
			log.Fatalf("check existing item %q failed: %v", it.Title, err)
		}
		if existingID != "" {
			skippedCount++
			if it.Title == "Dompet Kulit Coklat Lipat" {
				walletItemID = existingID
			}
			continue
		}

		var (
			processed *service.ProcessedImage
			imgVec    []float32
		)
		if it.AssetFile != "" {
			rawImg, err := seedAssets.ReadFile(it.AssetFile)
			if err != nil {
				log.Fatalf("read embedded asset %s failed: %v", it.AssetFile, err)
			}

			processed, err = imagePipeline.ProcessAndSave(rawImg, it.IsBlurred)
			if err != nil {
				log.Fatalf("process image %s failed: %v", it.AssetFile, err)
			}

			imgVec, err = embedClient.EmbedImage(ctx, processed.CleanJPEG)
			if err != nil {
				imagePipeline.Cleanup(processed.FileName)
				log.Fatalf("embed image for %q failed: %v", it.Title, err)
			}
			imgVec = domain.L2Normalize(imgVec)
		}

		txtVec, err := embedClient.EmbedText(ctx, it.Title+". "+it.Description)
		if err != nil {
			if processed != nil {
				imagePipeline.Cleanup(processed.FileName)
			}
			log.Fatalf("embed text for %q failed: %v", it.Title, err)
		}
		txtVec = domain.L2Normalize(txtVec)
		fusedVec := domain.FuseVectors(imgVec, txtVec, 0.5)

		var priv, pub *string
		if processed != nil {
			p1 := processed.PrivatePath
			p2 := processed.PublicPath
			priv = &p1
			pub = &p2
		}
		qs := make([]domain.ItemQuestion, 0, len(it.Questions))
		for idx, q := range it.Questions {
			qs = append(qs, domain.ItemQuestion{
				QuestionText: q.Question,
				ExpectedHint: q.Hint,
				SortOrder:    idx + 1,
			})
		}

		saved, err := itemRepo.CreateItemTx(ctx, repository.CreateItemParams{
			Item: domain.Item{
				ReporterID:       ownerID,
				Type:             it.Type,
				Title:            it.Title,
				Description:      it.Description,
				Category:         it.Category,
				Latitude:         it.Lat,
				Longitude:        it.Lng,
				LocationLabel:    it.LocationLabel,
				EventTime:        time.Now().Add(-time.Duration(it.HoursAgo) * time.Hour),
				IsBlurred:        it.IsBlurred,
				ImagePrivatePath: priv,
				ImagePublicPath:  pub,
			},
			ImageVec:     domain.FormatVector(imgVec),
			TextVec:      domain.FormatVector(txtVec),
			FusedVec:     domain.FormatVector(fusedVec),
			Questions:    qs,
			IPAddress:    "127.0.0.1",
			StrippedEXIF: processed != nil,
		})
		if err != nil {
			if processed != nil {
				imagePipeline.Cleanup(processed.FileName)
			}
			log.Fatalf("insert item %q failed: %v", it.Title, err)
		}

		createdCount++
		if it.Title == "Dompet Kulit Coklat Lipat" {
			walletItemID = saved.ID
			for _, q := range saved.Questions {
				walletQIDs = append(walletQIDs, q.ID)
			}
		}
		log.Printf("seeded [%s] %s (%s)", it.Type, it.Title, it.LocationLabel)
	}

	if walletItemID != "" {
		if err := ensureDemoPendingClaim(ctx, pool, claimRepo, walletItemID, userIDs["siti"], walletQIDs); err != nil {
			log.Fatalf("seed demo pending claim failed: %v", err)
		}
	}

	log.Printf("demo seed complete: users=%d items_created=%d items_skipped=%d", len(demoUsers), createdCount, skippedCount)
}

func ensureUser(ctx context.Context, pool *pgxpool.Pool, u demoUser) (string, error) {
	var existingID string
	err := pool.QueryRow(ctx, `SELECT id FROM users WHERE email = $1`, u.Email).Scan(&existingID)
	if err == nil && existingID != "" {
		return existingID, nil
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(u.Password), 10)
	if err != nil {
		return "", err
	}

	var id string
	const q = `
		INSERT INTO users (name, email, phone, password_hash, avatar_mood, role)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
		RETURNING id
	`
	if err := pool.QueryRow(ctx, q, u.Name, u.Email, u.Phone, string(hash), u.AvatarMood, u.Role).Scan(&id); err != nil {
		return "", err
	}
	return id, nil
}

func findItemByOwnerAndTitle(ctx context.Context, pool *pgxpool.Pool, ownerID, title string) (string, error) {
	var id string
	err := pool.QueryRow(ctx, `SELECT id FROM items WHERE reporter_id = $1 AND title = $2 LIMIT 1`, ownerID, title).Scan(&id)
	if err != nil {
		if strings.Contains(err.Error(), "no rows") {
			return "", nil
		}
		return "", err
	}
	return id, nil
}

func ensureDemoPendingClaim(
	ctx context.Context,
	pool *pgxpool.Pool,
	claimRepo *repository.ClaimRepository,
	itemID, claimantID string,
	knownQIDs []string,
) error {
	var count int
	if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM claims WHERE item_id = $1`, itemID).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	qIDs := knownQIDs
	if len(qIDs) == 0 {
		rows, err := pool.Query(ctx, `SELECT id FROM item_questions WHERE item_id = $1 ORDER BY sort_order ASC`, itemID)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var qid string
			if err := rows.Scan(&qid); err != nil {
				return err
			}
			qIDs = append(qIDs, qid)
		}
	}
	if len(qIDs) < 2 {
		return nil
	}

	_, err := claimRepo.CreateClaimTx(ctx, repository.CreateClaimParams{
		ItemID:     itemID,
		ClaimantID: claimantID,
		Answers: []repository.CreateClaimAnswerParam{
			{QuestionID: qIDs[0], AnswerText: "Merek Eiger, di slot depan ada kartu MRT warna biru"},
			{QuestionID: qIDs[1], AnswerText: "Ada stiker kucing kecil ditempel di slot kiri"},
		},
		IPAddress: "127.0.0.1",
	})
	return err
}
