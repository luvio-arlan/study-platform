import { Suspense } from "react";
import { redirect } from "next/navigation";
import { QuestionnaireForm } from "@/components/study/questionnaire-form";
import { peekParticipantSession } from "@/server/auth";
import { participantIdentity } from "@/server/study-service";

export const dynamic = "force-dynamic";

export default async function QuestionnaireStepPage({
  params,
}: {
  params: Promise<{ step: string }>;
}) {
  const session = await peekParticipantSession();
  if (!session) {
    redirect("/");
  }

  const { step } = await params;
  return (
    <Suspense>
      <QuestionnaireForm
        stepSlug={step}
        initialParticipant={participantIdentity(session)}
      />
    </Suspense>
  );
}
