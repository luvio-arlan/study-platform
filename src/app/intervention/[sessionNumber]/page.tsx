import { redirect } from "next/navigation";
import { InterventionPanel } from "@/components/study/intervention-panel";
import { peekParticipantSession } from "@/server/auth";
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

  const { sessionNumber } = await params;
  return (
    <InterventionPanel
      sessionNumberParam={sessionNumber}
      initialParticipant={participantIdentity(session)}
    />
  );
}
