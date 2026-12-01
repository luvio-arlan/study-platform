import { adminRoute, parseInput } from "@/server/http";
import { buildStudyExport } from "@/server/study-service";
import { exportQuery } from "../schemas";

const files = {
  "summary-csv": { name: "study-summary.csv", type: "text/csv" },
  "details-csv": { name: "study-details.csv", type: "text/csv" },
  json: { name: "study-full.json", type: "application/json" },
};

export const GET = adminRoute(async (request: Request) => {
  const { format, batchId } = parseInput(exportQuery, Object.fromEntries(new URL(request.url).searchParams));
  const { name, type } = files[format];
  const content = await buildStudyExport(format, batchId);
  return new Response(content, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
});
