import { handleRelay } from "../_relay.ts";
import type { ApiRequest, ApiResponse } from "../_http.ts";

/**
 * POST /api/alerts/sos
 *
 * Emergency SOS relay used by the live SOS button and the Background Sync
 * queue. Sends a transactional SMS to each phone contact through AWS SNS after
 * checking opt-out status.
 */
export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  await handleRelay(req, res, "sos");
}
