"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveVaultContext } from "@/services/finance-data";
import { recurringRuleFormSchema } from "@/lib/validations/schemas";
import type { ActionResponse } from "@/features/accounts/actions";

export async function createRecurringRuleAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = recurringRuleFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Tekrarlayan kural bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);
  const values = parsed.data;
  const { data, error } = await supabase
    .from("recurring_rules")
    .insert({
      user_id: vaultOwnerId,
      account_id: values.account_id,
      category_id: values.category_id,
      type: values.type,
      amount: Number(values.amount),
      frequency: values.frequency,
      start_date: values.start_date,
      end_date: values.end_date || null,
      next_run_date: values.start_date,
      recipient_name: values.recipient_name || null,
      payment_method: values.payment_method || null,
      description: values.description || null,
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: "Tekrarlayan işlem kuralı oluşturulamadı." };
  }

  revalidatePath("/");
  revalidatePath("/tekrarlayan");
  return { ok: true, data: { id: data.id } };
}

export async function toggleRecurringRuleAction(
  ruleId: string,
  isActive: boolean,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("recurring_rules")
    .update({ is_active: isActive })
    .eq("id", ruleId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) return { ok: false, error: "Kural durumu güncellenemedi." };
  revalidatePath("/");
  revalidatePath("/tekrarlayan");
  return { ok: true };
}

export async function softDeleteRecurringRuleAction(
  ruleId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("recurring_rules")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", ruleId)
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null);

  if (error) return { ok: false, error: "Kural silinemedi." };
  revalidatePath("/");
  revalidatePath("/tekrarlayan");
  return { ok: true };
}

export async function runDueRecurringNowAction(): Promise<
  ActionResponse<{ createdCount: number }>
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { data, error } = await supabase.rpc("process_user_due_recurring");
  if (error) {
    return { ok: false, error: "Vadesi gelen işlemler oluşturulamadı." };
  }

  revalidatePath("/");
  revalidatePath("/islemler");
  revalidatePath("/tekrarlayan");
  return { ok: true, data: { createdCount: Number(data ?? 0) } };
}
