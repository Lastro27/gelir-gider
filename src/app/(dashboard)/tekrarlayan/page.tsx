import { RecurringView } from "@/components/recurring/recurring-view";
import {
  getAppBootstrapData,
  getAuthenticatedContext,
} from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function RecurringPage() {
  const [{ supabase, vaultOwnerId }, bootstrap] = await Promise.all([
    getAuthenticatedContext(),
    getAppBootstrapData(),
  ]);

  const { data: rules } = await supabase
    .from("recurring_rules")
    .select("*")
    .eq("user_id", vaultOwnerId)
    .is("deleted_at", null)
    .order("next_run_date", { ascending: true });

  return (
    <RecurringView
      rules={rules ?? []}
      accounts={bootstrap.accounts}
      categories={bootstrap.categories}
    />
  );
}
