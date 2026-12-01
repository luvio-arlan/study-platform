import { ParticipantGroup, PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function seed() {
  try {
    await db.$transaction(async (tx) => {
      await tx.platformConfig.createMany({
        data: { id: "singleton" },
        skipDuplicates: true,
      });

      await tx.batch.createMany({
        data: [
          {
            code: "PILOT",
            name: "预实验批次",
            sessionOrder: [1, 2, 5, 8],
            isDefault: true,
          },
          {
            code: "FORMAL",
            name: "正式研究批次",
            sessionOrder: [1, 2, 3, 4, 5, 6, 7, 8],
            isDefault: false,
          },
        ],
        skipDuplicates: true,
      });

      const pilot = await tx.batch.findUniqueOrThrow({
        where: { code: "PILOT" },
        select: { id: true },
      });

      await tx.participant.createMany({
        data: [ParticipantGroup.G1, ParticipantGroup.G2, ParticipantGroup.G3].map(
          (group) => ({ code: `${group}-P01`, group, batchId: pilot.id }),
        ),
        skipDuplicates: true,
      });
    });
  } finally {
    await db.$disconnect();
  }
}

seed().catch((error: unknown) => {
  console.error("Failed to seed the study database:", error);
  process.exitCode = 1;
});
