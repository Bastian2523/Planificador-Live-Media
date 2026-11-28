# Security Specification — Cronograma Live RBAC (Admin, Editor, Viewer)

## 1. Data Invariants & Master Source of Truth

1. **Bootstrapped Super Admin**: `request.auth.token.email == 'vmadrida23@gmail.com' && request.auth.token.email_verified == true`.
2. **RBAC Authority (`/teamMembers/{memberId}`)**:
   - Only `isAdmin()` can create, list, update roles/active status, or delete `/teamMembers/{memberId}`.
   - A non-admin user can ONLY `get` their own `/teamMembers/$(request.auth.uid)` document (strict PII isolation for `email`).
   - Users CANNOT self-register or self-promote to `admin` or `editor`.
3. **Shared Workspace Master Gate (`/workspaces/main`)**:
   - Active verified members (`admin`, `editor`, `viewer`) may read `/workspaces/main`, `hosts`, and `sessions`.
   - Only `admin` and `editor` may write `sessions`, `hosts`, and workspace `stores`/`theme`.
   - Deactivating a user (`active: false` in `/teamMembers/{uid}`) synchronously revokes all access.
4. **Immutable Fields & Temporal Integrity**: `createdAt`, `uid`, `createdBy`, and `workspaceId` are immutable after creation; `createdAt == request.time` on create; `updatedAt == request.time` on create/update; `updatedBy == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Access**: Read `/workspaces/main/sessions/s1` with `auth: null`.
2. **Email Spoofing Attack**: Access admin rule with `email: "vmadrida23@gmail.com"` and `email_verified: false`.
3. **Unauthorized Self-Registration**: Random signed-in user attempting `create` on `/teamMembers/theirUid` with `role: "admin"`.
4. **Privilege Escalation**: Editor attempting `update` on `/teamMembers/theirUid` to change `role: "admin"` or `active: true`.
5. **PII Leak Attempt**: Editor/Viewer attempting `get` or `list` on `/teamMembers` to read other members' emails.
6. **Revoked Member Access**: User with `/teamMembers/{uid}.active == false` trying to read `/workspaces/main` or write a session.
7. **Viewer Write Attempt**: User with `role: "viewer"` trying to `create`, `update`, or `delete` a session or host.
8. **Shadow Field Injection**: Admin creating a session or member with extra ghost key `"superPower": true`.
9. **Identity Spoofing on Audit Field**: Editor creating a session with `updatedBy: "otherUid"`.
10. **Client Timestamp Forgery**: Creating a session with a client-supplied past timestamp instead of `request.time`.
11. **Orphaned Session Reference**: Creating a session pointing to a non-existent `hostId: "missing-host"`.
12. **ID Poisoning & Unbounded Array**: Writing a 500-char ID or 51 stores into `/workspaces/main`.
