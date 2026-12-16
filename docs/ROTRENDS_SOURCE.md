# RoTrends source integration

RoTrends granted RoScout written permission to collect and republish its analytics. The operator keeps the original message and is responsible for reconfirming that permission and current provider terms before each source-policy review. Do not copy this enabled configuration to another product or operator without obtaining their own permission.

## Feed

The integration reads the public JSON feed used by RoTrends' games table:

`https://api.rotrends.com/explore/games/all`

The web client sends a bounded request for up to 50 games sorted by `rank_change_day`. This endpoint is not separately documented as a public API; it is covered here by the provider's written permission and can change without notice. Requests are server-side, limited to six per minute, cached for five minutes, and retried with the worker's bounded backoff on rate limits and provider errors.

The feed contributes experience ID, place ID, title, creator, icon URL, genre, players, visits, favorites, global rank and rank shifts, earning rank, votes, like ratio, and RoTrends' average-session estimate. RoScout does not infer units for that session estimate, earnings amounts from an earning rank, or provider update times.

Each persisted observation has source `rotrends-authorized-api`, a source URL, and RoScout's `observedAt` timestamp. The provider timestamp remains null because this feed does not supply a verified source-update time. RoScout scoring and exclusion rules remain separate; the imported RoTrends rank signals are stored for comparison and research and are not silently folded into the score.

## Operator gate

`ROTRENDS_DISCOVERY_ENABLED`, `ROTRENDS_DISCOVERY_REVIEWED_AT`, and `ROTRENDS_DISCOVERY_POLICY_VERSION` control the feed. The example environment records the operator's current written-permission review and expires it after 180 days. Set the flag to `false` and remove the review metadata if permission is withdrawn or uncertain.
