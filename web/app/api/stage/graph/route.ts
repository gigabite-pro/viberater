// GET /api/stage/graph — the projector network. Same response as /api/stage/network (one SQL
// statement, capped for big networks); kept for older callers (scripts/e2e.mts).
export const dynamic = "force-dynamic";
export { GET } from "../network/route";
