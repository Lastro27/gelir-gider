# Sistem Mimarisi — Kasa Finans

## 1. Genel Mimari Yaklaşım

Kasa Finans, **Next.js 16 App Router** üzerinde **Server Components öncelikli** olarak çalışan, veritabanı katmanında **Supabase PostgreSQL + Auth + Storage + Row Level Security (RLS)** kullanan katmanlı bir web ve PWA uygulamasıdır.

```
İstemci (Browser / PWA / IndexedDB Taslaklar)
   │
   ├──► src/proxy.ts (Next.js 16 Oturum Yenileme & Rota Koruma)
   │
   ├──► App Router Server Components (Doğrudan RLS'li Supabase Server Client)
   ├──► Server Actions (Zod Doğrulama + Mutasyonlar + Revalidation)
   ├──► Route Handlers (/api/exports, /api/cron/recurring, /api/push/subscribe)
   │
   ▼
Merkezi Finans Servis Katmanı (src/lib/financial/* + src/services/*)
   │   • BigInt kuruş aritmetiği (sıfır floating-point hatası)
   │   • Mali dönem sınırları (month_start_day + Europe/Istanbul)
   │   • Tek kaynaklı bakiye, tasarruf ve projeksiyon hesapları
   ▼
Supabase PostgreSQL + Auth + Private Storage (RLS Zorunlu)
```

## 2. Katman Sorumlulukları

| Klasör | Sorumluluk |
|---|---|
| `src/app/(auth)` | Giriş, kayıt, şifre sıfırlama ve OAuth geri dönüş (`/auth/callback`) |
| `src/app/(dashboard)` | Korumalı uygulama sayfaları (Ana Sayfa, İşlemler, Hesaplar, Bütçeler, Tekrarlayan, Raporlar, Ayarlar) |
| `src/app/api/*` | Dışa aktarma (`csv`/`xlsx`/`json`), `CRON_SECRET` korumalı tekrarlayan iş tetikleyici, Web Push aboneliği |
| `src/proxy.ts` | Next.js 16 HTTP ara katmanı; `@supabase/ssr` çerez ve önbellek başlıklarını senkronize eder |
| `src/lib/supabase/` | `client.ts` (browser), `server.ts` (cookies destekli SSR), `admin.ts` (`server-only` korumalı servis istemcisi) |
| `src/lib/financial/` | `money.ts` (`BigInt` kuruş motoru), `periods.ts` (mali dönemler), `calculations.ts` (KPI, bütçe, tahmin), `recurring.ts` |
| `src/lib/validations/` | Türkçe hata mesajlı Zod v4 şemaları (client ve server ortak doğrulama) |
| `src/lib/pwa/` | IndexedDB çevrimdışı işlem taslak kuyruğu ve oturum çıkışında temizleme mekanizması |
| `src/services/` | Veritabanı okuma/yazma ve RPC orkestrasyonu |
| `src/features/*` | Alan bazlı Server Actions ve iş kuralları |
| `src/components/*` | `ui/` (shadcn/ui), `layout/` (kabuk, alt navigasyon, FAB), özellik bileşenleri |

## 3. Oturum Yönetimi ve Next.js 16 Proxy

Next.js 16'da `middleware.ts` yerine `src/proxy.ts` kullanılır. Her korumalı istekte `supabase.auth.getUser()` çağrısı yapılarak JWT imzası doğrulanır, yenilenen çerezler ve `cache-control`/`expires`/`pragma` başlıkları yanıta kopyalanır.

## 4. Çevrimdışı PWA ve Senkronizasyon Stratejisi

- `public/sw.js` **yalnızca** statik kabuk dosyalarını ve `/offline` sayfasını önbelleğe alır; `/api/*`, Supabase uç noktaları ve kişisel finansal veriler Cache Storage'a **asla** yazılmaz.
- Çevrimdışı iken girilen hızlı işlemler tarayıcı içi IndexedDB veritabanında (`kasa-offline-drafts`) `user_id` ve `idempotency_key` ile saklanır; ağ geri geldiğinde tekil anahtar üzerinden sunucuya aktarılır.
- Kullanıcı çıkış yaptığında (`signOut`) tarayıcıdaki tüm bekleyen çevrimdışı taslaklar temizlenir.
