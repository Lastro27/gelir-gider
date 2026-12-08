import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database.types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const CRON_SECRET = process.env.CRON_SECRET!;

function createTestClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe("Canlı Supabase RLS, Storage ve Atomik RPC İzolasyon Testleri", () => {
  const clientA = createTestClient();
  const clientB = createTestClient();

  let userAId = "";
  let userBId = "";
  let bankAId = "";
  let ccAId = "";
  let usdAId = "";
  let expenseCatId = "";
  let incomeCatId = "";
  let customCatAId = "";
  let tagAId = "";
  let txAId = "";
  let receiptPathA = "";

  beforeAll(async () => {
    const { data: authA, error: errA } = await clientA.auth.signInWithPassword({
      email: "rls-user-a@kasa-test.local",
      password: "TestPass123!Kasa",
    });
    expect(errA).toBeNull();
    userAId = authA.user!.id;

    const { data: authB, error: errB } = await clientB.auth.signInWithPassword({
      email: "rls-user-b@kasa-test.local",
      password: "TestPass123!Kasa",
    });
    expect(errB).toBeNull();
    userBId = authB.user!.id;

    const { data: sysCats } = await clientA
      .from("categories")
      .select("id, type, is_system")
      .eq("is_system", true);

    expenseCatId = sysCats!.find((c) => c.type === "expense")!.id;
    incomeCatId = sysCats!.find((c) => c.type === "income")!.id;
  });

  afterAll(async () => {
    if (receiptPathA) {
      await clientA.storage.from("receipts").remove([receiptPathA]);
    }
    if (txAId) {
      await clientA.from("transactions").delete().eq("id", txAId);
    }
    await clientA.from("transfers").delete().eq("user_id", userAId);
    await clientA.from("budgets").delete().eq("user_id", userAId);
    await clientA.from("recurring_rules").delete().eq("user_id", userAId);
    await clientA.from("tags").delete().eq("user_id", userAId);
    await clientA.from("notifications").delete().eq("user_id", userAId);
    await clientA.from("accounts").delete().eq("user_id", userAId);
    await clientA.from("household_members").delete().eq("owner_id", userAId);
    await clientA.from("household_invites").delete().eq("owner_id", userAId);
    await clientB.from("profiles").update({ active_vault_owner_id: null }).eq("id", userBId);
    if (customCatAId) {
      await clientA.from("categories").delete().eq("id", customCatAId);
    }
  });

  it("Kullanıcı A hesap, kategori, etiket, işlem, transfer ve fiş oluşturabilir", async () => {
    const { data: bank, error: bErr } = await clientA
      .from("accounts")
      .insert({
        user_id: userAId,
        name: "RLS Test Banka",
        account_type: "bank_account",
        currency: "TRY",
        opening_balance: 5000,
      })
      .select("id")
      .single();
    expect(bErr).toBeNull();
    bankAId = bank!.id;

    const { data: cc } = await clientA
      .from("accounts")
      .insert({
        user_id: userAId,
        name: "RLS Test Kart",
        account_type: "credit_card",
        currency: "TRY",
        opening_balance: 0,
      })
      .select("id")
      .single();
    ccAId = cc!.id;

    const { data: usd } = await clientA
      .from("accounts")
      .insert({
        user_id: userAId,
        name: "RLS Test USD",
        account_type: "bank_account",
        currency: "USD",
        opening_balance: 200,
      })
      .select("id")
      .single();
    usdAId = usd!.id;

    const { data: cat } = await clientA
      .from("categories")
      .insert({
        user_id: userAId,
        name: "Özel Test Kategori",
        type: "expense",
        is_system: false,
      })
      .select("id")
      .single();
    customCatAId = cat!.id;

    const { data: tag } = await clientA
      .from("tags")
      .insert({
        user_id: userAId,
        name: "rls-etiket",
      })
      .select("id")
      .single();
    tagAId = tag!.id;

    const { data: tx, error: txErr } = await clientA
      .from("transactions")
      .insert({
        user_id: userAId,
        account_id: ccAId,
        category_id: expenseCatId,
        type: "expense",
        amount: 1200.5,
        description: "Gizli Test Harcaması",
      })
      .select("id")
      .single();
    expect(txErr).toBeNull();
    txAId = tx!.id;

    const { error: ttErr } = await clientA.from("transaction_tags").insert({
      user_id: userAId,
      transaction_id: txAId,
      tag_id: tagAId,
    });
    expect(ttErr).toBeNull();

    // Atomik transfer RPC + idempotency
    const idemKey = `idem-${Date.now()}`;
    const { data: tr1, error: trErr1 } = await clientA.rpc("execute_transfer", {
      p_from_account_id: bankAId,
      p_to_account_id: ccAId,
      p_amount: 500,
      p_idempotency_key: idemKey,
    });
    expect(trErr1).toBeNull();

    const { data: tr2 } = await clientA.rpc("execute_transfer", {
      p_from_account_id: bankAId,
      p_to_account_id: ccAId,
      p_amount: 500,
      p_idempotency_key: idemKey,
    });
    expect(tr2).toBe(tr1);

    // Farklı para birimi transferi reddedilmeli
    const { error: mismatchErr } = await clientA.rpc("execute_transfer", {
      p_from_account_id: bankAId,
      p_to_account_id: usdAId,
      p_amount: 100,
    });
    expect(mismatchErr).not.toBeNull();

    // Bakiye özet RPC doğrulaması
    const { data: summaries } = await clientA.rpc("get_account_summaries");
    const bankSum = summaries!.find((s) => s.id === bankAId)!;
    const ccSum = summaries!.find((s) => s.id === ccAId)!;
    expect(Number(bankSum.current_balance)).toBe(4500);
    expect(Number(ccSum.credit_card_debt)).toBe(700.5);

    // Private Storage yükleme
    receiptPathA = `${userAId}/rls-proof.png`;
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const { error: upErr } = await clientA.storage
      .from("receipts")
      .upload(receiptPathA, pngBytes, { contentType: "image/png", upsert: true });
    expect(upErr).toBeNull();
  });

  it("Kullanıcı B, Kullanıcı A'nın hiçbir finansal kaydını okuyamaz, güncelleyemez ve silemez", async () => {
    const { data: accB } = await clientB
      .from("accounts")
      .select("id")
      .eq("id", bankAId);
    expect(accB).toEqual([]);

    const { data: txB } = await clientB
      .from("transactions")
      .select("id")
      .eq("id", txAId);
    expect(txB).toEqual([]);

    const { data: ttB } = await clientB
      .from("transaction_tags")
      .select("id")
      .eq("transaction_id", txAId);
    expect(ttB).toEqual([]);

    const { data: logsB } = await clientB
      .from("activity_logs")
      .select("id")
      .eq("user_id", userAId);
    expect(logsB).toEqual([]);

    // Kullanıcı B, Kullanıcı A'nın işlemini güncellemeye veya silmeye çalışırsa 0 satır etkilenir
    const { data: updRes } = await clientB
      .from("transactions")
      .update({ description: "Hack" })
      .eq("id", txAId)
      .select("id");
    expect(updRes).toEqual([]);

    const { data: delRes } = await clientB
      .from("transactions")
      .delete()
      .eq("id", txAId)
      .select("id");
    expect(delRes).toEqual([]);

    // Kullanıcı B, Kullanıcı A'nın hesabına işlem eklemeye çalışırsa reddedilir
    const { error: crossInsertErr } = await clientB.from("transactions").insert({
      user_id: userBId,
      account_id: bankAId,
      category_id: incomeCatId,
      type: "income",
      amount: 100,
    });
    expect(crossInsertErr).not.toBeNull();

    // Kullanıcı B, Kullanıcı A'nın fiş dosyasına Storage üzerinden erişemez
    const { error: dlErr } = await clientB.storage
      .from("receipts")
      .download(receiptPathA);
    expect(dlErr).not.toBeNull();

    const { error: signErr } = await clientB.storage
      .from("receipts")
      .createSignedUrl(receiptPathA, 60);
    expect(signErr).not.toBeNull();
  });

  it("Sistem kategorileri silinemez ve activity_logs kayıtları değiştirilemez", async () => {
    const { data: delCat } = await clientA
      .from("categories")
      .delete()
      .eq("id", expenseCatId)
      .select("id");
    expect(delCat).toEqual([]);

    const { data: ownLogs } = await clientA
      .from("activity_logs")
      .select("id")
      .eq("user_id", userAId)
      .limit(1);
    expect(ownLogs!.length).toBeGreaterThan(0);

    const logId = ownLogs![0]!.id;
    const { data: mutData } = await clientA
      .from("activity_logs")
      .update({ action: "tampered" })
      .eq("id", logId)
      .select("id");
    expect(mutData).toEqual([]);

    const { data: verifyLog } = await clientA
      .from("activity_logs")
      .select("action")
      .eq("id", logId)
      .single();
    expect(verifyLog?.action).not.toBe("tampered");
  });

  it("Cron RPC yanlış gizli anahtarı reddeder, doğru anahtarla çalışır", async () => {
    const { error: badErr } = await clientA.rpc("run_recurring_cron", {
      p_cron_secret: "wrong-secret",
    });
    expect(badErr?.message).toContain("UNAUTHORIZED_CRON");

    const { error: goodErr } = await clientA.rpc("run_recurring_cron", {
      p_cron_secret: CRON_SECRET,
    });
    expect(goodErr).toBeNull();
  });

  it("Ortak Aile Kasası yaşam döngüsü: davet kabulü, eş zamanlı erişim/yazma, fiş paylaşımı ve erişim kaldırma", async () => {
    const inviteCode = `KASA-T${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const sharedReceiptPath = `${userAId}/rls-shared-b.png`;
    let sharedTxId = "";
    let inviteId = "";

    try {
      const { data: invite, error: invErr } = await clientA
        .from("household_invites")
        .insert({
          owner_id: userAId,
          invite_code: inviteCode,
        })
        .select("id")
        .single();
      expect(invErr).toBeNull();
      inviteId = invite!.id;

      const { data: acceptedOwnerId, error: accErr } = await clientB.rpc(
        "accept_household_invite",
        { p_code: inviteCode },
      );
      expect(accErr).toBeNull();
      expect(acceptedOwnerId).toBe(userAId);

      const { data: activeVault } = await clientB.rpc(
        "get_active_vault_owner_id",
      );
      expect(activeVault).toBe(userAId);

      const { data: vaultSummaries } = await clientB.rpc(
        "get_account_summaries",
      );
      expect(vaultSummaries?.some((a) => a.id === bankAId)).toBe(true);

      const { data: signedData, error: signedErr } = await clientB.storage
        .from("receipts")
        .createSignedUrl(receiptPathA, 60);
      expect(signedErr).toBeNull();
      expect(signedData?.signedUrl).toBeTruthy();

      const { data: txByB, error: txByBErr } = await clientB
        .from("transactions")
        .insert({
          user_id: userAId,
          created_by_user_id: userBId,
          created_by_name: "Eş B",
          account_id: bankAId,
          category_id: expenseCatId,
          type: "expense",
          amount: 55.25,
          description: "Ortak Market",
        })
        .select("id")
        .single();
      expect(txByBErr).toBeNull();
      sharedTxId = txByB!.id;

      const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
      const { error: sharedUpErr } = await clientB.storage
        .from("receipts")
        .upload(sharedReceiptPath, pngBytes, {
          contentType: "image/png",
          upsert: true,
        });
      expect(sharedUpErr).toBeNull();

      const { data: seenByA } = await clientA
        .from("transactions")
        .select("id, created_by_name")
        .eq("id", sharedTxId)
        .single();
      expect(seenByA?.created_by_name).toBe("Eş B");

      // Erişim kaldırılınca B tekrar izole edilmeli
      const { error: remErr } = await clientA
        .from("household_members")
        .delete()
        .eq("owner_id", userAId)
        .eq("member_id", userBId);
      expect(remErr).toBeNull();

      const { data: resetVault } = await clientB.rpc(
        "get_active_vault_owner_id",
      );
      expect(resetVault).toBe(userBId);

      const { data: blockedAgain } = await clientB
        .from("transactions")
        .select("id")
        .eq("id", txAId);
      expect(blockedAgain).toEqual([]);
    } finally {
      await clientA.storage.from("receipts").remove([sharedReceiptPath]);
      if (sharedTxId) {
        await clientA.from("transactions").delete().eq("id", sharedTxId);
      }
      await clientA
        .from("household_members")
        .delete()
        .eq("owner_id", userAId)
        .eq("member_id", userBId);
      if (inviteId) {
        await clientA.from("household_invites").delete().eq("id", inviteId);
      }
      await clientB
        .from("profiles")
        .update({ active_vault_owner_id: null })
        .eq("id", userBId);
    }
  });
});
