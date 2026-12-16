# Security Specification — StudyMEDIC Management Tracker

## 1. Data Invariants
1. **Role-Based Access Control (Admin / C-Team / Manager)**:
   - Bootstrapped Admin (`chro@studymedic.com` with `email_verified == true`) and Admin-role users in `directoryUsers` have full workspace visibility and permission management rights.
   - Non-admin users cannot self-assign `Admin` or `C-Team` roles on profile creation or update; `My Profile` edits are restricted via `affectedKeys().hasOnly(...)` to personal metadata (`fullName`, `designation`, `department`, `email`, `phoneOrSlack`, `avatarColor`, `updatedAt`).
2. **Confidential C-Team Notes Isolation**:
   - Confidential notes reside in `/meetings/{meetingId}/confidential/notes` and are strictly guarded by `canViewConfidential()`. Managers without `canViewCTeamConfidential == true` receive `PERMISSION_DENIED`.
   - Google Calendar event links use only general agenda/summary fields and never include confidential notes.
3. **Assignment-Scoped Visibility**:
   - Meetings, Decisions, Action Items, and Collective Board Tasks are restricted to `Admin`, the creator (`ownerId`), or users explicitly assigned (`assignedEmails` / `ownerEmail` / `taggedEmails`).
4. **Notification Privacy**:
   - `/notifications` documents are strictly readable and updatable (`read` flag only) by the matching verified `recipientEmail`.
5. **Executive Command Centre Modules**:
   - `/calendarEvents` and `/expenses` are scoped to Admin, owner (`ownerId`), or assigned users (`assignedEmails` / `ownerEmail`).
   - `/departmentPulse` and `/stakeholders` are readable and editable by verified workspace members (`isWorkspaceMember()`), with `ownerId` immutability and creator/Admin delete guards.
   - Word `.doc`/`.docx` minutes attachments remain local in browser IndexedDB (`ExecutiveMinutes`) keyed by `wordKey`, with only `wordKey` and `wordName` stored in Firestore.
6. **Temporal Integrity & Anti-Shadow Guards**:
   - All `createdAt` / `updatedAt` fields require `request.time`, all documents enforce `keys().hasAll(...) && keys().hasOnly(...)`, and all arrays are size-bounded.
