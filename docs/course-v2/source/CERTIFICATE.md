# TPX Certificate of Completion — implementation specification

## Visual design
Landscape US Letter (11 × 8.5 in), print-friendly white/ivory background, deep navy #101C30 text and thin double-line gold #C49B50 border. TPX wordmark/logo (existing authorized asset), centered aviation-inspired wing or compass motif, generous whitespace, no imitation of government or accreditation seals. Large title “Certificate of Completion”, gold divider, student display name, course name “Marketing No-Crash Course”, explanatory text, completion date, unique certificate ID, and “Travel Pro X” issuer. No forged signature; optional approved issuer mark only. Footer: “Automate your marketing, not your relationships.”

## Certificate text
TRAVEL PRO X

CERTIFICATE OF COMPLETION

This certificate is presented to

[Student Display Name]

for successfully completing the Travel Pro X Marketing No-Crash Course, including all twelve curriculum sections and the comprehensive final examination.

Completed: [Date]     Certificate ID: [Server-issued identifier]

Issued by Travel Pro X

This certificate recognizes completion of TPX's educational curriculum. It is not an accredited qualification, travel-agent license, or guarantee of business results.

## Functional rules
Generate after server-verified passing score of at least 8/10 for each of twelve sections and 20/25 on the final exam. Use identity-bound display name, immutable issue date and ID, curriculum version. Repeated requests return existing certificate rather than reissue. Let learner preview, print and save using an accessible browser print layout or PDF generation using existing infrastructure; never expose another person's certificate. No public lookup or PII exposure by default. Do not change existing certificate records or award rules. Final design and issuance functionality must be tested before release.
