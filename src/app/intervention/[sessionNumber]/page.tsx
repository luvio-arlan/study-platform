import { InterventionPanel } from "@/components/study/intervention-panel";

export default async function InterventionPage({
  params,
}: {
  params: Promise<{ sessionNumber: string }>;
}) {
  const { sessionNumber } = await params;
  return <InterventionPanel sessionNumberParam={sessionNumber} />;
}
