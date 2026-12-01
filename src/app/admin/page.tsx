import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { loadAdminOverviewForSsr } from "@/server/study-service";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const overview = await loadAdminOverviewForSsr();
  if (!overview) {
    redirect("/admin/login");
  }

  return <AdminDashboard initialData={overview} />;
}
