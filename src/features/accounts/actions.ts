"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveVaultContext } from "@/services/finance-data";
import {
  accountFormSchema,
  transferFormSchema,
} from "@/lib/validations/schemas";
import {
  formatMinorToDecimal,
  parseDecimalToMinor,
} from "@/lib/financial/money";

export interface ActionResponse<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function revalidateFinancePaths() {
  revalidatePath("/");
  revalidatePath("/hesaplar");
  revalidatePath("/islemler");
  revalidatePath("/butceler");
  revalidatePath("/raporlar");
}

export async function createAccountAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = accountFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Hesap bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Oturum bulunamadı." };
  }

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const values = parsed.data;
  let openingBalanceNum = Number(values.opening_balance);
  // Kredi kartında kullanıcı pozitif borç tutarı girerse negatif bakiye olarak saklanır.
  if (values.account_type === "credit_card") {
    const minor = parseDecimalToMinor(values.opening_balance);
    if (minor > 0n) {
      openingBalanceNum = Number(formatMinorToDecimal(-minor));
    }
  }

  const { data, error } = await supabase
    .from("accounts")
    .insert({
      user_id: vaultOwnerId,
      name: values.name,
      account_type: values.account_type,
      bank_name: values.bank_name || null,
      currency: values.currency,
      opening_balance: openingBalanceNum,
      opening_balance_date: values.opening_balance_date,
      color: values.color,
      icon: values.icon,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: "Hesap oluşturulurken hata oluştu." };
  }

  revalidateFinancePaths();
  return { ok: true, data: { id: data.id } };
}

export async function updateAccountAction(
  accountId: string,
  input: unknown,
): Promise<ActionResponse> {
  const parsed = accountFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Hesap bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const values = parsed.data;
  let openingBalanceNum = Number(values.opening_balance);
  if (values.account_type === "credit_card") {
    const minor = parseDecimalToMinor(values.opening_balance);
    if (minor > 0n) {
      openingBalanceNum = Number(formatMinorToDecimal(-minor));
    }
  }

  const { error } = await supabase
    .from("accounts")
    .update({
      name: values.name,
      account_type: values.account_type,
      bank_name: values.bank_name || null,
      opening_balance: openingBalanceNum,
      opening_balance_date: values.opening_balance_date,
      color: values.color,
      icon: values.icon,
    })
    .eq("id", accountId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) {
    return { ok: false, error: "Hesap güncellenemedi." };
  }

  revalidateFinancePaths();
  return { ok: true };
}

export async function toggleAccountActiveAction(
  accountId: string,
  isActive: boolean,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("accounts")
    .update({ is_active: isActive })
    .eq("id", accountId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) return { ok: false, error: "Hesap durumu güncellenemedi." };
  revalidateFinancePaths();
  return { ok: true };
}

export async function softDeleteAccountAction(
  accountId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("accounts")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", accountId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) return { ok: false, error: "Hesap silinemedi." };
  revalidateFinancePaths();
  return { ok: true };
}

export async function executeTransferAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = transferFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Transfer bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const values = parsed.data;
  const { data, error } = await supabase.rpc("execute_transfer", {
    p_from_account_id: values.from_account_id,
    p_to_account_id: values.to_account_id,
    p_amount: Number(values.amount),
    p_transfer_date: values.transfer_date,
    p_description: values.description ?? undefined,
    p_notes: values.notes ?? undefined,
    p_idempotency_key: values.idempotency_key ?? undefined,
  });

  if (error || !data) {
    if (error?.message.includes("CURRENCY_MISMATCH")) {
      return {
        ok: false,
        error: "Farklı para birimlerindeki hesaplar arasında doğrudan transfer yapılamaz.",
      };
    }
    if (error?.message.includes("SAME_ACCOUNT_TRANSFER")) {
      return { ok: false, error: "Kaynak ve hedef hesap aynı olamaz." };
    }
    return { ok: false, error: "Transfer işlemi tamamlanamadı." };
  }

  revalidateFinancePaths();
  return { ok: true, data: { id: data } };
}

export async function softDeleteTransferAction(
  transferId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("transfers")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", transferId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) return { ok: false, error: "Transfer kaydı silinemedi." };
  revalidateFinancePaths();
  return { ok: true };
}
