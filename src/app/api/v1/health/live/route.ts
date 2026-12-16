export const runtime = "nodejs";
export async function GET() {
  return Response.json({ status: "live", timestamp: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
}
