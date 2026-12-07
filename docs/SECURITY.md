# Güvenlik Mimarisi — Kasa Finans

## 1. Row Level Security (RLS) İlkeleri

Tüm `public` şema tablolarında hem `ENABLE ROW LEVEL SECURITY` hem de `FORCE ROW LEVEL SECURITY` aktiftir:

| Tablo | SELECT | INSERT | UPDATE | DELETE | Özel Kural |
|---|---|---|---|---|---|
| `profiles` | `auth.uid() = id` | `auth.uid() = id` | `auth.uid() = id` | Yok (auth silme ile cascade) | Yeni kullanıcı trigger ile otomatik oluşur |
| `accounts` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Uygulama soft-delete (`deleted_at`) kullanır |
| `categories` | `is_system = true OR auth.uid() = user_id` | `is_system = false AND auth.uid() = user_id` | `is_system = false AND auth.uid() = user_id` | `is_system = false AND auth.uid() = user_id` | Sistem kategorileri değiştirilemez/silinemez |
| `transactions` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Trigger ile hesap/kategori sahipliği doğrulanır |
| `transfers` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Atomik `execute_transfer` RPC ile yürütülür |
| `tags` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Kullanıcıya özel benzersiz isim |
| `transaction_tags` | `auth.uid() = user_id` | İlişkili tx + tag sahipliği | İlişkili tx + tag sahipliği | `auth.uid() = user_id` | Çapraz kullanıcı bağlama trigger ve RLS ile engelli |
| `recurring_rules` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Tekrar üretimi `occurrence_key` ile tekil |
| `budgets` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Yalnızca gider kategorileri bütçelenebilir |
| `activity_logs` | `auth.uid() = user_id` | `auth.uid() = user_id` | **YASAK** | **YASAK** | Append-only trigger ile değişmezlik korunur |
| `notifications` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `dedupe_key` ile mükerrer uyarı engellenir |
| `push_subscriptions` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | `auth.uid() = user_id` | Cihaz push anahtarları kullanıcıya özeldir |

## 2. Storage Güvenliği (`receipts` Private Bucket)

- `receipts` bucket'ı `public = false` olarak yapılandırılmıştır.
- Maksimum dosya boyutu **5 MB**, izin verilen MIME türleri `image/jpeg`, `image/png`, `image/webp` ve `application/pdf` ile sınırlandırılmıştır.
- Her dosya `{user_id}/{uuid}.{ext}` klasör yolunda saklanır.
- RLS politikaları `(storage.foldername(name))[1] = (select auth.uid())::text` kuralını zorunlu kılar; `INSERT`, `SELECT`, `UPDATE` ve `DELETE` ayrı ayrı korunur.
- Dosyalar yalnızca kısa süreli **Signed URL** ile görüntülenir.

## 3. Uygulama ve API Güvenlik Kontrolleri

- `SUPABASE_SERVICE_ROLE_KEY` hiçbir zaman `NEXT_PUBLIC_*` öneki almaz ve `import 'server-only'` modülü dışında kullanılmaz.
- `/api/cron/recurring`: `Authorization: Bearer <CRON_SECRET>` başlığını `crypto.timingSafeEqual` ile doğrular; veritabanındaki `run_recurring_cron` fonksiyonu ek olarak `private.app_secrets` tablosundaki SHA-256 özetini doğrular.
- **CSV Formül Enjeksiyon Koruması:** `=`, `+`, `-`, `@`, `\t`, `\r` ile başlayan tüm metin hücrelerinin önüne `'` eklenerek Excel/Sheets komut çalıştırması engellenir.
- **Hesap Silme Politikası:** Kullanıcı hesap silmeyi onayladığında `delete_current_user_account()` RPC önce `receipts/{user_id}/*` Storage nesnelerini temizler, ardından `auth.users` kaydını silerek tüm ilişkili verileri `ON DELETE CASCADE` ile kalıcı olarak kaldırır; istemci IndexedDB taslaklarını temizler.
