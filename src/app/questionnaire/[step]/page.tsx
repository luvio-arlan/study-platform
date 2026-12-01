import { Suspense } from "react";
import { QuestionnaireForm } from "@/components/study/questionnaire-form";

export default async function QuestionnaireStepPage({
  params,
}: {
  params: Promise<{ step: string }>;
}) {
  const { step } = await params;
  return (
    <Suspense>
      <QuestionnaireForm stepSlug={step} />
    </Suspense>
  );
}
