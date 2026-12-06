// Openers have two parts: a greeting the SERVER adds ("Ana, meet Emma.") because the
// requester's phone doesn't know a blurred target's name, and a body written on the
// requester's side from what they share. This is the template body, used when the
// model call fails, refuses, or is too slow.
export function templateOpenerBody(shared: string[]): string {
  const [first, second] = shared;
  if (first && second) return `You're both deep into ${first} and ${second}. Compare notes over coffee this week?`;
  if (first) return `You both can't stop talking about ${first}. Who's picking the spot?`;
  return "Your vibes matched hard. Say hi before the moment passes.";
}

export function openerGreeting(requesterFirst: string, targetFirst: string): string {
  return `${requesterFirst}, meet ${targetFirst}.`;
}
