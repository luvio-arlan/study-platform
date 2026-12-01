import { OfficialLanding } from "@/components/study/official-landing";
import type { ParticipantIdentity } from "@/components/study/types";
import { peekParticipantSession } from "@/server/auth";
import { participantIdentity } from "@/server/study-service";

export const dynamic = "force-dynamic";

async function safePeekParticipant(): Promise<ParticipantIdentity | null> {
  try {
    const session = await peekParticipantSession();
    return session ? participantIdentity(session) : null;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const initialParticipant = await safePeekParticipant();
  return <OfficialLanding initialParticipant={initialParticipant} />;
}
