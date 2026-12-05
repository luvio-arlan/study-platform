import { Suspense } from "react";
import { redirect } from "next/navigation";
import { QuestionnaireForm } from "@/components/study/questionnaire-form";
import { peekParticipantSession } from "@/server/auth";
import { isConsentRequiredForParticipant } from "@/server/consent-service";
import { participantIdentity } from "@/server/study-service";

export const dynamic = "force-dynamic";

export default async function QuestionnaireStepPage({
  params,
  searchParams,
}: {
  params: Promise<{ step: string }>;
  searchParams: Promise<{ session?: string | string[] }>;
}) {
  const session = await peekParticipantSession();
  if (!session) {
    redirect("/");
  }
  if (await isConsentRequiredForParticipant(session)) {
    redirect("/consent");
  }

  const { step } = await params;
  const query = await searchParams;
  const sessionParam = Array.isArray(query.session)
    ? query.session[0]
    : query.session;

  return (
    <Suspense>
      <QuestionnaireForm
        key={`${step}:${sessionParam ?? "none"}`}
        stepSlug={step}
        initialParticipant={participantIdentity(session)}
      />
    </Suspense>
  );
}
