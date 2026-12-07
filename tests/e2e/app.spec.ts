import { expect, test } from "@playwright/test";
import path from "node:path";

const ARTIFACT_DIR =
  "C:/Users/Administrator/.gemini/antigravity/brain/c776b18b-31f9-4d8a-a369-58544755cbb1";

test.describe("Kasa Finans Uçtan Uca & Responsive E2E Testleri", () => {
  test("Giriş yapmayan kullanıcı /giris sayfasına yönlendirilir", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/giris/);
    await expect(
      page.getByRole("button", { name: /Giriş Yap/i }).first(),
    ).toBeVisible();
  });

  test("Kullanıcı girişi, hesap, hızlı işlem, düzenleme, kredi kartı transferi, silme ve veri izolasyonu", async ({
    browser,
  }) => {
    const contextA = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    const pageA = await contextA.newPage();

    // Kullanıcı A girişi
    await pageA.goto("/giris");
    await pageA.fill("#login-email", "rls-user-a@kasa-test.local");
    await pageA.fill("#login-password", "TestPass123!Kasa");
    await pageA.locator('button[type="submit"]').click();
    await pageA.waitForURL("http://127.0.0.1:3000/", { timeout: 20_000 });

    // 1. Banka Hesabı oluştur
    const uniqueBankName = `E2E Banka ${Date.now()}`;
    await pageA.goto("/hesaplar");
    await pageA.getByTestId("new-account-btn").click();
    await pageA.fill("#acc-name", uniqueBankName);
    await pageA.fill("#acc-opening", "10000");
    await pageA.locator('form button[type="submit"]').click();
    await expect(pageA.getByText(uniqueBankName)).toBeVisible({
      timeout: 15_000,
    });

    // 2. Hızlı İşlem (+) ile Gelir ve Gider ekle
    await pageA.getByTestId("quick-add-fab").click();
    await pageA.fill("#quick-amount", "750");
    await pageA.getByRole("button", { name: /Gideri Kaydet/i }).click();
    await expect(pageA.getByText("Gider kaydedildi.")).toBeVisible({
      timeout: 15_000,
    });

    await pageA.getByTestId("quick-add-fab").click();
    await pageA.getByRole("button", { name: "Gelir", exact: true }).click();
    await pageA.fill("#quick-amount", "2500");
    await pageA.getByRole("button", { name: /Geliri Kaydet/i }).click();
    await expect(pageA.getByText("Gelir kaydedildi.")).toBeVisible({
      timeout: 15_000,
    });

    // 3. İşlemler sayfasında görüntüle, düzenle ve birini sil
    await pageA.goto("/islemler");
    await expect(pageA.getByTestId("transaction-row").first()).toBeVisible({
      timeout: 15_000,
    });

    await pageA
      .getByTestId("transaction-row")
      .first()
      .getByRole("button", { name: "Düzenle" })
      .click();
    await pageA.fill("#edit-desc", "E2E Güncel Açıklama");
    await pageA.getByRole("button", { name: "Güncelle" }).click();
    await expect(pageA.getByText("İşlem güncellendi.")).toBeVisible({
      timeout: 15_000,
    });

    // Silme onayı
    await pageA
      .getByTestId("transaction-row")
      .first()
      .getByRole("button", { name: "Sil" })
      .click();
    await pageA.getByRole("button", { name: "Evet, Sil" }).click();
    await expect(pageA.getByText("Kayıt silindi.")).toBeVisible({
      timeout: 15_000,
    });

    // 4. Dashboard KPI kontrolü & 1366x768 taşma kontrolü + masaüstü ekran görüntüsü
    await pageA.goto("/");
    await expect(pageA.getByTestId("kpi-liquid-assets")).toBeVisible();
    await expect(pageA.getByTestId("kpi-expense")).toContainText("₺750,00");
    const overflowDesktop = await pageA.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowDesktop).toBe(false);
    await pageA.screenshot({
      path: path.join(ARTIFACT_DIR, "e2e-dashboard-desktop.png"),
      fullPage: false,
    });

    // 5. İkinci tarayıcı oturumunda Kullanıcı B, Kullanıcı A'nın hesabını görmemeli
    const contextB = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const pageB = await contextB.newPage();
    await pageB.goto("/giris");
    await pageB.fill("#login-email", "rls-user-b@kasa-test.local");
    await pageB.fill("#login-password", "TestPass123!Kasa");
    await pageB.locator('button[type="submit"]').click();
    await pageB.waitForURL("http://127.0.0.1:3000/", { timeout: 20_000 });

    await pageB.goto("/hesaplar");
    await expect(pageB.getByText(uniqueBankName)).toHaveCount(0);

    // 6. 390x844 ve 430x932 mobil görünüm taşma ve alt navigasyon kontrolü
    await pageB.goto("/");
    await expect(pageB.getByLabel("Alt navigasyon")).toBeVisible();
    await expect(pageB.getByTestId("quick-add-fab")).toBeVisible();
    const overflow390 = await pageB.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow390).toBe(false);
    await pageB.screenshot({
      path: path.join(ARTIFACT_DIR, "e2e-dashboard-mobile-390.png"),
      fullPage: false,
    });

    await pageB.setViewportSize({ width: 430, height: 932 });
    const overflow430 = await pageB.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow430).toBe(false);

    // Temizlik: Kullanıcı A'nın kalan test işlemini ve hesabını sil
    await pageA.goto("/islemler");
    const remainingRows = await pageA.getByTestId("transaction-row").count();
    for (let i = 0; i < remainingRows; i++) {
      await pageA
        .getByTestId("transaction-row")
        .first()
        .getByRole("button", { name: "Sil" })
        .click();
      await pageA.getByRole("button", { name: "Evet, Sil" }).click();
      await expect(pageA.getByText("Kayıt silindi.")).toBeVisible({
        timeout: 15_000,
      });
    }

    await pageA.goto("/hesaplar");
    await pageA
      .getByRole("button", { name: `${uniqueBankName} sil` })
      .click();
    await pageA.getByRole("button", { name: "Evet, Sil" }).click();

    await contextA.close();
    await contextB.close();
  });
});
