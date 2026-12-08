"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveVaultContext } from "@/services/finance-data";
import { budgetFormSchema } from "@/lib/validations/schemas";
import type { ActionResponse } from "@/features/accounts/actions";

export async function upsertBudgetAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = budgetFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Bütçe bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);
  const values = parsed.data;

  const { data: existing } = await supabase
    .from("budgets")
    .select("id")
    .eq("user_id", vaultOwnerId)
    .eq("category_id", values.category_id)
    .eq("currency", values.currency)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("budgets")
      .update({
        limit_amount: Number(values.limit_amount),
        alert_threshold_percent: values.alert_threshold_percent,
        is_active: true,
      })
      .eq("id", existing.id)
      .eq("user_id", vaultOwnerId);

    if (error) return { ok: false, error: "Bütçe güncellenemedi." };
    revalidatePath("/");
    revalidatePath("/butceler");
    return { ok: true, data: { id: existing.id } };
  }

  const { data, error } = await supabase
    .from("budgets")
    .insert({
      user_id: vaultOwnerId,
      category_id: values.category_id,
      currency: values.currency,
      limit_amount: Number(values.limit_amount),
      alert_threshold_percent: values.alert_threshold_percent,
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: "Bütçe oluşturulamadı. Sadece gider kategorileri bütçelenebilir.",
    };
  }

  revalidatePath("/");
  revalidatePath("/butceler");
  return { ok: true, data: { id: data.id } };
}

export async function softDeleteBudgetAction(
  budgetId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("budgets")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", budgetId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) return { ok: false, error: "Bütçe silinemedi." };
  revalidatePath("/");
  revalidatePath("/butceler");
  return { ok: true };
}
