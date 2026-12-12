import { handleRelay } from "../_relay.ts";
import type { ApiRequest, ApiResponse } from "../_http.ts";

/**
 * POST /api/alerts/im-safe
 *
 * Citizen "I'm Safe" relay. Sends a transactional SMS to each phone contact
 * through AWS SNS after checking opt-out status. Email contacts remain on the
 * client's existing relay path.
 */
export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  await handleRelay(req, res, "im-safe");
}
