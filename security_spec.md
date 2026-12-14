# RaavanKingX Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Only verified administrators (`isAdmin()`) may write to `siteSettings`, `arolinksLinks`, `keySettings`, `keyGenerationSessions`, `accessKeys`, `keyActivations`, and `keyAuditLogs`.
2. `keyAuditLogs` is append-only (`create` only for verified admins, never `update` or `delete`).
3. No unauthenticated client write is permitted on any Firestore collection.
4. Every document ID must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
5. Every string field is bounded by explicit `.size()` checks matching `firebase-blueprint.json`.
6. Timestamps (`createdAt`, `updatedAt`) on client writes must match `request.time`.
7. `arolinksLinks` must never store raw API secrets; API credentials remain strictly server-side in `process.env`.
8. All stored URLs in `siteSettings` and `arolinksLinks` must use safe root-relative paths (`/uploads/...`, `/src/assets/...`) or `http(s)://` URLs; `javascript:`, `data:`, and `vbscript:` schemes are rejected.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `siteSettings/main` -> `PERMISSION_DENIED`
2. Authenticated non-admin write to `keySettings/main` -> `PERMISSION_DENIED`
3. Unverified email matching admin email attempting to write `siteSettings/main` -> `PERMISSION_DENIED`
4. Self-assignment attempt into `admins/{uid}` by non-admin -> `PERMISSION_DENIED`
5. Shadow field injection (`isVerified: true`) into `arolinksLinks/{id}` -> `PERMISSION_DENIED`
6. Oversized `brandName` (> 60 chars) in `siteSettings/main` -> `PERMISSION_DENIED`
7. Oversized `destinationUrl` (> 500 chars) in `arolinksLinks/{id}` -> `PERMISSION_DENIED`
8. Spoofed client timestamp (`createdAt != request.time`) in `accessKeys/{id}` -> `PERMISSION_DENIED`
9. Mutation of immutable `createdAt` during update of `arolinksLinks/{id}` -> `PERMISSION_DENIED`
10. Update or deletion attempt on append-only `keyAuditLogs/{id}` -> `PERMISSION_DENIED`
11. Malicious 1.5KB document ID in `accessKeys/{id}` -> `PERMISSION_DENIED`
12. Unauthorized `list` scraping of `keyActivations` or `accessKeys` by non-admin -> `PERMISSION_DENIED`
