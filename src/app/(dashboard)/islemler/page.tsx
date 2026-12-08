import { format, subDays } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import {
  TransactionsView,
  type LedgerEntryItem,
} from "@/components/transactions/transactions-view";
import {
  getAppBootstrapData,
  getAuthenticatedContext,
} from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    type?: string;
    accountId?: string;
    categoryId?: string;
    tagId?: string;
    from?: string;
    to?: string;
    min?: string;
    max?: string;
  }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const pageSize = 25;

  const [{ supabase, vaultOwnerId, profile }, bootstrap] = await Promise.all([
    getAuthenticatedContext(),
    getAppBootstrapData(),
  ]);

  const tz = profile.timezone || "Europe/Istanbul";
  const nowZoned = toZonedTime(new Date(), tz);
  const todayKey = format(nowZoned, "yyyy-MM-dd");
  const yesterdayKey = format(subDays(nowZoned, 1), "yyyy-MM-dd");

  const [txRes, trRes, txTagsRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .is("deleted_at", null)
      .order("transaction_date", { ascending: false })
      .limit(400),
    supabase
      .from("transfers")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .is("deleted_at", null)
      .order("transfer_date", { ascending: false })
      .limit(150),
    supabase
      .from("transaction_tags")
      .select("transaction_id, tag_id")
      .eq("user_id", vaultOwnerId),
  ]);

  const accountMap = new Map(bootstrap.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(bootstrap.categories.map((c) => [c.id, c]));
  const tagMap = new Map(bootstrap.tags.map((t) => [t.id, t]));

  const txTagIdsMap = new Map<string, string[]>();
  for (const row of txTagsRes.data ?? []) {
    const arr = txTagIdsMap.get(row.transaction_id) ?? [];
    arr.push(row.tag_id);
    txTagIdsMap.set(row.transaction_id, arr);
  }

  function formatGroup(isoDate: string) {
    const zoned = toZonedTime(new Date(isoDate), tz);
    const key = format(zoned, "yyyy-MM-dd");
    const label =
      key === todayKey
        ? "Bugün"
        : key === yesterdayKey
          ? "Dün"
          : format(zoned, "dd.MM.yyyy");
    return { key, label };
  }

  const allItems: LedgerEntryItem[] = [];

  for (const tx of txRes.data ?? []) {
    const acc = accountMap.get(tx.account_id);
    const cat = categoryMap.get(tx.category_id);
    const tIds = txTagIdsMap.get(tx.id) ?? [];
    const { key, label } = formatGroup(tx.transaction_date);

    allItems.push({
      id: tx.id,
      kind: "transaction",
      type: tx.type,
      amount: tx.amount,
      currency: tx.currency,
      date: tx.transaction_date,
      dateGroupKey: key,
      dateGroupLabel: label,
      accountId: tx.account_id,
      accountName: acc?.name ?? "Hesap",
      categoryId: tx.category_id,
      categoryName: cat?.name ?? "Kategori",
      categoryColor: cat?.color,
      recipientName: tx.recipient_name,
      paymentMethod: tx.payment_method,
      description: tx.description,
      notes: tx.notes,
      receiptPath: tx.receipt_path,
      createdByName: tx.created_by_name,
      tagIds: tIds,
      tagNames: tIds.map((id) => tagMap.get(id)?.name ?? "").filter(Boolean),
    });
  }

  for (const tr of trRes.data ?? []) {
    const fromAcc = accountMap.get(tr.from_account_id);
    const toAcc = accountMap.get(tr.to_account_id);
    const { key, label } = formatGroup(tr.transfer_date);

    allItems.push({
      id: tr.id,
      kind: "transfer",
      type: "transfer",
      amount: tr.amount,
      currency: tr.currency,
      date: tr.transfer_date,
      dateGroupKey: key,
      dateGroupLabel: label,
      accountId: tr.from_account_id,
      accountName: fromAcc?.name ?? "Kaynak",
      toAccountId: tr.to_account_id,
      toAccountName: toAcc?.name ?? "Hedef",
      description: tr.description,
      notes: tr.notes,
      createdByName: tr.created_by_name,
      tagIds: [],
      tagNames: [],
    });
  }

  // Filtreleme ve arama
  const q = params.q?.trim().toLowerCase() ?? "";
  const minAmt = params.min ? Number(params.min.replace(",", ".")) : null;
  const maxAmt = params.max ? Number(params.max.replace(",", ".")) : null;

  const filtered = allItems
    .filter((item) => {
      if (params.type && params.type !== "all" && item.type !== params.type) {
        return false;
      }
      if (
        params.accountId &&
        params.accountId !== "all" &&
        item.accountId !== params.accountId &&
        item.toAccountId !== params.accountId
      ) {
        return false;
      }
      if (
        params.categoryId &&
        params.categoryId !== "all" &&
        item.categoryId !== params.categoryId
      ) {
        return false;
      }
      if (
        params.tagId &&
        params.tagId !== "all" &&
        !item.tagIds.includes(params.tagId)
      ) {
        return false;
      }
      if (params.from && item.dateGroupKey < params.from) {
        return false;
      }
      if (params.to && item.dateGroupKey > params.to) {
        return false;
      }
      if (minAmt !== null && !Number.isNaN(minAmt) && item.amount < minAmt) {
        return false;
      }
      if (maxAmt !== null && !Number.isNaN(maxAmt) && item.amount > maxAmt) {
        return false;
      }
      if (q) {
        const hay = [
          item.recipientName ?? "",
          item.description ?? "",
          item.notes ?? "",
          item.categoryName ?? "",
          item.accountName,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalCount = filtered.length;
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <TransactionsView
      items={paginated}
      totalCount={totalCount}
      page={page}
      pageSize={pageSize}
      accounts={bootstrap.accounts}
      categories={bootstrap.categories}
      tags={bootstrap.tags}
      timezone={tz}
    />
  );
}
