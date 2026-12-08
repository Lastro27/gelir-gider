import {
  AccountsView,
  type AccountRecentMovement,
} from "@/components/accounts/accounts-view";
import { getAuthenticatedContext } from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const { supabase, vaultOwnerId, profile } = await getAuthenticatedContext();

  const [summariesRes, txRes, trRes] = await Promise.all([
    supabase.rpc("get_account_summaries"),
    supabase
      .from("transactions")
      .select("id, account_id, type, amount, currency, transaction_date, recipient_name, description")
      .eq("user_id", vaultOwnerId)
      .is("deleted_at", null)
      .order("transaction_date", { ascending: false })
      .limit(30),
    supabase
      .from("transfers")
      .select("id, from_account_id, to_account_id, amount, currency, transfer_date, description")
      .eq("user_id", vaultOwnerId)
      .is("deleted_at", null)
      .order("transfer_date", { ascending: false })
      .limit(20),
  ]);

  const movements: AccountRecentMovement[] = [];
  for (const tx of txRes.data ?? []) {
    movements.push({
      id: tx.id,
      accountId: tx.account_id,
      title: tx.recipient_name || tx.description || (tx.type === "income" ? "Gelir" : "Gider"),
      type: tx.type,
      amount: tx.amount,
      currency: tx.currency,
      date: tx.transaction_date,
    });
  }
  for (const tr of trRes.data ?? []) {
    movements.push({
      id: `${tr.id}-out`,
      accountId: tr.from_account_id,
      title: tr.description || "Giden Transfer",
      type: "transfer_out",
      amount: tr.amount,
      currency: tr.currency,
      date: tr.transfer_date,
    });
    movements.push({
      id: `${tr.id}-in`,
      accountId: tr.to_account_id,
      title: tr.description || "Gelen Transfer",
      type: "transfer_in",
      amount: tr.amount,
      currency: tr.currency,
      date: tr.transfer_date,
    });
  }

  movements.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  return (
    <AccountsView
      accounts={summariesRes.data ?? []}
      movements={movements}
      defaultCurrency={profile.currency}
      timezone={profile.timezone || "Europe/Istanbul"}
    />
  );
}
