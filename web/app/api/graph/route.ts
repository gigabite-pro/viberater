// GET /api/graph — my 1st-degree friends + blurred 2nd-degree matches.
import { requireUser } from "@/lib/auth";
import { firstName, handler, pollJson } from "@/lib/http";
import { friendsOf, secondDegree } from "@/lib/matches";
import { avatarInfo, avatarUrl } from "@/lib/avatar";
import { edgePhotoUrl, photoEdges } from "@/lib/photos";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  const [friends, allMatches] = await Promise.all([friendsOf(me), secondDegree(me)]);
  const matches = allMatches.slice(0, 25);
  const [faces, photos] = await Promise.all([
    avatarInfo([...friends.map((f) => f.id), ...matches.map((m) => m.targetId)]),
    photoEdges(me.id),
  ]);
  return pollJson(req, {
    vibePending: me.confidence === 0,
    friends: friends.map((f) => ({
      id: f.id,
      name: firstName(f.name),
      username: f.username,
      source: f.source,
      score: f.score,
      sharedIdx: f.sharedIdx,
      sharedInterests: f.sharedInterests,
      avatarUrl: avatarUrl(f.id, faces.get(f.id)?.v),
      // The 20-second bump photo, if we took one (and where).
      photoUrl: photos.has(f.id) ? edgePhotoUrl(me.id, f.id, photos.get(f.id)!.v) : null,
      photoPlace: photos.get(f.id)?.lureTitle ?? null,
    })),
    // Blurred cards only get the 8px tiny; the real photo arrives once the bridge says YES.
    matches: matches.map((m) => {
      const face = faces.get(m.targetId);
      return m.targetName
        ? { ...m, avatarUrl: avatarUrl(m.targetId, face?.v), avatarTiny: face?.tiny ?? null }
        : { ...m, avatarUrl: null, avatarTiny: face?.tiny ?? null };
    }),
  });
});
