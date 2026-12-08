"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveVaultContext } from "@/services/finance-data";
import { transactionFormSchema } from "@/lib/validations/schemas";
import type { ActionResponse } from "@/features/accounts/actions";

function revalidateTransactionPaths() {
  revalidatePath("/");
  revalidatePath("/islemler");
  revalidatePath("/hesaplar");
  revalidatePath("/butceler");
  revalidatePath("/raporlar");
}

export async function createTransactionAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = transactionFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "İşlem bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId, actorName } = await resolveVaultContext(supabase, user);
  const values = parsed.data;

  // Idempotency kontrolü (çevrimdışı senkronizasyon ve çift tıklama koruması)
  if (values.idempotency_key) {
    const { data: existing } = await supabase
      .from("transactions")
      .select("id")
      .eq("user_id", vaultOwnerId)
      .eq("idempotency_key", values.idempotency_key)
      .is("deleted_at", null)
      .maybeSingle();

    if (existing) {
      return { ok: true, data: { id: existing.id } };
    }
  }

  // Güvenlik: receipt_path yalnızca aktif kasa sahibinin klasöründe olabilir
  if (
    values.receipt_path &&
    !values.receipt_path.startsWith(`${vaultOwnerId}/`)
  ) {
    return { ok: false, error: "Geçersiz fiş dosya yolu." };
  }

  const { data: tx, error } = await supabase
    .from("transactions")
    .insert({
      user_id: vaultOwnerId,
      created_by_user_id: user.id,
      created_by_name: actorName,
      account_id: values.account_id,
      category_id: values.category_id,
      type: values.type,
      amount: Number(values.amount),
      transaction_date: values.transaction_date,
      recipient_name: values.recipient_name || null,
      payment_method: values.payment_method || null,
      description: values.description || null,
      notes: values.notes || null,
      receipt_path: values.receipt_path || null,
      idempotency_key: values.idempotency_key || null,
    })
    .select("id")
    .single();

  if (error || !tx) {
    return { ok: false, error: "İşlem kaydedilemedi. Lütfen hesap ve kategoriyi kontrol edin." };
  }

  if (values.tag_ids.length > 0) {
    const tagRows = values.tag_ids.map((tagId) => ({
      user_id: vaultOwnerId,
      transaction_id: tx.id,
      tag_id: tagId,
    }));
    await supabase.from("transaction_tags").insert(tagRows);
  }

  revalidateTransactionPaths();
  return { ok: true, data: { id: tx.id } };
}

export async function updateTransactionAction(
  transactionId: string,
  input: unknown,
): Promise<ActionResponse> {
  const parsed = transactionFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "İşlem bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);
  const values = parsed.data;
  if (
    values.receipt_path &&
    !values.receipt_path.startsWith(`${vaultOwnerId}/`)
  ) {
    return { ok: false, error: "Geçersiz fiş dosya yolu." };
  }

  const { error } = await supabase
    .from("transactions")
    .update({
      account_id: values.account_id,
      category_id: values.category_id,
      type: values.type,
      amount: Number(values.amount),
      transaction_date: values.transaction_date,
      recipient_name: values.recipient_name || null,
      payment_method: values.payment_method || null,
      description: values.description || null,
      notes: values.notes || null,
      receipt_path: values.receipt_path || null,
    })
    .eq("id", transactionId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) {
    return { ok: false, error: "İşlem güncellenemedi." };
  }

  await supabase
    .from("transaction_tags")
    .delete()
    .eq("transaction_id", transactionId)
    .eq("user_id", vaultOwnerId);

  if (values.tag_ids.length > 0) {
    await supabase.from("transaction_tags").insert(
      values.tag_ids.map((tagId) => ({
        user_id: vaultOwnerId,
        transaction_id: transactionId,
        tag_id: tagId,
      })),
    );
  }

  revalidateTransactionPaths();
  return { ok: true };
}

export async function duplicateTransactionAction(
  transactionId: string,
): Promise<ActionResponse<{ id: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId, actorName } = await resolveVaultContext(supabase, user);

  const { data: orig } = await supabase
    .from("transactions")
    .select("*")
    .eq("id", transactionId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null)
    .single();

  if (!orig) return { ok: false, error: "Kopyalanacak işlem bulunamadı." };

  const { data: created, error } = await supabase
    .from("transactions")
    .insert({
      user_id: vaultOwnerId,
      created_by_user_id: user.id,
      created_by_name: actorName,
      account_id: orig.account_id,
      category_id: orig.category_id,
      type: orig.type,
      amount: orig.amount,
      transaction_date: new Date().toISOString(),
      recipient_name: orig.recipient_name,
      payment_method: orig.payment_method,
      description: orig.description ? `${orig.description} (Kopya)` : "Kopya işlem",
      notes: orig.notes,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, error: "İşlem kopyalanamadı." };
  }

  revalidateTransactionPaths();
  return { ok: true, data: { id: created.id } };
}

export async function softDeleteTransactionAction(
  transactionId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("transactions")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", transactionId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) {
    return { ok: false, error: "İşlem silinemedi." };
  }

  revalidateTransactionPaths();
  return { ok: true };
}

export async function getReceiptSignedUrlAction(
  receiptPath: string,
): Promise<ActionResponse<{ url: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  if (!receiptPath.startsWith(`${vaultOwnerId}/`)) {
    return { ok: false, error: "Bu dosyaya erişim yetkiniz yok." };
  }

  const { data, error } = await supabase.storage
    .from("receipts")
    .createSignedUrl(receiptPath, 300);

  if (error || !data?.signedUrl) {
    return { ok: false, error: "Fiş bağlantısı oluşturulamadı." };
  }

  return { ok: true, data: { url: data.signedUrl } };
}
