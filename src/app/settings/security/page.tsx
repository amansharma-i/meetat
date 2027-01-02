import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SecurityClient } from "@/components/settings/security-client";

export const metadata = {
  title: "Security & 2FA",
  robots: { index: false, follow: false },
};

export default async function SecurityPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/settings/security");
  }
  return <SecurityClient initialUser={user} />;
}
