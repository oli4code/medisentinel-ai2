import React, { useState } from 'react';
import { ShieldCheck, Users, ScrollText, Lock } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { UserRole } from '../../types/medisentinel';
import {
  canManageUsers,
  canViewAuditLogs,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
} from '../../lib/permissions';
import { ALL_DISTRICTS } from '../../lib/rwanda';

type AdminTab = 'users' | 'roles' | 'audit';

export const AdministrationView: React.FC = () => {
  const { currentUser, mode, users, auditLogs, facilities, updateUserRole } = useMediSentinel();
  const [tab, setTab] = useState<AdminTab>('users');

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
          Governance &amp; Security
        </p>
        <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
          Administration
        </h1>
        <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
          Manage authorized personnel, review role-based permissions, and inspect system-wide audit trails.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Authorized Users', value: users.length, icon: Users },
          { label: 'Defined Roles', value: Object.keys(UserRole).length, icon: ShieldCheck },
          { label: 'Audit Entries', value: auditLogs.length, icon: ScrollText },
          {
            label: 'Access Enforcement',
            value: mode === 'firestore' ? 'Server RBAC' : 'Sandbox',
            icon: Lock,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="ms-glass rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-[var(--ms-text-muted)]">{item.label}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[var(--ms-text-primary)] mt-1">
                  {item.value}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Tab Bar */}
      <div className="ms-glass-subtle inline-flex items-center gap-1 p-1 rounded-xl">
        {(
          [
            { id: 'users', label: `Users (${users.length})` },
            { id: 'roles', label: 'Roles & Permissions' },
            { id: 'audit', label: `Audit Logs (${auditLogs.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-cyan-600/20 text-cyan-800 dark:text-cyan-200 border border-cyan-500/35'
                : 'border border-transparent text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          {!canManageUsers(currentUser) && mode === 'firestore' && users.length <= 1 ? (
            <p className="p-8 text-xs text-[var(--ms-text-secondary)]">
              Your account ({currentUser?.email}) holds the{' '}
              <strong className="text-[var(--ms-text-primary)]">
                {currentUser ? ROLE_LABELS[currentUser.role] : ''}
              </strong>{' '}
              role. Super Admin access is required to manage other users.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                  <tr>
                    <th className="py-3 px-4 font-semibold">User</th>
                    <th className="py-3 px-4 font-semibold">Role</th>
                    <th className="py-3 px-4 font-semibold">Assigned District</th>
                    <th className="py-3 px-4 font-semibold">Assigned Facility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-500/5">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--ms-text-primary)]">{u.displayName}</div>
                        <div className="text-[var(--ms-text-muted)]">{u.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        {canManageUsers(currentUser) ? (
                          <select
                            value={u.role}
                            onChange={(e) =>
                              updateUserRole(
                                u.uid,
                                e.target.value as UserRole,
                                u.assignedProvince,
                                u.assignedDistrict,
                                u.assignedFacilityId
                              )
                            }
                            className="ms-input px-2.5 py-1.5 rounded-lg text-xs"
                          >
                            {Object.values(UserRole).map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[var(--ms-text-primary)]">{ROLE_LABELS[u.role]}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {canManageUsers(currentUser) ? (
                          <select
                            value={u.assignedDistrict || ''}
                            onChange={(e) =>
                              updateUserRole(
                                u.uid,
                                u.role,
                                u.assignedProvince,
                                e.target.value,
                                u.assignedFacilityId
                              )
                            }
                            className="ms-input px-2.5 py-1.5 rounded-lg text-xs"
                          >
                            <option value="">All Districts</option>
                            {ALL_DISTRICTS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[var(--ms-text-secondary)]">
                            {u.assignedDistrict || 'National'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {canManageUsers(currentUser) ? (
                          <select
                            value={u.assignedFacilityId || ''}
                            onChange={(e) =>
                              updateUserRole(
                                u.uid,
                                u.role,
                                u.assignedProvince,
                                u.assignedDistrict,
                                e.target.value
                              )
                            }
                            className="ms-input px-2.5 py-1.5 rounded-lg text-xs max-w-[220px]"
                          >
                            <option value="">None</option>
                            {facilities.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[var(--ms-text-secondary)]">
                            {facilities.find((f) => f.id === u.assignedFacilityId)?.name || '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Object.values(UserRole).map((role) => (
            <div key={role} className="ms-glass rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">{ROLE_LABELS[role]}</h2>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
                  {role}
                </span>
              </div>
              <p className="text-xs text-[var(--ms-text-secondary)] leading-relaxed">
                {ROLE_DESCRIPTIONS[role]}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          {!canViewAuditLogs(currentUser) ? (
            <p className="p-8 text-xs text-[var(--ms-text-secondary)]">
              Audit logs are restricted to National Admin and Super Admin roles.
            </p>
          ) : auditLogs.length === 0 ? (
            <p className="p-8 text-xs text-[var(--ms-text-muted)] text-center">
              No audit entries recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Action</th>
                    <th className="py-3 px-4 font-semibold">Entity</th>
                    <th className="py-3 px-4 font-semibold">Details</th>
                    <th className="py-3 px-4 font-semibold">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                  {auditLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-500/5">
                      <td className="py-2.5 px-4 font-mono text-[var(--ms-text-muted)] tabular-nums whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                        {l.action}
                      </td>
                      <td className="py-2.5 px-4 text-[var(--ms-text-primary)] whitespace-nowrap">
                        {l.entityName || l.entityType}
                      </td>
                      <td className="py-2.5 px-4 text-[var(--ms-text-secondary)] max-w-md">
                        {l.details}
                      </td>
                      <td className="py-2.5 px-4 text-[var(--ms-text-secondary)] whitespace-nowrap">
                        {l.actorName} ({l.actorRole})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
