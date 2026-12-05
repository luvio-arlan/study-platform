import { QuestionnaireType } from "@prisma/client";
import { z } from "zod";

const sessionNumber = z.number().int();

export const questionnaireStep = z.object({
  type: z.enum(QuestionnaireType),
  sessionNumber: sessionNumber.optional(),
});

export const questionnaireSubmission = questionnaireStep.extend({ answers: z.unknown(), submissionId: z.string().optional() });
export const interventionStep = z.object({ sessionNumber });
export const interventionAction = interventionStep.extend({ recordId: z.string().optional() });
