import React, { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusChip } from '../../components/StatusChip';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import { ConfirmModal } from '../../components/ConfirmModal';
import { CustomRoleBaseWorkspace, RoleAssignment, RoleDefinition } from '../../types';
import { AssignableProfile } from '../../services/adminService';
import { dataService } from '../../services/dataService';

type RolesTab = 'definitions' | 'assignments';

const CUSTOM_WORKSPACE_OPTIONS: Array<{ value: CustomRoleBaseWorkspace; label: string }> = [
  { value: 'student', label: 'Student' },
  { value: 'organizer', label: 'Club Organizer' },
  { value: 'committee', label: 'Committee Member' },
  { value: 'coordinator', label: 'Lecturer Coordinator' },
  { value: 'authority', label: 'Higher Authority' },
  { value: 'verification', label: 'External Verification Staff' },
];

export const RolesPermissions: React.FC = () => {
  const [activeTab, setActiveTab] = useState<RolesTab>('definitions');
  const [definitions, setDefinitions] = useState<RoleDefinition[]>([]);
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [profiles, setProfiles] = useState<AssignableProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [showCreateRoleModal, setShowCreateRoleModal] = useState(false);
  const [editingDef, setEditingDef] = useState<RoleDefinition | null>(null);
  const [toggleDefTarget, setToggleDefTarget] = useState<RoleDefinition | null>(null);
  const [deleteDefTarget, setDeleteDefTarget] = useState<RoleDefinition | null>(null);

  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [newRoleWorkspace, setNewRoleWorkspace] = useState<CustomRoleBaseWorkspace>('coordinator');
  const [newRoleActive, setNewRoleActive] = useState(true);

  const [editDefName, setEditDefName] = useState('');
  const [editDefDescription, setEditDefDescription] = useState('');
  const [editDefActive, setEditDefActive] = useState(true);

  const [showGrantModal, setShowGrantModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<RoleAssignment | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<RoleAssignment | null>(null);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRoleDefId, setSelectedRoleDefId] = useState('');
  const [grantScope, setGrantScope] = useState('');

  const [editAssignRoleDefId, setEditAssignRoleDefId] = useState('');
  const [editAssignScope, setEditAssignScope] = useState('');
  const [editAssignStatus, setEditAssignStatus] = useState<RoleAssignment['status']>('Active');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [defs, list, profs] = await Promise.all([
        dataService.getRoleDefinitions(),
        dataService.getRoleAssignments(),
        dataService.getAssignableProfiles(),
      ]);
      setDefinitions(defs);
      setAssignments(list);
      setProfiles(profs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const definitionById = useMemo(() => {
    const map = new Map<string, RoleDefinition>();
    for (const d of definitions) map.set(d.id, d);
    return map;
  }, [definitions]);

  const activeDefinitions = useMemo(
    () => definitions.filter((d) => d.is_active),
    [definitions]
  );

  const assignedProfileCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of definitions) {
      if (d.is_system) {
        counts.set(
          d.id,
          profiles.filter((p) => !p.custom_role_id && p.role === d.base_workspace).length
        );
      } else {
        counts.set(
          d.id,
          profiles.filter((p) => p.custom_role_id === d.id).length
        );
      }
    }
    return counts;
  }, [definitions, profiles]);

  const assignedRecordCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of assignments) {
      if (a.role_definition_id) {
        counts.set(a.role_definition_id, (counts.get(a.role_definition_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [assignments]);

  const openCreateRoleModal = () => {
    setNewRoleName('');
    setNewRoleDescription('');
    setNewRoleWorkspace('coordinator');
    setNewRoleActive(true);
    setShowCreateRoleModal(true);
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await dataService.createRoleDefinition({
        name: newRoleName,
        description: newRoleDescription,
        base_workspace: newRoleWorkspace,
        is_active: newRoleActive,
      });
      if (res.error) {
        setFeedback({ tone: 'error', text: res.error });
        return;
      }
      setShowCreateRoleModal(false);
      setFeedback({ tone: 'success', text: `Created custom role "${res.role?.name}".` });
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const openEditDefinitionModal = (def: RoleDefinition) => {
    if (def.is_system) return;
    setEditingDef(def);
    setEditDefName(def.name);
    setEditDefDescription(def.description);
    setEditDefActive(def.is_active);
  };

  const handleSaveDefinition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDef) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await dataService.updateRoleDefinition(editingDef.id, {
        name: editDefName,
        description: editDefDescription,
        is_active: editDefActive,
      });
      if (res.error) {
        setFeedback({ tone: 'error', text: res.error });
        return;
      }
      setEditingDef(null);
      setFeedback({ tone: 'success', text: `Updated custom role "${res.role?.name}".` });
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggleDefinition = async () => {
    if (!toggleDefTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const nextActive = !toggleDefTarget.is_active;
      const res = await dataService.updateRoleDefinition(toggleDefTarget.id, {
        is_active: nextActive,
      });
      if (res.error) {
        setFeedback({ tone: 'error', text: res.error });
      } else {
        setFeedback({
          tone: 'success',
          text: nextActive
            ? `Activated custom role "${toggleDefTarget.name}".`
            : `Deactivated custom role "${toggleDefTarget.name}". Assigned users are now blocked from access.`,
        });
        await loadAll();
      }
    } finally {
      setToggleDefTarget(null);
      setSaving(false);
    }
  };

  const handleConfirmDeleteDefinition = async () => {
    if (!deleteDefTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await dataService.deleteRoleDefinition(deleteDefTarget.id);
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error || 'Could not delete custom role.' });
      } else {
        setFeedback({ tone: 'success', text: `Deleted custom role "${deleteDefTarget.name}".` });
        await loadAll();
      }
    } finally {
      setDeleteDefTarget(null);
      setSaving(false);
    }
  };

  const openGrantModal = () => {
    setSelectedUserId(profiles[0]?.id ?? '');
    setSelectedRoleDefId(activeDefinitions[0]?.id ?? '');
    setGrantScope('');
    setShowGrantModal(true);
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !selectedRoleDefId || !grantScope.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await dataService.assignRole({
        user_id: selectedUserId,
        role_definition_id: selectedRoleDefId,
        scope: grantScope,
      });
      if (res.error) {
        setFeedback({ tone: 'error', text: res.error });
        return;
      }
      setShowGrantModal(false);
      setFeedback({
        tone: 'success',
        text: `Assigned "${res.assignment?.role}" to ${res.assignment?.name}.`,
      });
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const openEditAssignmentModal = (item: RoleAssignment) => {
    setEditingAssignment(item);
    setEditAssignRoleDefId(item.role_definition_id || '');
    setEditAssignScope(item.scope);
    setEditAssignStatus(item.status);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssignment) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await dataService.updateRoleAssignment(editingAssignment.id, {
        role_definition_id: editAssignRoleDefId || undefined,
        scope: editAssignScope,
        status: editAssignStatus,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error || 'Could not update role assignment.' });
        return;
      }
      setEditingAssignment(null);
      setFeedback({
        tone: 'success',
        text: `Updated role assignment for ${editingAssignment.name}.`,
      });
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await dataService.revokeRole(revokeTarget.id);
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error || 'Could not revoke role assignment.' });
      } else {
        setFeedback({
          tone: 'success',
          text: `Revoked "${revokeTarget.role}" from ${revokeTarget.name}.`,
        });
        await loadAll();
      }
    } finally {
      setRevokeTarget(null);
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              RBAC Roles &amp; Institutional Scopes
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Manage custom role definitions and assign institutional workspaces to existing user profiles while keeping system roles locked.
            </p>
          </div>
          {activeTab === 'definitions' ? (
            <button
              type="button"
              onClick={openCreateRoleModal}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_moderator
              </span>
              <span>Create Custom Role</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={profiles.length === 0 || activeDefinitions.length === 0}
              onClick={openGrantModal}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                person_add
              </span>
              <span>Assign Role</span>
            </button>
          )}
        </header>

        {feedback && (
          <div
            role="status"
            className={`p-md rounded border flex items-center justify-between gap-md font-body text-body-md ${
              feedback.tone === 'error'
                ? 'bg-light-error-container/40 border-light-error text-light-on-error-container'
                : 'bg-success-container/30 border-success text-on-success-container'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="bg-transparent border-0 text-current cursor-pointer p-0 flex items-center"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Roles and permissions sections"
          className="flex flex-wrap gap-xs border-b border-light-outline-variant pb-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'definitions'}
            onClick={() => setActiveTab('definitions')}
            className={`px-md py-xs rounded font-label text-label-md font-semibold border cursor-pointer transition-colors ${
              activeTab === 'definitions'
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-outline'
            }`}
          >
            Role Definitions ({definitions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assignments'}
            onClick={() => setActiveTab('assignments')}
            className={`px-md py-xs rounded font-label text-label-md font-semibold border cursor-pointer transition-colors ${
              activeTab === 'assignments'
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-outline'
            }`}
          >
            Role Assignments ({assignments.length})
          </button>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : activeTab === 'definitions' ? (
          <section
            role="tabpanel"
            aria-label="Role Definitions"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/50 text-light-on-surface-variant font-label text-label-sm">
                    <th className="px-md py-md">Role Name</th>
                    <th className="px-md py-md">Description</th>
                    <th className="px-md py-md">Base Workspace</th>
                    <th className="px-md py-md">Users</th>
                    <th className="px-md py-md">Status</th>
                    <th className="px-md py-md text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {definitions.map((def) => {
                    const userCount = assignedProfileCounts.get(def.id) ?? 0;
                    const refCount = assignedRecordCounts.get(def.id) ?? 0;
                    const canDelete = !def.is_system && userCount === 0 && refCount === 0;
                    return (
                      <tr key={def.id} className="hover:bg-light-surface-container-low/30">
                        <td className="px-md py-md font-title text-title-md text-light-on-surface font-medium whitespace-nowrap">
                          <div className="inline-flex items-center gap-xs">
                            {def.is_system && (
                              <span
                                className="material-symbols-outlined text-[16px] text-light-on-surface-variant"
                                title="Locked system role"
                                aria-hidden="true"
                              >
                                lock
                              </span>
                            )}
                            <span>{def.name}</span>
                          </div>
                        </td>
                        <td className="px-md py-md font-body text-body-md text-light-on-surface-variant max-w-md">
                          {def.description}
                        </td>
                        <td className="px-md py-md font-mono text-mono-sm text-light-primary capitalize whitespace-nowrap">
                          {def.base_workspace}
                        </td>
                        <td className="px-md py-md font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                          {userCount}
                        </td>
                        <td className="px-md py-md whitespace-nowrap">
                          <StatusChip
                            label={def.is_active ? 'Active' : 'Inactive'}
                            status={def.is_active ? 'Active' : 'Suspended'}
                          />
                        </td>
                        <td className="px-md py-md text-right whitespace-nowrap">
                          {def.is_system ? (
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              Locked
                            </span>
                          ) : (
                            <div className="inline-flex gap-xs">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => openEditDefinitionModal(def)}
                                className="px-sm py-xs rounded border border-light-outline-variant bg-transparent font-label text-label-sm cursor-pointer disabled:opacity-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setToggleDefTarget(def)}
                                className="px-sm py-xs rounded border border-light-outline-variant bg-transparent font-label text-label-sm cursor-pointer disabled:opacity-50"
                              >
                                {def.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                disabled={saving || !canDelete}
                                title={
                                  canDelete
                                    ? 'Delete custom role'
                                    : 'Unassign users and remove assignments before deleting'
                                }
                                onClick={() => setDeleteDefTarget(def)}
                                className="px-sm py-xs rounded bg-light-error-container text-light-on-error-container font-label text-label-sm border-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section
            role="tabpanel"
            aria-label="Role Assignments"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/50 text-light-on-surface-variant font-label text-label-sm">
                    <th className="px-md py-md">Assignee</th>
                    <th className="px-md py-md">ID / Account</th>
                    <th className="px-md py-md">Role</th>
                    <th className="px-md py-md">Scope</th>
                    <th className="px-md py-md">Status</th>
                    <th className="px-md py-md text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {assignments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-md py-xl text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        No role assignments found.
                      </td>
                    </tr>
                  ) : (
                    assignments.map((item) => {
                      const def = item.role_definition_id
                        ? definitionById.get(item.role_definition_id)
                        : undefined;
                      return (
                        <tr key={item.id} className="hover:bg-light-surface-container-low/30">
                          <td className="px-md py-md font-title text-title-md text-light-on-surface font-medium">
                            {item.name}
                          </td>
                          <td className="px-md py-md">
                            <div className="font-mono text-mono-sm text-light-on-surface-variant">
                              {item.identifier}
                            </div>
                            {item.email && (
                              <div className="font-body text-label-sm text-light-on-surface-variant">
                                {item.email}
                              </div>
                            )}
                          </td>
                          <td className="px-md py-md">
                            <div className="font-label text-label-md font-semibold text-light-primary">
                              {item.role}
                            </div>
                            {def && (
                              <div className="font-mono text-label-sm text-light-on-surface-variant capitalize">
                                {def.base_workspace}
                                {!def.is_active ? ' · inactive' : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-md py-md font-body text-body-md text-light-on-surface-variant">
                            {item.scope}
                          </td>
                          <td className="px-md py-md">
                            <StatusChip label={item.status} status={item.status} />
                          </td>
                          <td className="px-md py-md text-right whitespace-nowrap">
                            <div className="inline-flex gap-xs">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => openEditAssignmentModal(item)}
                                className="px-sm py-xs rounded border border-light-outline-variant bg-transparent font-label text-label-sm cursor-pointer disabled:opacity-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setRevokeTarget(item)}
                                className="px-sm py-xs rounded bg-light-error-container text-light-on-error-container font-label text-label-sm border-0 cursor-pointer disabled:opacity-50"
                              >
                                Revoke
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {showCreateRoleModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-md">
            <form
              onSubmit={handleCreateRole}
              className="bg-light-surface-container-lowest rounded-lg max-w-md w-full p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm font-semibold m-0">
                Create Custom Role
              </h2>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Role Name</span>
                <input
                  type="text"
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g., Faculty Sports Advisor"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Description</span>
                <textarea
                  rows={3}
                  required
                  value={newRoleDescription}
                  onChange={(e) => setNewRoleDescription(e.target.value)}
                  placeholder="Describe what this role is responsible for."
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest resize-y"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Base Workspace</span>
                <select
                  value={newRoleWorkspace}
                  onChange={(e) => setNewRoleWorkspace(e.target.value as CustomRoleBaseWorkspace)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                >
                  {CUSTOM_WORKSPACE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Cannot be changed after creation. Admin workspace is not permitted for custom roles.
                </span>
              </label>
              <label className="inline-flex items-center gap-sm font-body text-body-md text-light-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRoleActive}
                  onChange={(e) => setNewRoleActive(e.target.checked)}
                />
                <span>Active immediately</span>
              </label>
              <div className="flex justify-end gap-sm pt-sm">
                <button
                  type="button"
                  onClick={() => setShowCreateRoleModal(false)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  Create Role
                </button>
              </div>
            </form>
          </div>
        )}

        {editingDef && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-md">
            <form
              onSubmit={handleSaveDefinition}
              className="bg-light-surface-container-lowest rounded-lg max-w-md w-full p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm font-semibold m-0">
                Edit Custom Role
              </h2>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Role Name</span>
                <input
                  type="text"
                  required
                  value={editDefName}
                  onChange={(e) => setEditDefName(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Description</span>
                <textarea
                  rows={3}
                  required
                  value={editDefDescription}
                  onChange={(e) => setEditDefDescription(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest resize-y"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Base Workspace (Locked)</span>
                <input
                  type="text"
                  value={editingDef.base_workspace}
                  disabled
                  readOnly
                  className="px-md py-sm rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant capitalize"
                />
              </label>
              <label className="inline-flex items-center gap-sm font-body text-body-md text-light-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={editDefActive}
                  onChange={(e) => setEditDefActive(e.target.checked)}
                />
                <span>Active</span>
              </label>
              {!editDefActive && (
                <p className="font-body text-label-sm text-light-error m-0">
                  Deactivating this role blocks all assigned users from accessing the app with no fallback.
                </p>
              )}
              <div className="flex justify-end gap-sm pt-sm">
                <button
                  type="button"
                  onClick={() => setEditingDef(null)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {showGrantModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-md">
            <form
              onSubmit={handleGrant}
              className="bg-light-surface-container-lowest rounded-lg max-w-md w-full p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm font-semibold m-0">Assign Role</h2>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Existing User</span>
                <select
                  required
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                >
                  <option value="" disabled>
                    Select a user profile
                  </option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} — {p.email} ({p.staff_id || p.student_id || p.role})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Role Definition</span>
                <select
                  required
                  value={selectedRoleDefId}
                  onChange={(e) => setSelectedRoleDefId(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                >
                  <option value="" disabled>
                    Select an active role
                  </option>
                  {activeDefinitions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.base_workspace}{d.is_system ? ' · system' : ' · custom'})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Governance Scope</span>
                <input
                  type="text"
                  required
                  value={grantScope}
                  onChange={(e) => setGrantScope(e.target.value)}
                  placeholder="Faculty, club, or authority seat"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <div className="flex justify-end gap-sm pt-sm">
                <button
                  type="button"
                  onClick={() => setShowGrantModal(false)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !selectedUserId || !selectedRoleDefId}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  Grant Access
                </button>
              </div>
            </form>
          </div>
        )}

        {editingAssignment && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-md">
            <form
              onSubmit={handleSaveAssignment}
              className="bg-light-surface-container-lowest rounded-lg max-w-md w-full p-lg border border-light-outline-variant shadow-xl flex flex-col gap-md"
            >
              <h2 className="font-headline text-headline-sm font-semibold m-0">
                Manage Assignment · {editingAssignment.name}
              </h2>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Assigned Role</span>
                <select
                  value={editAssignRoleDefId}
                  onChange={(e) => setEditAssignRoleDefId(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                >
                  {definitions
                    .filter((d) => d.is_active || d.id === editingAssignment.role_definition_id)
                    .map((d) => (
                      <option key={d.id} value={d.id} disabled={!d.is_active}>
                        {d.name} ({d.base_workspace}{!d.is_active ? ' · inactive' : ''})
                      </option>
                    ))}
                </select>
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Governance Scope</span>
                <input
                  type="text"
                  required
                  value={editAssignScope}
                  onChange={(e) => setEditAssignScope(e.target.value)}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Status</span>
                <select
                  value={editAssignStatus}
                  onChange={(e) =>
                    setEditAssignStatus(e.target.value as RoleAssignment['status'])
                  }
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest"
                >
                  <option value="Active">Active</option>
                  <option value="Officer Permission">Officer Permission</option>
                </select>
              </label>
              <div className="flex justify-end gap-sm pt-sm">
                <button
                  type="button"
                  onClick={() => setEditingAssignment(null)}
                  className="px-md py-xs rounded border border-light-outline-variant bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-md py-xs rounded bg-light-primary text-light-on-primary font-semibold border-0 cursor-pointer disabled:opacity-50"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      <ConfirmModal
        isOpen={!!toggleDefTarget}
        title={
          toggleDefTarget?.is_active ? 'Deactivate Custom Role' : 'Activate Custom Role'
        }
        message={
          toggleDefTarget?.is_active
            ? `Deactivating "${toggleDefTarget.name}" will immediately block access for all users assigned to it, with no fallback to another role.`
            : `Reactivating "${toggleDefTarget?.name}" will restore access to its base workspace (${toggleDefTarget?.base_workspace}).`
        }
        confirmLabel={toggleDefTarget?.is_active ? 'Deactivate Role' : 'Activate Role'}
        isDanger={Boolean(toggleDefTarget?.is_active)}
        onConfirm={handleConfirmToggleDefinition}
        onCancel={() => setToggleDefTarget(null)}
      />

      <ConfirmModal
        isOpen={!!deleteDefTarget}
        title="Delete Custom Role"
        message={`Are you sure you want to permanently delete "${deleteDefTarget?.name}"?`}
        confirmLabel="Yes, Delete Role"
        isDanger={true}
        onConfirm={handleConfirmDeleteDefinition}
        onCancel={() => setDeleteDefTarget(null)}
      />

      <ConfirmModal
        isOpen={!!revokeTarget}
        title="Revoke Role Assignment"
        message={`Are you sure you want to revoke "${revokeTarget?.role}" from ${revokeTarget?.name}? The user's profile role will reset to student.`}
        confirmLabel="Yes, Revoke Role"
        isDanger={true}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </AdminLayout>
  );
};

export default RolesPermissions;
