# Yappy payment integration

Updated December 11, 2026: merchant credentials are stored in Azure Key Vault and their App Service references resolve. The user authorized camper-registration integration and local testing first, with live payments disabled. Simulation and provider-adapter implementation, testing and UAT prerequisites are documented in [Yappy payment integration specification](yappy-payment-integration-spec.md). Real Yappy test-app enrollment and UAT credentials are still pending.

## Known camp arrangement

The user reports that families already pay through Yappy and funds go into Word of Life's commercial bank account. This is a useful starting point, but a commercial bank account alone does not establish that the organization has Yappy Comercial merchant-portal access or an enabled website payment button.

## Next question for camp finance

Do we have administrator access to Yappy Comercial, and is **Botón de Pago** (payment button) available for our website? The merchant administrator would activate it and generate integration credentials. Do not request anyone's banking password. Payments should continue going to Word of Life's account while the application remains hosted in David's Azure subscription.

## Options discussed

1. Show the camp's Yappy payment instructions or QR code. Families provide a registration reference; staff verify receipt and record payment manually.
2. Use merchant-generated Yappy payment links, initially with manual reconciliation to camper registrations.
3. Integrate the current Yappy payment button. Proposed flow: a family's private registration page shows the amount due after scholarship, creates a payment order linked to that registration, and updates the balance only after server-side verification. Support paying later and partial payments. Prevent duplicate credits from repeated notifications. Keep cash and bank-transfer recording available. A screenshot is supporting evidence, not automatic confirmation of payment.

Preferred direction discussed: integrated payment button, with QR or payment links as an interim option if merchant setup takes time. This is a proposed approach, not authorization to activate live collections.

## Research to revisit before implementation

Official sources consulted December 1, 2026:

- [Yappy merchant account requirements](https://www.yappy.com.pa/comercial/requisitos/)
- [Website payment button](https://www.yappy.com.pa/comercial/boton-de-pago/)
- [Current integration documentation, including test environment](https://www.yappy.com.pa/comercial/desarrolladores/boton-de-pago-yappy-nueva-integracion/)
- [Payment links](https://yappy.com.pa/comercial/link-de-pago/)
- [Dynamic QR payments](https://www.yappy.com.pa/comercial/qr-dinamico/)
- [Merchant FAQs and published general fees](https://www.yappy.com.pa/comercial/preguntas-frecuentes/)

At that review, the published general commission was 1% plus ITBMS, with a minimum commission of $0.02. Recheck documentation, product availability, and the organization's actual merchant terms before estimating costs or implementation. Confirm the supported payment-verification mechanism, reconciliation and refund workflow during technical design.
