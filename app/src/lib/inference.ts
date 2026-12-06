// The ONLY place the app touches a model. Today: the Claude API through stateless
// server routes. Later: Qwen3 on-device via llama.rn — swap these two bodies, nothing else.
import { templateOpenerBody, type InterestPick, type InterestsRequest } from "@viberater/shared";
import { api } from "./api";

export async function extractInterests(input: InterestsRequest): Promise<InterestPick[]> {
  if (input.artists.length === 0 && input.channels.length === 0) return [];
  try {
    const { picks } = await api.llmInterests(input);
    return picks;
  } catch {
    return []; // manual picks still carry the profile
  }
}

export async function writeOpener(input: { requesterName: string; bridgeName: string; shared: string[] }): Promise<string> {
  try {
    const { opener } = await api.llmOpener(input);
    return opener;
  } catch {
    return templateOpenerBody(input.shared);
  }
}
