# Uygulama Planı ve Aşamalar — Kasa Finans

Bu belge, projenin Aşama 0'dan Aşama 7'ye kadar izlediği kontrollü geliştirme adımlarını ve kalite kapılarını özetler.

- **Aşama 0 — Planlama ve Mimari:** Supabase Cloud projesinin (`personal-finance`) oluşturulması, klasör mimarisi, `PRD`, `ARCHITECTURE`, `DATABASE_SCHEMA`, `SECURITY` belgelerinin hazırlanması.
- **Aşama 1 — Temel Proje, Veritabanı ve Auth:** Next.js 16 + TypeScript (strict) + Tailwind v4 + shadcn/ui kurulumu, 5 SQL migration dosyası + sistem kategorileri seed, `@supabase/ssr` + `src/proxy.ts`, e-posta/şifre + Google OAuth + şifre sıfırlama ekranları.
- **Aşama 2 — MVP (Hesap, İşlem, Transfer):** `BigInt` kuruş motoru, 5 hesap türü + açılış bakiyesi, atomik `execute_transfer` RPC, gelir/gider CRUD + kopyalama + soft-delete + fiş yükleme, mobil 3-4 dokunuşlu Hızlı İşlem Bottom Sheet formu.
- **Aşama 3 — Dashboard:** Dönem ve para birimi seçici, 6 KPI kartı + Ay Sonu Tahmini, Recharts Donut/Bar/Cashflow grafikleri, bütçe kullanım ve yaklaşan ödemeler.
- **Aşama 4 — Bütçeler ve Tekrarlayan İşlemler:** Kategori bütçeleri (%80 ve %100+ uyarıları), günlük/haftalık/aylık/yıllık tekrarlayan kurallar, `CRON_SECRET` korumalı `/api/cron/recurring` + `vercel.json`.
- **Aşama 5 — Raporlar ve Ayarlar:** Aylık/yıllık/kategori/alıcı/dönem karşılaştırma analizleri, formül enjeksiyonu korumalı CSV + ExcelJS `.xlsx` + JSON dışa aktarma, profil/tema/para birimi/ay başlangıç günü ve güvenli hesap silme.
- **Aşama 6 — PWA ve Bildirimler:** `manifest.ts`, 192x192 / 512x512 / maskable ikonlar, yalnızca statik kaynakları önbelleğe alan `sw.js`, Web Push bildirimleri, çıkışta temizlenen IndexedDB çevrimdışı taslak kuyruğu.
- **Aşama 7 — Doğrulama ve Yayına Hazırlık:** Unit testler (Vitest), canlı 2 kullanıcılı RLS + Storage + Transfer RPC entegrasyon testleri, Playwright E2E + mobil/masaüstü responsive testleri (`390x844`, `430x932`, `1366x768`), `.env.example` ve 16 bölümlü `README.md`.

## Her Aşama Sonunda Zorunlu Kalite Kapısı
1. `npm run lint`
2. `npm run typecheck`
3. `npm run test`
4. `npm run build`
