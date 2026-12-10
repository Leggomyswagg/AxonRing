# Checkout integration — 2026-12-10
Status: draft / NO-GO for production purchases.
Sources: PR #7 head 4f209a2c4031f527c358519a874d10ee258bc726; main bf4b9bbf85f0fc91296ce0fc57ef64b1e5f4b226; PR #11 head a37a0313185805ff88371aadc6d09784cc142d87.
 
## Changes proposed
- Combine PR #7 with current main, preserving main's icons, campaign assets and sales page. Remove the unverified free-sizing-kit promise from that page.
- Explicit width/finish/size mapping and exact Shopify option verification; support multiple products per storefront group; reject duplicate supplier pairs. Retain the 32-SKU pilot cap and require separately tested batching for full assortment.
- Correct CJ access-token precedence documentation. Add mocked tests; no claim of fresh passing tests until CI completes.
 
## PR #11 reconciliation
PR #11 is based on a different storefront lineage (externalized site, brand and interactive scripts versus PR #7's inline request-intake code). Do not merge it wholesale with this checkout branch: the comparison against main includes broad repository cleanup and unrelated changes. Port the approved brand presentation and navigation only after comparing the current form persistence, route/assets, legal copy and product-card markup; retain the disabled default, API contract, exact mappings, size guidance and no unverified claims. Run brand and checkout suites together. A separate repository-hygiene/security review is required for historical local-config paths; do not expose file contents or rewrite history without authorization.
 
## Release gates
- Vercel commerce flag verified false in production/preview/development during the 2026-12-10 audit. Keep false. The project listing showed CJ_SHOP_ID and SHOPIFY_STORE_DOMAIN only in addition to that flag; no Storefront token, CJ credential or mapping was present. Do not commit or log secrets.
- Connected Shopify account AxonRing is reachable; authenticated Storefront 2026-10 permission checks and real CJ identity/mappings remain open.
- Verify exact supplier samples, stock, approved product specs, shipping costs/rates, all four purchase policies, settlement rules, support/refund operations and end-to-end tracking. Separate owner approval required for any transactional test or purchase.
- Four legacy .net/.shop redirects are still attached to the Vercel project. Prepare a domain review; do not delete or redirect production domains without approval.
- Rate limiting across serverless instances and checkout abuse controls remain release requirements; mocked adapter request spacing does not prove account-wide limits.
 
No live order, payment, supplier purchase, production merge or commerce activation is authorized by this branch.

## Second remediation pass
Ported the PR #11 brand foundation, purpose page, accessible navigation and canonical sitemap without replacing checkout or existing request intake. Sales page is now a build input. Added build assertions for actual routes, hidden purchase forms, and navigation. A shared Redis REST guard now limits catalog/checkout traffic and serializes CJ transport with an owner-checked cooldown; missing configuration and lock contention fail closed. Provisioning an approved shared Redis database and validating provider-specific quotas remain external gates. Use the same database for all applications using this CJ account; independent consumers can defeat the shared guard. Do not disable Vercel verified-commit requirements. A verified commit is still required for the primary project preview. No production or transactional authorization is implied.

## Merchant readiness and product boundary
An authenticated Shopify Admin identity read confirms the configured internal store domain is correct and the customer-facing primary domain is a different alias of the same store. The four required purchase policies are not complete: shipping policy was absent; refund, privacy and terms bodies exist but still require merchant review. Admin access is not Storefront access. The gold-edge passive product is now labeled Core Gold Edge; the payment-enabled Prestige program remains research and cannot be mapped into checkout. This naming adjustment preserves product-claim integrity. Owner approval recorded 2026-12-10: AxonRing Core Gold Edge is the approved commercial name for the passive NFC gold-edge collection. This approval does not authorize production commerce, deployment, purchases, payments, or other outstanding launch gates. No supplier quotations or personal account details belong in the public repository.

Read-only operator preflight: run `npm run check:provider-readiness` with injected server-only credentials to list missing configuration without contacting providers; use `npm run check:provider-readiness -- --live-read` only with the merchant-authorized isolated environment. It will refuse to run when commerce is enabled, check Shopify identity/policies and verify catalog/CJ links if fully configured. It does not create carts, orders, payments or supplier purchases. Redis may receive short-lived coordination keys and CJ API-key authentication may issue an access token. Never publish secrets or copy them into chat.

## Owner acceptance checklist
1. Confirm signed commit/primary preview without disabling Vercel verified-commit enforcement.
2. Provision approved shared limiter and merchant Storefront and CJ credentials in preview using the secret manager; do not send secrets via chat.
3. Approve exact physical sample and landed cost; verify shipping destinations, rates, delivery estimates and return policy before publishing the shipping policy.
4. Review legacy domain redirect removal and separate repository credential-rotation/history-cleanup plan.
5. Run provider preflight, then request separate approval for sandbox/transactional acceptance tests, tracking and production release. Keep production commerce false until approval.

## Owner decisions — 2026-12-10
- Supplier sample procurement: HOLD. Do not send the prepared supplier request or place orders.
- Redis provisioning preparation: APPROVED. Prefer the free Upstash Redis Marketplace plan for isolated preview. No paid plan or financial commitment authorized. Actual account-side creation requires access; Vercel integration listing returned permission denied and plan lookup could not verify account-specific availability.
- Legacy domain redirects: HOLD. Preserve current bindings.
- AxonRing Core Gold Edge commercial name: APPROVED.
- Production commerce and payments remain prohibited without separate approval.
- Customer-facing sourcing documentation request removed; regression test prevents reintroduction.

The Redis adapter now accepts the standard Marketplace and direct Upstash variable pairs as well as the explicit AxonRing pair. Readiness preflight includes independent Redis PING, even if Shopify/CJ configuration is incomplete. PING verifies connectivity only; distributed live coordination and quota acceptance still require staging validation.
