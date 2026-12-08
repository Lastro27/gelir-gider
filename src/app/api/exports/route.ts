import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { resolveVaultContext } from "@/services/finance-data";
import {
  buildSafeCsvContent,
  sanitizeSpreadsheetCell,
} from "@/lib/reports/export-sanitizer";
import { formatDateTimeTR } from "@/lib/financial/periods";

const exportRateMap = new Map<string, { count: number; resetAt: number }>();

function checkExportRateLimit(userId: string): boolean {
  const now = Date.now();
  const entry = exportRateMap.get(userId);
  if (!entry || entry.resetAt < now) {
    exportRateMap.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  if (!checkExportRateLimit(user.id)) {
    return NextResponse.json(
      { error: "Çok fazla dışa aktarma isteği. Lütfen bir dakika bekleyin." },
      { status: 429 },
    );
  }

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") ?? "csv").toLowerCase();

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  const { vaultOwnerId } = await resolveVaultContext(supabase, user, profileData);

  const [accountsRes, categoriesRes, txRes, trRes] =
    await Promise.all([
      supabase
        .from("accounts")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null),
      supabase
        .from("categories")
        .select("*")
        .or(`is_system.eq.true,user_id.eq.${vaultOwnerId}`),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .order("transaction_date", { ascending: false }),
      supabase
        .from("transfers")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .order("transfer_date", { ascending: false }),
    ]);

  const profileRes = { data: profileData };

  const tz = profileRes.data?.timezone || "Europe/Istanbul";
  const accountMap = new Map(
    (accountsRes.data ?? []).map((a) => [a.id, a.name]),
  );
  const categoryMap = new Map(
    (categoriesRes.data ?? []).map((c) => [c.id, c.name]),
  );

  const transactions = txRes.data ?? [];
  const transfers = trRes.data ?? [];

  if (format === "json") {
    const payload = {
      exportedAt: new Date().toISOString(),
      currency: profileRes.data?.currency ?? "TRY",
      accounts: accountsRes.data ?? [],
      transactions,
      transfers,
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="kasa-finans-rapor.json"',
      },
    });
  }

  const headers = [
    "Tarih",
    "Tür",
    "Hesap",
    "Kategori",
    "Alıcı / Kaynak",
    "Tutar",
    "Para Birimi",
    "Ödeme Yöntemi",
    "Açıklama",
    "Not",
  ];

  const txRows = transactions.map((t) => [
    formatDateTimeTR(t.transaction_date, tz),
    t.type === "income" ? "Gelir" : "Gider",
    accountMap.get(t.account_id) ?? "Hesap",
    categoryMap.get(t.category_id) ?? "Kategori",
    t.recipient_name ?? "",
    Number(t.amount).toFixed(2),
    t.currency,
    t.payment_method ?? "",
    t.description ?? "",
    t.notes ?? "",
  ]);

  if (format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Kasa Finans";
    workbook.created = new Date();

    const txSheet = workbook.addWorksheet("İşlemler");
    txSheet.addRow(headers);
    txSheet.getRow(1).font = { bold: true };
    for (const row of txRows) {
      txSheet.addRow(
        row.map((cell, idx) =>
          idx === 5 ? Number(cell) : sanitizeSpreadsheetCell(cell),
        ),
      );
    }

    const trSheet = workbook.addWorksheet("Transferler");
    trSheet.addRow([
      "Tarih",
      "Kaynak Hesap",
      "Hedef Hesap",
      "Tutar",
      "Para Birimi",
      "Açıklama",
    ]);
    trSheet.getRow(1).font = { bold: true };
    for (const tr of transfers) {
      trSheet.addRow([
        formatDateTimeTR(tr.transfer_date, tz),
        sanitizeSpreadsheetCell(accountMap.get(tr.from_account_id) ?? "Kaynak"),
        sanitizeSpreadsheetCell(accountMap.get(tr.to_account_id) ?? "Hedef"),
        Number(tr.amount),
        tr.currency,
        sanitizeSpreadsheetCell(tr.description ?? ""),
      ]);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="kasa-finans-rapor.xlsx"',
      },
    });
  }

  // Varsayılan: Formül enjeksiyonu korumalı CSV
  const csv = buildSafeCsvContent(headers, txRows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="kasa-finans-rapor.csv"',
    },
  });
}
