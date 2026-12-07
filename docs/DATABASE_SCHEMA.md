# Veritabanı Şeması — Kasa Finans

## 1. Varlık-İlişki (ER) Diyagramı

```mermaid
erDiagram
    PROFILES ||--o{ ACCOUNTS : "sahip olur"
    PROFILES ||--o{ CATEGORIES : "özel kategori ekler"
    PROFILES ||--o{ TRANSACTIONS : "kaydeder"
    PROFILES ||--o{ TRANSFERS : "aktarır"
    PROFILES ||--o{ TAGS : "tanımlar"
    PROFILES ||--o{ RECURRING_RULES : "planlar"
    PROFILES ||--o{ BUDGETS : "bütçeler"
    PROFILES ||--o{ ACTIVITY_LOGS : "denetlenir"
    PROFILES ||--o{ NOTIFICATIONS : "bildirim alır"
    PROFILES ||--o{ PUSH_SUBSCRIPTIONS : "cihaz kaydeder"

    ACCOUNTS ||--o{ TRANSACTIONS : "hesap hareketi"
    ACCOUNTS ||--o{ TRANSFERS : "kaynak / hedef"
    ACCOUNTS ||--o{ RECURRING_RULES : "varsayılan hesap"

    CATEGORIES ||--o{ TRANSACTIONS : "sınıflandırır"
    CATEGORIES ||--o{ RECURRING_RULES : "sınıflandırır"
    CATEGORIES ||--o{ BUDGETS : "limitlenir"

    RECURRING_RULES ||--o{ TRANSACTIONS : "otomatik üretir"
    TRANSACTIONS ||--o{ TRANSACTION_TAGS : "etiketlenir"
    TAGS ||--o{ TRANSACTION_TAGS : "bağlanır"

    PROFILES {
        uuid id PK "auth.users(id)"
        text full_name
        text email
        text avatar_url
        text currency "DEFAULT TRY"
        text timezone "DEFAULT Europe/Istanbul"
        int month_start_day "1..31"
        theme_preference theme "light|dark|system"
        jsonb notification_preferences
        timestamptz created_at
        timestamptz updated_at
    }

    ACCOUNTS {
        uuid id PK
        uuid user_id FK
        text name
        account_type account_type "cash|bank_account|debit_card|credit_card|other"
        text bank_name
        text currency "DEFAULT TRY"
        numeric_14_2 opening_balance
        date opening_balance_date
        text color
        text icon
        boolean is_active
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    CATEGORIES {
        uuid id PK
        uuid user_id FK "Sistem kategorilerinde NULL"
        text name
        transaction_type type "income|expense"
        text color
        text icon
        boolean is_system
        timestamptz created_at
    }

    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        uuid account_id FK
        uuid category_id FK
        transaction_type type "income|expense"
        numeric_14_2 amount "CHECK > 0"
        text currency
        timestamptz transaction_date
        text recipient_name
        text payment_method
        text description
        text notes
        text receipt_path
        uuid recurring_rule_id FK
        text occurrence_key
        date scheduled_for
        text idempotency_key
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    TRANSFERS {
        uuid id PK
        uuid user_id FK
        uuid from_account_id FK
        uuid to_account_id FK
        numeric_14_2 amount "CHECK > 0"
        text currency
        timestamptz transfer_date
        text description
        text notes
        text idempotency_key
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    RECURRING_RULES {
        uuid id PK
        uuid user_id FK
        uuid account_id FK
        uuid category_id FK
        transaction_type type
        numeric_14_2 amount "CHECK > 0"
        text currency
        recurring_frequency frequency "daily|weekly|monthly|yearly"
        date start_date
        date end_date
        date next_run_date
        text recipient_name
        text payment_method
        text description
        boolean is_active
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    BUDGETS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        text currency
        numeric_14_2 limit_amount "CHECK > 0"
        int alert_threshold_percent "DEFAULT 80"
        boolean is_active
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
    }

    TAGS {
        uuid id PK
        uuid user_id FK
        text name
        text color
        timestamptz created_at
    }

    TRANSACTION_TAGS {
        uuid id PK
        uuid user_id FK
        uuid transaction_id FK
        uuid tag_id FK
        timestamptz created_at
    }

    ACTIVITY_LOGS {
        uuid id PK
        uuid user_id FK
        text entity_type
        uuid entity_id
        text action
        jsonb before_data
        jsonb after_data
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        notification_type type
        text title
        text body
        jsonb metadata
        text dedupe_key
        boolean is_read
        timestamptz read_at
        timestamptz created_at
    }

    PUSH_SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        text endpoint
        text p256dh
        text auth_secret
        timestamptz created_at
    }
```

## 2. Kritik Tasarım Kuralları

- **Tek Kaynaklı Bakiye:** `accounts` tablosunda `current_balance` sütunu tutulmaz. Bakiyeler `public.get_account_summaries()` RPC fonksiyonu ve `src/lib/financial/calculations.ts` tarafından `opening_balance + gelirler - giderler + gelen_transferler - giden_transferler` (`deleted_at IS NULL`) formülüyle hesaplanır.
- **Kredi Kartı Borcu:** Kredi kartı hesabı açılırken girilen mevcut borç negatif işaretli `opening_balance` olarak saklanır; kart harcaması bakiyeyi daha negatife çeker (ve dönem gideri sayılır). Bankadan kredi kartına yapılan ödeme `transfers` kaydıdır; kart bakiyesini 0'a yaklaştırır ve **ikinci kez gider olarak sayılmaz**.
- **Soft-Delete ve Değiştirilemez Denetim İzi:** `accounts`, `transactions`, `transfers`, `budgets`, `recurring_rules` tablolarında silme işlemleri `deleted_at` alanı işaretlenerek yapılır; veritabanı trigger'ları her ekleme, güncelleme ve soft-delete işlemini `activity_logs` tablosuna kaydeder. `activity_logs` üzerinde `UPDATE` ve `DELETE` trigger ile engellenmiştir.
- **Tekrarlayan İşlem Mükerrerlik Koruması:** `transactions` tablosundaki `UNIQUE (recurring_rule_id, occurrence_key)` kısıtı aynı dönem için birden fazla otomatik kayıt oluşmasını veritabanı düzeyinde engeller.
