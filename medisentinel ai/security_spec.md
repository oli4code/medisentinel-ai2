# MediSentinel 1.0 — Security Specification (Payload-First TDD)

## 1. Data Invariants

1. **Identity & Privilege Integrity**: Users cannot self-assign privileged roles (`SUPER_ADMIN`, `NATIONAL_ADMIN`, `DISTRICT_ADMIN`, `FACILITY_MANAGER`) on registration. Only a verified bootstrapped Super Admin (`ol1vierunitrix@gmail.com`, `email_verified == true`) or existing `SUPER_ADMIN` can modify user roles.
2. **PII Isolation**: User profile documents (`/users/{userId}`) containing `email` are readable only by the document owner or `SUPER_ADMIN` / `NATIONAL_ADMIN`. `list` queries on `/users` require `SUPER_ADMIN` or `NATIONAL_ADMIN`.
3. **Immutable Auditability**: `/inventoryTransactions`, `/recommendationApprovals`, and `/auditLogs` are append-only ledgers. Updates are permanently forbidden. Deletions are forbidden except by `SUPER_ADMIN` when removing explicitly tagged simulated data (`isSimulated == true`).
4. **Threshold & Stock Validity**: Inventory records cannot store negative quantities (`quantity >= 0`), and `criticalThreshold <= minThreshold <= maxThreshold`.
5. **Recommendation Governance**: Once a redistribution recommendation reaches a terminal state (`COMPLETED` or `REJECTED`), non-admin users cannot mutate or revert it.
6. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(id)` matching `^[a-zA-Z0-9_\-]+$` with max length 128.
7. **Shadow Field Rejection**: Every `create` enforces `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` enforces `affectedKeys().hasOnly(...)` inside named action branches wrapped by `isValid[Entity](incoming())`.
8. **Scoped Authorization**:
   - `VIEWER`: read-only access to operational data (`facilities`, `medicines`, `inventory`, `alerts`, `recommendations`, `reports`).
   - `FACILITY_MANAGER`: manage inventory records & log transactions for their assigned facility.
   - `DISTRICT_ADMIN`: manage facilities & inventory within their assigned district and resolve district alerts.
   - `NATIONAL_ADMIN`: manage national records, approve/reject/complete redistribution recommendations, generate reports, view audit logs & users.
   - `SUPER_ADMIN`: full platform management including role assignment and simulated data removal.

## 2. The "Dirty Dozen" Attack Payloads

1. **Role Escalation on Signup**: New user writes `/users/{uid}` with `{ role: "SUPER_ADMIN" }` -> `PERMISSION_DENIED`.
2. **Unverified Admin Spoof**: Token with `email: "ol1vierunitrix@gmail.com"` and `email_verified: false` attempts facility delete -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: `VIEWER` attempts `get /users/other_uid` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Writer sends `facilities/{id}` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Writer targets `facilities/` with 200-char ID or invalid chars `../../hack` -> `PERMISSION_DENIED`.
6. **Negative Inventory Quantity**: Facility manager writes `inventory/{id}` with `quantity: -50` -> `PERMISSION_DENIED`.
7. **Broken Threshold Order**: Writer submits `criticalThreshold: 200, minThreshold: 100, maxThreshold: 50` -> `PERMISSION_DENIED`.
8. **Audit Log Tampering**: User attempts `update /auditLogs/{id}` to erase action details -> `PERMISSION_DENIED`.
9. **Transaction Forgery**: User writes `inventoryTransactions/{id}` with `performedBy: "someone-else-uid"` -> `PERMISSION_DENIED`.
10. **Terminal Recommendation Reopen**: National admin attempts to revert `status: "COMPLETED"` back to `status: "PENDING"` -> `PERMISSION_DENIED`.
11. **Viewer Mutation Attempt**: `VIEWER` attempts `create /facilities/new_id` -> `PERMISSION_DENIED`.
12. **Real-Record Deletion via Demo Cleanup**: Non-super-admin attempts `delete /facilities/{id}` where `isSimulated: false` -> `PERMISSION_DENIED`.
