import { redirect } from "next/navigation";
import { ConsentForm } from "@/components/study/consent-form";
import { peekParticipantSession } from "@/server/auth";
import { isConsentRequiredForParticipant } from "@/server/consent-service";
import { participantIdentity } from "@/server/study-service";

export const dynamic = "force-dynamic";

export default async function ConsentPage() {
  const session = await peekParticipantSession();
  if (!session) {
    redirect("/");
  }

  const requiresConsent = await isConsentRequiredForParticipant(session);
  if (!requiresConsent) {
    redirect("/progress");
  }

  return <ConsentForm participant={participantIdentity(session)} />;
}
