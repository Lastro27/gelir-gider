# Ürün Gereksinimleri Dokümanı (PRD) — Kasa Finans

## 1. Vizyon ve Amaç

**Kasa Finans**, kişisel gelir-gider, hesap, kredi kartı borcu, bütçe ve nakit akışı hareketlerinin tek bir merkezden takip edilebildiği; mobil öncelikli, çok kullanıcılı izolasyona sahip modern bir kişisel finans yönetim platformudur.

Sistem öncelikli olarak bireysel günlük kullanım için tasarlanmış olup veritabanı ve kimlik doğrulama katmanından itibaren çok kullanıcılı (`multi-tenant`) mimariyle inşa edilmiştir. Her kullanıcı yalnızca kendi verilerine erişebilir.

## 2. Yanıtlanan 9 Temel Finansal Soru

Uygulama arayüzü ve merkezi finansal motoru şu 9 soruya her an tutarlı ve kuruş hassasiyetinde yanıt verir:

1. **Hangi hesabımda ne kadar param var?** → Hesaplar ve Dashboard varlık kartları (açılış bakiyesi + hareketler).
2. **Hangi tarihte, kime veya nereye ödeme yaptım?** → Tarih gruplu İşlemler defteri ve Raporlar → Alıcı analizi.
3. **Kimden ve ne kadar gelir elde ettim?** → Gelir filtreli İşlemler ve Raporlar → Gelir/Kaynak analizi.
4. **Bu ay toplam ne kadar harcadım?** → Profilin `month_start_day` ayarına göre hesaplanan dönem gider KPI'ı (transferler hariç).
5. **En çok hangi kategoride harcama yaptım?** → Kategori Donut grafiği ve Raporlar → Kategori sıralaması.
6. **Kredi kartı borcum ne kadar?** → Kredi kartı hesaplarının negatif bakiye toplamından türetilen borç kartı.
7. **Önümüzdeki günlerde hangi ödemelerim var?** → Aktif tekrarlayan kurallar (`recurring_rules`) ve ileri tarihli (`scheduled_for`) işlemler listesi.
8. **Geçen aya kıyasla ne kadar tasarruf ettim?** → Önceki mali dönem ile mevcut mali dönem net tasarruf oranı ve fark karşılaştırması.
9. **Ay sonunda elimde ne kadar para kalacak?** → Güncel likit bakiye + dönem sonuna kadar beklenen tekrarlayan gelirler − beklenen tekrarlayan giderler tahmini.

## 3. Kullanıcı Akışları ve Mobil Hızlı İşlem UX

### 3-4 Dokunuşlu Hızlı İşlem Girişi
1. Sağ alttaki sabit **`+`** butonuna dokunulur (Mobil Bottom Sheet / Masaüstü Modal açılır).
2. **Gider | Gelir | Transfer** modu seçilir (varsayılan: Gider).
3. Sayısal klavye (`inputMode="decimal"`) ile tutar girilir.
4. Son kullanılan hesap, kategori ve ödeme yöntemi otomatik seçili gelir; **Kaydet** ile işlem tamamlanır.
5. İsteğe bağlı genişletilebilir *"Detaylar"* bölümünden alıcı/kaynak, açıklama, etiket, tarih/saat ve fiş/fatura görseli eklenebilir.

## 4. Temel Finansal Doğruluk İlkeleri

1. Gelir, gider ve transfer kavramları kesin olarak ayrılır.
2. Hesaplar arası transferler aylık gelir ve gider toplamlarına dahil edilmez.
3. Açılış bakiyesi geçmiş gelir olarak raporlanmaz.
4. Kredi kartı harcaması ile kredi kartı borç ödemesi iki kez gider sayılmaz (harcama giderdir, borç ödemesi transferdir).
5. Silinen (`deleted_at IS NOT NULL`) kayıtlar hiçbir hesaplamaya dahil edilmez.
6. Tarihler `Europe/Istanbul` (veya profildeki saat dilimi) esas alınarak değerlendirilir.
7. Ay başlangıç günü (`1..31`) kullanıcı profilinden okunur.
8. Dashboard, Hesaplar, Bütçeler ve Raporlar aynı merkezi finans servisini kullanır.
9. Farklı para birimleri (`TRY`, `USD`, `EUR`, `GBP`) otomatik olarak birbirine toplanmaz.
10. Tüm tutarlar veritabanında `NUMERIC(14,2)`, JavaScript/TypeScript katmanında `BigInt` kuruş motoru ile işlenir.

## 5. Sonraki Sürüm Yol Haritası (v2+)

Altyapı aşağıdaki özelliklerin eklentisiz entegre edilebileceği şekilde tasarlanmıştır:
- Yapay zekâ finans asistanı ve harcama içgörüleri
- Fiş/fatura fotoğrafından OCR ile otomatik tutar ve tarih okuma
- Banka ekstresi (CSV/OFX/MT940) içe aktarma ve eşleştirme
- Alıcı adına göre akıllı kategori önerisi
- Tasarruf hedefleri ve birikim kumbaraları
- Kişiler arası borç ve alacak takibi
- Kredi kartı hesap kesim tarihi ve son ödeme günü takibi
- Taksitli alışveriş planı ve dönemlere yayılım
- Uzun vadeli net varlık analizi ve nakit akışı simülasyonları
- Otomatik kur beslemeli çoklu para birimi konsolidasyonu
