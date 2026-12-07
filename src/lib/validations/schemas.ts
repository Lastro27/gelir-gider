import { z } from "zod";
import { parseTurkishInputToMinor, formatMinorToDecimal } from "../financial/money";

export const ACCOUNT_TYPES = [
  "cash",
  "bank_account",
  "debit_card",
  "credit_card",
  "other",
] as const;

export const CURRENCIES = ["TRY", "USD", "EUR", "GBP"] as const;

export const TRANSACTION_TYPES = ["income", "expense"] as const;

export const RECURRING_FREQUENCIES = [
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;

export const positiveMoneySchema = z
  .string()
  .trim()
  .min(1, "Tutar zorunludur.")
  .refine((val) => {
    try {
      return parseTurkishInputToMinor(val) > 0n;
    } catch {
      return false;
    }
  }, "Geçerli ve sıfırdan büyük bir tutar giriniz.")
  .transform((val) => formatMinorToDecimal(parseTurkishInputToMinor(val)));

export const signedMoneySchema = z
  .string()
  .trim()
  .default("0")
  .refine((val) => {
    if (!val) return true;
    try {
      parseTurkishInputToMinor(val);
      return true;
    } catch {
      return false;
    }
  }, "Geçerli bir bakiye tutarı giriniz.")
  .transform((val) =>
    val ? formatMinorToDecimal(parseTurkishInputToMinor(val)) : "0.00",
  );

export const accountFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Hesap adı zorunludur.")
    .max(100, "Hesap adı en fazla 100 karakter olabilir."),
  account_type: z.enum(ACCOUNT_TYPES),
  bank_name: z.string().trim().max(80).optional().nullable(),
  currency: z.enum(CURRENCIES).default("TRY"),
  opening_balance: signedMoneySchema,
  opening_balance_date: z.string().min(1, "Açılış tarihi zorunludur."),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Geçerli renk seçiniz."),
  icon: z.string().min(1).max(40).default("wallet"),
});

export const transactionFormSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  amount: positiveMoneySchema,
  account_id: z.string().uuid("Hesap seçiniz."),
  category_id: z.string().uuid("Kategori seçiniz."),
  transaction_date: z.string().min(1, "Tarih zorunludur."),
  recipient_name: z.string().trim().max(120).optional().nullable(),
  payment_method: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(240).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  receipt_path: z.string().max(300).optional().nullable(),
  tag_ids: z.array(z.string().uuid()).default([]),
  idempotency_key: z.string().max(120).optional().nullable(),
});

export const transferFormSchema = z
  .object({
    from_account_id: z.string().uuid("Kaynak hesap seçiniz."),
    to_account_id: z.string().uuid("Hedef hesap seçiniz."),
    amount: positiveMoneySchema,
    transfer_date: z.string().min(1, "Transfer tarihi zorunludur."),
    description: z.string().trim().max(240).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
    idempotency_key: z.string().max(120).optional().nullable(),
  })
  .refine((data) => data.from_account_id !== data.to_account_id, {
    message: "Kaynak ve hedef hesap aynı olamaz.",
    path: ["to_account_id"],
  });

export const budgetFormSchema = z.object({
  category_id: z.string().uuid("Gider kategorisi seçiniz."),
  currency: z.enum(CURRENCIES).default("TRY"),
  limit_amount: positiveMoneySchema,
  alert_threshold_percent: z.coerce
    .number()
    .int()
    .min(1, "Uyarı eşiği en az %1 olmalıdır.")
    .max(100, "Uyarı eşiği en fazla %100 olabilir.")
    .default(80),
});

export const recurringRuleFormSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  amount: positiveMoneySchema,
  account_id: z.string().uuid("Hesap seçiniz."),
  category_id: z.string().uuid("Kategori seçiniz."),
  frequency: z.enum(RECURRING_FREQUENCIES),
  start_date: z.string().min(1, "Başlangıç tarihi zorunludur."),
  end_date: z.string().optional().nullable(),
  recipient_name: z.string().trim().max(120).optional().nullable(),
  payment_method: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(240).optional().nullable(),
});

export const profileFormSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(100),
  currency: z.enum(CURRENCIES),
  timezone: z.string().min(1).max(64),
  month_start_day: z.coerce
    .number()
    .int()
    .min(1, "Ay başlangıç günü 1 ile 31 arasında olmalıdır.")
    .max(31, "Ay başlangıç günü 1 ile 31 arasında olmalıdır."),
  theme: z.enum(THEME_PREFERENCES),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  password: z.string().min(6, "Şifre en az 6 karakter olmalıdır."),
});

export const registerSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, "Ad soyad en az 2 karakter olmalıdır.")
      .max(100),
    email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
    password: z
      .string()
      .min(8, "Şifre en az 8 karakter olmalıdır.")
      .max(72, "Şifre en fazla 72 karakter olabilir."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmPassword"],
  });
