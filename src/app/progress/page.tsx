import { Suspense } from "react";
import { ProgressDashboard } from "@/components/study/progress-dashboard";

export default function ProgressPage() {
  return (
    <Suspense>
      <ProgressDashboard />
    </Suspense>
  );
}
