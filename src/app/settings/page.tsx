import { redirect } from "next/navigation";
import { getAuthSession } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { SettingsPanel } from "@/components/settings-panel";
import { storageMode } from "@/lib/storage";

export default async function SettingsPage() {
  const session = await getAuthSession();
  if (!session?.user?.id) redirect("/login?from=/settings");
  return (
    <AppShell activePath="/settings" title="Settings" subtitle="Storage and expiry" userEmail={session.user.email}>
      <SettingsPanel storage={storageMode() === "vercel-blob" ? "Private Vercel storage" : "Private server disk"} />
    </AppShell>
  );
}
