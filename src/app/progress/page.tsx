import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProgressDashboard } from "@/components/study/progress-dashboard";
import { loadParticipantProgressForSsr } from "@/server/study-service";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const data = await loadParticipantProgressForSsr();
  if (!data) {
    redirect("/");
  }
  if (data.consentRequired) {
    redirect("/consent");
  }

  return (
    <Suspense>
      <ProgressDashboard initialData={data} />
    </Suspense>
  );
}
