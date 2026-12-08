"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { resolveVaultContext } from "@/services/finance-data";
import { profileFormSchema, TRANSACTION_TYPES } from "@/lib/validations/schemas";
import type { ActionResponse } from "@/features/accounts/actions";

const categorySchema = z.object({
  name: z.string().trim().min(1, "Kategori adı zorunludur.").max(80),
  type: z.enum(TRANSACTION_TYPES),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2563eb"),
  icon: z.string().min(1).max(40).default("tag"),
});

const tagSchema = z.object({
  name: z.string().trim().min(1, "Etiket adı zorunludur.").max(50),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0ea5e9"),
});

export async function updateProfileAction(
  input: unknown,
): Promise<ActionResponse> {
  const parsed = profileFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Profil bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const values = parsed.data;
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: values.full_name,
      currency: values.currency,
      timezone: values.timezone,
      month_start_day: values.month_start_day,
      theme: values.theme,
    })
    .eq("id", user.id);

  if (error) return { ok: false, error: "Profil güncellenemedi." };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateNotificationPreferencesAction(prefs: {
  budget_alerts: boolean;
  upcoming_payments: boolean;
  push_enabled: boolean;
}): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { error } = await supabase
    .from("profiles")
    .update({ notification_preferences: prefs })
    .eq("id", user.id);

  if (error) return { ok: false, error: "Bildirim tercihleri kaydedilemedi." };
  revalidatePath("/ayarlar");
  return { ok: true };
}

export async function createCustomCategoryAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Kategori bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { data, error } = await supabase
    .from("categories")
    .insert({
      user_id: vaultOwnerId,
      name: parsed.data.name,
      type: parsed.data.type,
      color: parsed.data.color,
      icon: parsed.data.icon,
      is_system: false,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: "Kategori oluşturulamadı (aynı isim mevcut olabilir)." };
  }

  revalidatePath("/", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function deleteCustomCategoryAction(
  categoryId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("user_id", vaultOwnerId)
    .eq("is_system", false);

  if (error) {
    return {
      ok: false,
      error: "Bu kategori işlemlerde kullanılıyor veya sistem kategorisi olduğu için silinemez.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createTagAction(
  input: unknown,
): Promise<ActionResponse<{ id: string }>> {
  const parsed = tagSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Etiket bilgileri geçersiz.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { data, error } = await supabase
    .from("tags")
    .insert({
      user_id: vaultOwnerId,
      name: parsed.data.name,
      color: parsed.data.color,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: "Etiket oluşturulamadı (aynı etiket mevcut olabilir)." };
  }

  revalidatePath("/", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function deleteTagAction(tagId: string): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  const { error } = await supabase
    .from("tags")
    .delete()
    .eq("id", tagId)
    .eq("user_id", vaultOwnerId);

  if (error) return { ok: false, error: "Etiket silinemedi." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markNotificationsReadAction(): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { vaultOwnerId } = await resolveVaultContext(supabase, user);

  await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("user_id", vaultOwnerId)
    .eq("is_read", false);

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCurrentUserAccountAction(
  confirmationText: string,
): Promise<ActionResponse> {
  if (confirmationText.trim().toUpperCase() !== "HESABIMI SIL") {
    return {
      ok: false,
      error: "Onay için lütfen tam olarak HESABIMI SIL yazın.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { error } = await supabase.rpc("delete_current_user_account");
  if (error) {
    return { ok: false, error: "Hesap silme işlemi tamamlanamadı." };
  }

  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/giris");
}
