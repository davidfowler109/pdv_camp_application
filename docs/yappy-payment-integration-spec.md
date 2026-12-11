# Yappy camper payments

Status: camper registrations first. Local simulation and a test/live provider adapter are implemented. Live payments remain disabled. Rental payments remain manually recorded.

## Local rehearsal

Set `PDV_YAPPY_MODE=simulation` alongside the existing local fictional-demo configuration. Sign in as Camp Leadership or Camp Registration, submit an online fictional camper registration, and use its private confirmation page. The Yappy panel rehearses partial amounts and approval/rejection/cancellation/expiry. Test orders and approvals are recorded separately in `yappy_order`; simulation and UAT approvals do not insert `registration_payment`, change official balances or reserve/confirm a camper place. The panel shows a separate test balance. No Yappy credentials, phone number or external SDK are needed for simulation. The simulation uses the server's existing session secret to derive an independent test-signature key; that value never reaches the browser.

Mode is off by default. No Azure environment settings or secrets were changed by implementation. Migrations 051 and 052 must be applied explicitly, in order, to a hosted database before deployment; local initialization applies them automatically.

## Provider integration

The backend creates a short alphanumeric order ID and stores the registration, environment, domain and integer-cent amount before contacting Yappy. The browser cannot supply a merchant, API host, domain, callback URL, currency, discount or tax amount. Payments use USD and the balance after the issued fee, redeemed scholarship and recorded payments. Pending scholarship reviews, released registrations, missing fees, overpayments and non-online registrations cannot start an order. A request UUID prevents duplicate creation. A registration lock serializes attempts and payments; at most five new attempts per ten minutes are permitted. A pending/creating/unknown order blocks another order for that registration, including across environments. Browser reloads can read order status but never reissue a provider order automatically.

The adapter implements the current merchant-validation and order-creation POSTs from the official documentation. Only fixed UAT/production API and SDK addresses are allowed. Requests have timeouts, disallow redirects and sanitize failures. Phone numbers are forwarded to Yappy only when using its test/live service and are not stored in the order, history or application logs. The provider transactionId is saved as yappy_order.provider_transaction_id before returning checkout details, linked to the registration, order and eventual ledger payment for finance reconciliation. It is retained on rejected, cancelled, expired and review orders too. A notification arriving before the provider response cannot prevent this reference being saved or downgrade a terminal status. Existing orders and simulations retain a null reference; no historical IDs are invented. Migration 052 adds this nullable, indexed field without altering earlier orders. Provider session tokens and documentName are returned only to the initiating page, are not persisted, and are not logged. The private registration UUID is the existing confirmation-page capability; responses expose no health, insurance, name or contact fields. Simulation and UAT UI/API access additionally require a Registration or Leadership app session.

A server-side signed GET notification is the source of truth. Validate the base64-decoded, dot-separated secret according to Yappy's current HMAC-SHA256 protocol, compare in constant time, and require the exact stored domain, environment and order. Duplicate success is idempotent. Browser events only trigger a status refresh and never record money. Late verified success is authoritative even after an earlier cancellation/expiry; success cannot be downgraded. Network failures leave an unknown order for review rather than risking another charge. There is no automatic assumed success, automatic refund or provider retry on an unknown result.

The live-credit path is tested with fictional injected provider responses: only a valid executed notification inserts one ledger payment atomically with order completion. If payment arrives after another payment, scholarship change or release, retain the actual received amount and mark the order `review`; recorded-by text identifies finance review required. Finance must reconcile these cases before production launch. Do not manually record a second credit for an existing online payment.

## Configuration and gates

- `PDV_YAPPY_MODE`: omitted/off (disabled), simulation, test, or live.
- `PDV_LOCAL_DEMO=1`: required for simulation and prevents live mode even if its switch is accidentally enabled.
- `PDV_YAPPY_TEST_MERCHANT_ID`, `PDV_YAPPY_TEST_SECRET_KEY`: separate Yappy-issued UAT credentials. Test mode never falls back to production credentials.
- `PDV_YAPPY_DOMAIN`: exact approved HTTPS origin for UAT/live, matching Yappy's registration.
- `PDV_YAPPY_MERCHANT_ID`, `PDV_YAPPY_SECRET_KEY`: existing production Key Vault references, used only if live mode is explicitly allowed.
- `PDV_YAPPY_ALLOW_LIVE=1`: an additional explicit gate for live mode. Leave unset. Live additionally requires the fictional-demo flag to be off.
- `PDV_PUBLIC_ORIGINS`: existing server-approved browser origins used for POST validation behind Azure's proxy.

The browser-safe module contains only environment types, handoff types and fixed SDK URLs. Credentials, merchant validation, amounts and notification verification remain server-side. Never place these secrets in NEXT_PUBLIC variables, committed configuration, test fixtures, logs or this chat.

## Yappy UAT session still required

The camp has not yet enrolled a test user or received UAT access. Per the official test prerequisites, coordinate with botondepagoYappy@bgeneral.com using the commerce name, tester Gmail address, Panamanian mobile number and Android version. Request confirmation of UAT merchant credentials, registered test domain, SDK/API availability and current response/IPN requirements. Do not assume the production portal credentials or ordinary Yappy app work in UAT. Do not send this message automatically.

Before external UAT: deploy and migrate the reviewed code; store separate UAT secrets securely; configure test mode and exact domain; allow only `/api/yappy/ipn` through Azure App Service authentication for signed provider notifications. Keep the rest of the prototype behind its named-reviewer sign-in gate. The existing Azure gate has not been weakened. Configure request/access logs to redact the callback query (it contains a signed proof) and never log request bodies, phone numbers or provider tokens. Check that the callback responds promptly. Run actual approve, cancel, reject, expiry, refresh/retry and duplicate-notification cases against Yappy's test app; verify no production endpoint is contacted and no real ledger payment is credited.

Before live: obtain separate explicit approval; complete production public-registration/sign-in readiness and actual merchant-domain confirmation; verify fees, finance reconciliation, callback delivery/retry policy, secret rotation with outstanding orders and operational monitoring. Any external Yappy end-to-end test remains pending until UAT access is provided. Local/mock tests are not certification by Yappy and do not verify the current stored production credentials.

## Verification

Tests use isolated PGlite databases and fictional keys/registrations. Cover default-off and mode separation, HTTPS configuration, HMAC tampering, fixed UAT request payloads, integer-cent partial amounts, role/origin restrictions, pending scholarships, duplicate requests/IPNs, out-of-order notifications, rate limits, unknown provider results, finance review and test/live ledger separation. Browser-rehearse both languages, desktop/mobile and the complete local simulation with no external requests.

Sources checked December 11, 2026: [Yappy payment-button integration and test prerequisites](https://www.yappy.com.pa/comercial/desarrolladores/boton-de-pago-yappy-nueva-integracion/), [Azure Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references).

Local Next.js origin handling: in the fictional demo only, unconfigured origin checks accept localhost/127.0.0.1/IPv6-loopback aliases when the protocol and port agree and the actual Host header matches the browser origin. This handles Next dev's internal URL normalization. Explicit hosted-origin configuration always takes precedence; different ports, protocols, remote origins and forwarded-host spoofing remain rejected.
