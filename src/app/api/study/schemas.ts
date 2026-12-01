import { QuestionnaireType } from "@prisma/client";
import { z } from "zod";

const sessionNumber = z.number().int();

export const questionnaireStep = z.object({
  type: z.enum(QuestionnaireType),
  sessionNumber: sessionNumber.optional(),
});

export const questionnaireSubmission = questionnaireStep.extend({ answers: z.unknown() });
export const interventionStep = z.object({ sessionNumber });
