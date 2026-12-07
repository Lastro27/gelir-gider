# Kasa Finans — Kişisel Gelir-Gider ve Finans Yönetim Platformu

Modern, mobil öncelikli (PWA destekli), çok kullanıcılı veri izolasyonuna (`Row Level Security`) sahip, kuruş hassasiyetinde kişisel finans, hesap, kredi kartı borcu, bütçe ve nakit akışı yönetim platformu.

---

## 1. Projenin Genel Mimarisi

- **Frontend & SSR Çatısı:** Next.js 16 (App Router, Server Components öncelikli, `src/proxy.ts`), React 19, TypeScript (`strict: true`), Tailwind CSS v4, shadcn/ui, Lucide Icons, Recharts, React Hook Form + Zod v4, Sonner.
- **Backend & Veritabanı:** Next.js Server Actions + Route Handlers, Supabase PostgreSQL (`NUMERIC(14,2)`), Supabase Auth (`@supabase/ssr`), Supabase Private Storage (`receipts` bucket), Supabase Row Level Security (`FORCE ROW LEVEL SECURITY`).
- **Finansal Doğruluk Motoru (`src/lib/financial/`):**
  - TypeScript katmanında `BigInt` tabanlı kuruş aritmetiği (`money.ts`) ile sıfır floating-point hatası.
  - Gelir, gider ve hesaplar arası transferlerin kesin ayrımı (`execute_transfer` atomik RPC).
  - Kredi kartı harcamaları ile kart borcu ödemelerinin çift gider sayılmasını engelleyen muhasebe modeli.
  - Profil bazlı mali ay başlangıç günü (`month_start_day` 1..31) ve `Europe/Istanbul` saat dilimi desteği.
- **PWA ve Çevrimdışı Taslaklar:** Statik kabuk Service Worker (`public/sw.js`), Web Push bildirimleri, IndexedDB çevrimdışı taslak kuyruğu (oturum kapatıldığında kullanıcı taslakları otomatik temizlenir).

---

## 2. Gereksinimler

- **Node.js:** v20.x veya üzeri (projede `v26.5.0` ile doğrulanmıştır)
- **npm:** v10.x veya üzeri
- **Supabase Hesabı:** Ücretsiz veya Pro Supabase Cloud projesi (veya lokal geliştirme için Docker Desktop + Supabase CLI)
- **Modern Tarayıcı:** Chrome, Edge, Safari (iOS/macOS) veya Firefox

---

## 3. Node.js ve npm Kurulumu

1. [https://nodejs.org](https://nodejs.org) adresinden güncel LTS sürümünü indirip kurun.
2. Kurulumu doğrulayın:
   ```bash
   node -v
   npm -v
   ```

---

## 4. Paketlerin Yüklenmesi

Proje klasöründe bağımlılıkları yükleyin:

```bash
npm install
```

Playwright tarayıcı testlerini çalıştırmak için Chromium ikilisini kurun:

```bash
npx playwright install chromium
```

---

## 5. Supabase Projesi Oluşturma

1. [Supabase Dashboard](https://supabase.com/dashboard) üzerinden yeni bir proje oluşturun (ör. `personal-finance`, bölge: `eu-central-1` Frankfurt).
2. Proje **Active / Healthy** durumuna geçtikten sonra **Project Settings → API** bölümünden:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **Publishable / Anon Key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   değerlerini kopyalayın.

---

## 6. SQL Migration Çalıştırma

Tüm veritabanı tabloları, indeksler, sahiplik/denetim trigger'ları, atomik RPC fonksiyonları, RLS politikaları, private Storage bucket kuralları ve varsayılan sistem kategorileri `supabase/migrations/` dizininde yer almaktadır:

1. `20261204000001_extensions_and_enums.sql`
2. `20261204000002_core_tables.sql`
3. `20261204000003_indexes_triggers_and_rpcs.sql`
4. `20261204000004_rls_and_storage.sql`
5. `20261204000005_seed_system_categories.sql`

### Yöntem A: Supabase CLI ile
```bash
npx supabase link --project-ref <proje-ref>
npx supabase db push
```

### Yöntem B: Supabase SQL Editor ile
Yukarıdaki 5 dosyayı sırasıyla **SQL Editor** içerisinden çalıştırın.

### Cron Gizli Anahtarını Veritabanına Tanımlama
`run_recurring_cron` fonksiyonunun `CRON_SECRET` değerini doğrulayabilmesi için SQL Editor üzerinde yalnızca bir kez aşağıdaki komutu çalıştırın (`<CRON_SECRET>` yerine `.env.local` içindeki değeri yazın):

```sql
INSERT INTO private.app_secrets (key, secret_sha256)
VALUES ('cron_secret', encode(extensions.digest('<CRON_SECRET>'::text, 'sha256'), 'hex'))
ON CONFLICT (key) DO UPDATE SET secret_sha256 = EXCLUDED.secret_sha256, updated_at = now();
```

---

## 7. Auth Yapılandırma

1. **Authentication → Providers → Email** bölümünde E-posta/Şifre girişinin aktif olduğundan emin olun.
2. **Authentication → URL Configuration** bölümünde:
   - **Site URL:** Lokal geliştirme için `http://localhost:3000`, prodüksiyon için `https://alanadiniz.com`
   - **Redirect URLs:**
     - `http://localhost:3000/auth/callback`
     - `https://alanadiniz.com/auth/callback`
     - `https://*.vercel.app/auth/callback` (önizleme ortamları için isteğe bağlı)

---

## 8. Google OAuth Yapılandırma

1. [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials → Create OAuth Client ID (Web Application)** yolunu izleyin.
2. **Authorized JavaScript origins** alanına:
   - `http://localhost:3000`
   - `https://alanadiniz.com`
3. **Authorized redirect URIs** alanına Supabase callback adresini ekleyin:
   - `https://<proje-ref>.supabase.co/auth/v1/callback`
4. Oluşan **Client ID** ve **Client Secret** bilgilerini **Supabase Dashboard → Authentication → Providers → Google** ekranına yapıştırıp kaydedin.
5. Uygulama yönlendirme adresleri (`/giris` → Google → `/auth/callback`) **Authentication → URL Configuration** altında tanımlı olmalıdır:
   - `http://localhost:3000/auth/callback`
   - `https://alanadiniz.com/auth/callback`

---

## 9. Storage Bucket Oluşturma

`20261204000004_rls_and_storage.sql` migration'ı `receipts` adlı bucket'ı otomatik olarak **private (`public = false`)**, **5 MB** dosya boyutu limitli ve yalnızca `image/jpeg`, `image/png`, `image/webp`, `application/pdf` MIME türlerine izin verecek şekilde oluşturur.

Her fiş dosyası `{user_id}/{uuid}.{ext}` klasöründe saklanır ve yalnızca oturum sahibi kullanıcı tarafından kısa süreli **Signed URL** ile görüntülenebilir.

---

## 10. Environment Değişkenleri

`.env.example` dosyasını `.env.local` olarak kopyalayıp doldurun:

```env
NEXT_PUBLIC_SUPABASE_URL=https://proje-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=supabase-anon-veya-publishable-key
CRON_SECRET=rastgele-64-karakter-hex
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:destek@alanadiniz.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Güvenlik Notu:** `SUPABASE_SERVICE_ROLE_KEY` ve `CRON_SECRET` kesinlikle `NEXT_PUBLIC_` önekiyle tanımlanmamalı ve istemci koduna gönderilmemelidir.

---

## 11. Lokal Çalıştırma

```bash
npm run dev
```

Uygulama varsayılan olarak [http://localhost:3000](http://localhost:3000) adresinde çalışır.

---

## 12. Testleri Çalıştırma

```bash
# TypeScript strict tip kontrolü
npm run typecheck

# ESLint kontrolü
npm run lint

# Unit testler (Finans motoru, dönem sınırları, tekrarlayan kurallar, CSV güvenliği)
npm run test

# Canlı Supabase 2-kullanıcılı RLS, Storage ve Transfer RPC entegrasyon testleri
npm run test:integration

# Tüm Vitest testleri
npm run test:all

# Playwright E2E ve mobil/masaüstü responsive testleri (390x844, 430x932, 1366x768)
npm run test:e2e
```

---

## 13. Production Build

```bash
npm run build
npm run start
```

---

## 14. Vercel Deploy

1. Projenizi GitHub / GitLab / Bitbucket reposuna gönderin veya Vercel CLI ile yükleyin.
2. [Vercel Dashboard](https://vercel.com) üzerinden **Add New Project** ile projeyi içe aktarın.
3. **Environment Variables** sekmesinde `.env.local` içindeki tüm değişkenleri (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_APP_URL`) tanımlayın.
4. `vercel.json` içindeki `/api/cron/recurring` görevi Vercel Cron tarafından her gün `05:00 UTC` saatinde `Authorization: Bearer <CRON_SECRET>` başlığı ile otomatik tetiklenir.
5. Deploy tamamlandığında Supabase **Authentication → URL Configuration** bölümüne Vercel prodüksiyon URL'inizi ekleyin.

---

## 15. Özel Domain Bağlama

1. Vercel projenizde **Settings → Domains** sekmesinden özel alan adınızı (`finans.alanadiniz.com`) ekleyin.
2. DNS sağlayıcınızda Vercel'in verdiği `A` veya `CNAME` kayıtlarını tanımlayın.
3. SSL sertifikası otomatik oluştuktan sonra:
   - Vercel `NEXT_PUBLIC_APP_URL` değerini yeni alan adınızla güncelleyin.
   - Supabase **Site URL** ve **Redirect URLs** listesine `https://finans.alanadiniz.com/auth/callback` ekleyin.
   - Google Cloud Console OAuth **Authorized JavaScript origins** listesini güncelleyin.

---

## 16. Supabase Backup ve Veri Güvenliği

- **Otomatik Yedekleme:** Supabase Pro planında günlük otomatik yedeklemeler ve Point-in-Time Recovery (PITR) aktiftir. Ücretsiz planda periyodik yedekleme için Ayarlar → **Veri Dışa Aktarma (.xlsx / .json / .csv)** veya `pg_dump` kullanılabilir.
- **Row Level Security:** Tüm kullanıcı tablolarında `FORCE ROW LEVEL SECURITY` aktiftir.
- **Denetim Kaydı:** `activity_logs` tablosu append-only trigger ile korunur; finansal silmeler `deleted_at` (soft-delete) olarak izlenir.
- **Güvenli Hesap Silme:** Kullanıcı hesabını sildiğinde `delete_current_user_account()` RPC önce `receipts/{user_id}/*` dosyalarını Storage'dan siler, ardından tüm ilişkili verileri kalıcı olarak temizler.
