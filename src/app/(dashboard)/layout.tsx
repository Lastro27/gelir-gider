import { AppShell } from "@/components/layout/app-shell";
import { getAppBootstrapData } from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const bootstrap = await getAppBootstrapData();
  return <AppShell bootstrap={bootstrap}>{children}</AppShell>;
}
