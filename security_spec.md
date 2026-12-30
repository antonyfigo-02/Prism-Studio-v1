# OmniStudio OS Firestore Security Spec

## Data Invariants
1. Every document in `/projects/{projectId}` belongs strictly to one authenticated, email-verified owner (`ownerId == request.auth.uid`).
2. `projectId` must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
3. No user can read, list, create, update, or delete another user's project.
4. `ownerId` and `createdAt` are immutable after creation.
5. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. No shadow or undocumented fields are permitted on create (`hasAll`/`hasOnly`) or update (`affectedKeys().hasOnly`).
7. All strings enforce explicit `.size()` limits matching `firebase-blueprint.json`.

## Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated `get /projects/proj-1` -> PERMISSION_DENIED
2. Unauthenticated `create /projects/proj-1` -> PERMISSION_DENIED
3. Unverified email `create /projects/proj-1` (`email_verified: false`) -> PERMISSION_DENIED
4. Identity spoof `create` where `ownerId != request.auth.uid` -> PERMISSION_DENIED
5. Poisoned document ID `proj/../../evil` or 200-char ID -> PERMISSION_DENIED
6. Shadow field `create` containing extra `isAdmin: true` -> PERMISSION_DENIED
7. Invalid `studio` enum value `"arbitrary"` -> PERMISSION_DENIED
8. Oversized `name` (121+ chars) or empty `name` -> PERMISSION_DENIED
9. Forged client `createdAt` timestamp != `request.time` -> PERMISSION_DENIED
10. Cross-user `list /projects` without `where('ownerId', '==', uid)` -> PERMISSION_DENIED
11. `update` modifying immutable `ownerId` or `createdAt` -> PERMISSION_DENIED
12. `update` with poisoned `summary` (500 chars) or extra ghost field -> PERMISSION_DENIED
