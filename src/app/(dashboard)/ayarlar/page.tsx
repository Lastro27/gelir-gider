import { SettingsView } from "@/components/settings/settings-view";
import { getAppBootstrapData } from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const bootstrap = await getAppBootstrapData();

  return (
    <SettingsView
      profile={bootstrap.profile}
      email={bootstrap.email}
      categories={bootstrap.categories}
      tags={bootstrap.tags}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
    />
  );
}
