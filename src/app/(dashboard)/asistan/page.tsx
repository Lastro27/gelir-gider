import { AssistantView } from "@/components/ai/assistant-view";
import { getFiscalPeriod } from "@/lib/financial/periods";
import { getAuthenticatedContext } from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const { profile } = await getAuthenticatedContext();
  const period = getFiscalPeriod(
    new Date(),
    profile.month_start_day || 1,
    profile.timezone || "Europe/Istanbul",
  );

  return (
    <AssistantView
      periodLabel={period.label}
      currency={profile.currency || "TRY"}
    />
  );
}
