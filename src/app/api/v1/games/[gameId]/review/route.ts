import { getServerEnv } from "@/lib/env";
import { runAIReview } from "@/lib/ai-review";
import { accessErrorResponse, requirePrivilegedIdentity } from "@/lib/request-auth";
import { getStoredIntegrationConfig, getStoredIntegrationSecret } from "@/lib/integration-secrets";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ gameId: string }> }) {
  try {
    const identity = await requirePrivilegedIdentity(request.headers, ["OWNER", "ADMIN"], true);
    const env = getServerEnv();
    const [storedKey, storedConfig] = await Promise.all([getStoredIntegrationSecret("openai"), getStoredIntegrationConfig<{ model?: string }>("openai")]);
    if (!(storedKey ?? env.OPENAI_API_KEY) || !(storedConfig?.model ?? env.OPENAI_MODEL)) return Response.json({ error: "AI review is not configured by the operator." }, { status: 503 });
    const { gameId } = await context.params;
    const result = await runAIReview(gameId, identity.id);
    return Response.json({ review: result.review, disposition: result.disposition });
  } catch (error) {
    if (error instanceof Error && (error.message.includes("daily AI review budget") || error.message.includes("thumbnail") || error.message === "Game not found.")) return Response.json({ error: error.message }, { status: error.message === "Game not found." ? 404 : 400 });
    return accessErrorResponse(error);
  }
}
