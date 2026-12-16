# Security Specification — Quorum Meeting Tracker

## 1. Data Invariants
1. **Strict Ownership**: Every document in `meetings`, `actionItems`, and `decisions` must belong to an authenticated, email-verified user (`ownerId == request.auth.uid`), and `ownerId` is immutable after creation.
2. **PII Isolation**: User profile records (`users/{userId}`) containing email and display name are strictly readable (`get` only, no `list`) and writable only by `request.auth.uid == userId`.
3. **Referential Integrity**:
   - Every `Decision` must reference an existing `Meeting` (`meetingId`) owned by the same user.
   - Any `ActionItem` with a non-empty `meetingId` must reference an existing `Meeting` owned by the same user.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
5. **Terminal State Locking**: Once a meeting reaches `status == 'Cancelled'`, it cannot be modified further.
6. **Zero Shadow Fields & Strict Bounds**: All documents enforce `keys().hasAll(...) && keys().hasOnly(...)`, strict regex patterns on IDs and dates, enum allowlists, string length ceilings, integer range bounds, and bounded `attendees` list (`<= 20` items).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Meeting Create**: `{ ownerId: "other-uid", ... }` -> `PERMISSION_DENIED` (`ownerId == request.auth.uid` fails).
2. **Shadow Field Injection on Create**: `{ ...validMeeting, isAdmin: true }` -> `PERMISSION_DENIED` (`keys().hasOnly(...)` rejects unknown keys).
3. **Shadow Field Injection on Update**: Update `{ notes: "ok", extraField: "hack" }` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(...)` rejects).
4. **Owner Reassignment on Update**: Update `{ ownerId: "attacker-uid", updatedAt: serverTimestamp }` -> `PERMISSION_DENIED` (`incoming().ownerId == existing().ownerId` and `affectedKeys()` block).
5. **ID Poisoning**: Create at `/meetings/${"a".repeat(200)}` or `/meetings/bad id!` -> `PERMISSION_DENIED` (`isValidId(meetingId)` rejects).
6. **Value Poisoning (Oversized String)**: Create meeting with `title: "x".repeat(500)` -> `PERMISSION_DENIED` (`title.size() <= 160` rejects).
7. **Unbounded Array / Type Poisoning**: Create meeting with `attendees: [123]` or 25 attendees -> `PERMISSION_DENIED` (`attendees.size() <= 20` & first-element string check rejects).
8. **Invalid Enum / State Shortcutting**: Create meeting with `status: "Approved"` or `meetingType: "Secret"` -> `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Update a meeting whose `existing().status == 'Cancelled'` -> `PERMISSION_DENIED`.
10. **Orphaned Decision**: Create decision with `meetingId: "nonexistent-id"` or another user's `meetingId` -> `PERMISSION_DENIED` (`get(...)` existence + owner check fails).
11. **Client Timestamp Forgery**: Create or update with `createdAt: Timestamp.fromMillis(0)` or mutated `createdAt` -> `PERMISSION_DENIED` (`createdAt == request.time` & immutability fails).
12. **Cross-Tenant List Scraping / Unverified Email**: Query `meetings` without `where('ownerId', '==', uid)` or write with `email_verified: false` -> `PERMISSION_DENIED`.
