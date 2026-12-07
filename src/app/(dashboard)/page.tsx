import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getAppBootstrapData, getDashboardData } from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string; currency?: string }>;
}) {
  const resolved = await searchParams;
  const periodOffset = Number(resolved.offset ?? "0") || 0;

  const [dashboardData, bootstrap] = await Promise.all([
    getDashboardData({
      periodOffset,
      currency: resolved.currency,
    }),
    getAppBootstrapData(),
  ]);

  return (
    <DashboardView
      data={dashboardData}
      accounts={bootstrap.accounts}
      categories={bootstrap.categories}
      tags={bootstrap.tags}
      periodOffset={periodOffset}
    />
  );
}
