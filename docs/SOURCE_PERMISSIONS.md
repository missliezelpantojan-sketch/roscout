# Source permissions and data boundaries

This record summarizes the source authorization screenshots supplied by the RoScout operator. The screenshots were not independently authenticated. Keep copies in the project’s restricted records; do not commit mail credentials, tokens, or private account data.

## Roblox public surfaces

- Operator supplied a message saying RoScout may collect public game information under Roblox terms and policies.
- Current adapters use public game metadata, thumbnails, and an experimental web-search surface. Experimental search remains separately gated.
- Public surfaces do not provide Creator Dashboard revenue, retention, ARPDAU, or private owner analytics. Those remain creator-provided evidence and require explicit creator permission.

## RoTrends

- Operator supplied permission messages authorizing RoScout to use and republish RoTrends analytics, subject to applicable terms and privacy requirements.
- The existing adapter uses the RoTrends feed and stores source URLs, metric sources, and observation times. It is permission-gated and applies an internal cache and request budget.
- Do not describe this integration as real-time. The API surface and current permission should be rechecked with RoTrends before public commercial launch.

## MarzDevelops Scout

- Operator supplied a message authorizing use of the website and data for projects or research, asking for attribution and responsible use.
- The public landing page currently presents a sign-in screen. No public API documentation or authorized machine interface was identified during this implementation.
- Link to the service and allow manual research with attribution. Do not automate sign-in, scrape private pages, or collect account data. Add an automated adapter only for a documented interface and within its stated permissions.

## Creator Exchange

- Operator supplied a message saying RoScout may use its website, tools, and data “as permitted” by its Terms of Service and Privacy Policy.
- Its published Terms grant internal business viewing/downloading only where the subscription tier permits, and restrict redistribution to third parties and building a competing product without express written consent. RoScout’s analytics product would need explicit written authorization covering automated access, retention, republication, and use in a competing product before ingesting Creator Exchange service data.
- Until that scope is confirmed, provide a link-out only. Do not scrape pages, reverse engineer endpoints, or present Creator Exchange revenue estimates/ranks as RoScout data.

## Source labeling

Every imported metric must retain its provider, source URL where available, source update time if supplied, RoScout observation time, and whether it is measured or estimated. Never hide or remove attribution. Revenue estimates and rank signals must not be displayed as actual revenue.
