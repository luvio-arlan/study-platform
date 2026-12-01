import { createHash } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

type PrismaCache = { client: PrismaClient; schemaSignature: string };

const prismaGlobal = globalThis as typeof globalThis & {
  studyPrisma?: PrismaCache;
};

const schemaSignature = createHash("sha256")
  .update(JSON.stringify(Prisma.dmmf.datamodel))
  .digest("hex");

const previous = prismaGlobal.studyPrisma;
const current = previous?.schemaSignature === schemaSignature
  ? previous
  : { client: new PrismaClient(), schemaSignature };

prismaGlobal.studyPrisma = current;

if (previous && previous !== current) {
  void previous.client.$disconnect().catch((error: unknown) => {
    console.error("Failed to disconnect the previous Prisma client:", error);
  });
}

export const db = current.client;
