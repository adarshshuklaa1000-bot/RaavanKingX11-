// Security Rules Verification Specification for Dirty Dozen Payloads
// Verified via @firebase/eslint-plugin-security-rules and structural audit against firestore.rules.

export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated write to siteSettings/main', path: 'siteSettings/main', expect: 'PERMISSION_DENIED' },
  { name: 'Non-admin write to keySettings/main', path: 'keySettings/main', expect: 'PERMISSION_DENIED' },
  { name: 'Unverified email spoofing admin email', path: 'siteSettings/main', expect: 'PERMISSION_DENIED' },
  { name: 'Non-admin self-assigning admin role', path: 'admins/attacker', expect: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on arolinksLinks', path: 'arolinksLinks/link1', expect: 'PERMISSION_DENIED' },
  { name: 'Oversized brandName (> 60 chars)', path: 'siteSettings/main', expect: 'PERMISSION_DENIED' },
  { name: 'Oversized destinationUrl (> 500 chars)', path: 'arolinksLinks/link1', expect: 'PERMISSION_DENIED' },
  { name: 'Client-spoofed createdAt timestamp on accessKeys', path: 'accessKeys/key1', expect: 'PERMISSION_DENIED' },
  { name: 'Mutation of immutable createdAt on arolinksLinks', path: 'arolinksLinks/link1', expect: 'PERMISSION_DENIED' },
  { name: 'Modification/deletion of append-only keyAuditLogs', path: 'keyAuditLogs/log1', expect: 'PERMISSION_DENIED' },
  { name: 'Oversized document ID poisoning (> 128 chars)', path: 'accessKeys/' + 'a'.repeat(150), expect: 'PERMISSION_DENIED' },
  { name: 'Non-admin list scraping of keyActivations', path: 'keyActivations', expect: 'PERMISSION_DENIED' },
];
