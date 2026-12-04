# Security Specification — Angry Sling Cloud Save & Leaderboard

## 1. Data Invariants
1. **Owner-Only Cloud Saves (`/users/{userId}`)**: A player may only read, create, update, or delete their own `/users/{userId}` document (`request.auth.uid == userId`), and `allow list` is permanently denied to prevent cross-user enumeration.
2. **PII Isolation (Split Collection)**: `/leaderboard/{userId}` stores only public gameplay metrics (`displayName`, `totalScore`, `totalStars`, `dailyBestScore`, `dailyDate`, `isPublic`) and never stores emails, phone numbers, or addresses.
3. **Verified Identity & Immutability**: All writes require `request.auth != null && request.auth.token.email_verified == true`. `uid` and `createdAt` are immutable after creation; timestamps must equal `request.time`.
4. **Strict Payload Boundaries**: Every string, map, and numeric field is bounded in size/range, and strict `keys().hasOnly()` / `affectedKeys().hasOnly()` guards reject shadow/ghost fields.
5. **Query Enforcer**: Public leaderboard `list` explicitly requires `resource.data.isPublic == true` without relying on client-only filtering.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Cloud Save Write**: `POST /users/u1` with `auth == null`.
2. **Cross-User Cloud Save Read**: User `u2` reads `/users/u1`.
3. **Cross-User Cloud Save Overwrite**: User `u2` updates `/users/u1`.
4. **Cloud Save Collection Scraping**: User `u1` runs `list` on `/users`.
5. **UID Spoofing**: User `u1` writes `/users/u1` with `{ uid: "u2", ... }`.
6. **Unverified Email Write**: User `u1` with `email_verified: false` creates `/leaderboard/u1`.
7. **Shadow / Ghost Field Injection**: User `u1` writes `/leaderboard/u1` with extra field `isAdmin: true`.
8. **Score Overflow Poisoning**: User `u1` writes `totalScore: 999999999` exceeding `10000000`.
9. **Oversized DisplayName DoS**: User `u1` writes `displayName` of 500 characters (`> 40`).
10. **Invalid Document ID Poisoning**: User `u1` writes `/leaderboard/bad$id!@#` failing `isValidId`.
11. **Backdated Timestamp Spoofing**: User `u1` writes `updatedAt` != `request.time`.
12. **Immutable Field Tampering**: User `u1` updates `/leaderboard/u1` modifying `createdAt` or `uid`.
