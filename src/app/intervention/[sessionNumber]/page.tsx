import { redirect } from "next/navigation";
import { InterventionPanel } from "@/components/study/intervention-panel";
import { peekParticipantSession } from "@/server/auth";
import { isConsentRequiredForParticipant } from "@/server/consent-service";
import { participantIdentity } from "@/server/study-service";

export const dynamic = "force-dynamic";

export default async function InterventionPage({
  params,
}: {
  params: Promise<{ sessionNumber: string }>;
}) {
  const session = await peekParticipantSession();
  if (!session) {
    redirect("/");
  }
  if (await isConsentRequiredForParticipant(session)) {
    redirect("/consent");
  }
  if (session.group === "G3") {
    redirect("/progress");
  }

  const { sessionNumber } = await params;
  return (
    <InterventionPanel
      sessionNumberParam={sessionNumber}
      initialParticipant={participantIdentity(session)}
    />
  );
}
