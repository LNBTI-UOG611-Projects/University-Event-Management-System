import { supabase } from '../supabaseClient';
import { emitNotice, nowStamp } from '../utils/governance';
import {
  NotificationItem,
  ProposalItem,
  OfficialClubRecord,
  RoleAssignment,
  PaymentMerchant,
  QRScannerDevice,
  AuditLog,
  StudentRosterEntry,
  SystemConfigSettings,
  SupportRequestItem,
} from '../types';
import {
  DEFAULT_SYSTEM_CONFIG,
  ensureSupabase,
  recordDbResult,
  emitChange,
  cachedRead,
  invalidateCache,
  normalizeSectionRoute,
  TRACKED_SECTION_PREFIXES,
} from './core';

export const adminService = {
  // --- NOTIFICATIONS ---
  async getNotifications(userId?: string): Promise<NotificationItem[]> {
    if (!ensureSupabase('getNotifications')) return [];
    const list = await cachedRead<NotificationItem[]>('notifications:raw', ['notifications'], async () => {
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getNotifications') && data) {
          return data as NotificationItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getNotifications exception');
      }
      return [];
    });

    if (userId) {
      return list.filter((n) => !n.user_id || n.user_id === userId);
    }
    return list;
  },

  async markNotificationRead(id: string): Promise<boolean> {
    if (!ensureSupabase('markNotificationRead')) return false;
    try {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
      const ok = recordDbResult(error, 'markNotificationRead');
      if (ok) emitChange('notifications');
      return ok;
    } catch (e) {
      recordDbResult(e, 'markNotificationRead exception');
      return false;
    }
  },

  async markAllNotificationsRead(userId?: string): Promise<boolean> {
    if (!ensureSupabase('markAllNotificationsRead')) return false;
    const items = await adminService.getNotifications(userId);
    const ids = items.filter((n) => !n.read).map((n) => n.id);
    if (ids.length === 0) return true;

    try {
      const { error } = await supabase.from('notifications').update({ read: true }).in('id', ids);
      const ok = recordDbResult(error, 'markAllNotificationsRead');
      if (ok) emitChange('notifications');
      return ok;
    } catch (e) {
      recordDbResult(e, 'markAllNotificationsRead exception');
      return false;
    }
  },

  async markNotificationsReadForRoute(pathname: string, userId?: string): Promise<number> {
    const normalizedPath = normalizeSectionRoute(pathname);
    const matchedSection = TRACKED_SECTION_PREFIXES.find(
      (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)
    );
    if (!matchedSection || !ensureSupabase('markNotificationsReadForRoute')) return 0;

    const current = await adminService.getNotifications(userId);
    const toMark = current.filter((n) => {
      if (n.read || !n.link) return false;
      const linkPath = normalizeSectionRoute(n.link);
      return linkPath === matchedSection || linkPath.startsWith(`${matchedSection}/`);
    });

    if (toMark.length === 0) return 0;

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .in('id', toMark.map((n) => n.id));
      recordDbResult(error, 'markNotificationsReadForRoute');
    } catch (e) {
      recordDbResult(e, 'markNotificationsReadForRoute exception');
    }

    emitChange('notifications');
    return toMark.length;
  },

  async addNotification(notif: Omit<NotificationItem, 'id'>): Promise<NotificationItem> {
    const newNotif: NotificationItem = {
      ...notif,
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    if (ensureSupabase('addNotification')) {
      try {
        const { error } = await supabase.from('notifications').insert([newNotif]);
        recordDbResult(error, 'addNotification');
      } catch (e) {
        recordDbResult(e, 'addNotification exception');
      }
    }
    emitNotice({ ...notif, userId: notif.user_id });
    emitChange('notifications');
    return newNotif;
  },

  /**
   * Fan-out a governance notification to all officers and committee members
   * of the submitting club using live Supabase profiles.
   */
  async notifyClubMembers(
    proposal: ProposalItem,
    notice: { title: string; description: string; type: NotificationItem['type']; icon: string; link?: string }
  ): Promise<void> {
    if (!ensureSupabase('notifyClubMembers')) return;
    const userIds = new Set<string>();

    try {
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, club_id, club_name, role')
        .in('role', ['organizer', 'committee']);

      if (recordDbResult(error, 'notifyClubMembers profiles') && profiles) {
        const targetClubId = (proposal.club_id || '').toLowerCase();
        const targetClubName = (proposal.club_name || '').toLowerCase();
        for (const row of profiles as Array<{ id: string; club_id?: string; club_name?: string }>) {
          const cid = (row.club_id || '').toLowerCase();
          const cname = (row.club_name || '').toLowerCase();
          if (
            (targetClubId && cid === targetClubId) ||
            (targetClubName && cname && cname === targetClubName)
          ) {
            userIds.add(row.id);
          }
        }
      }
    } catch (e) {
      recordDbResult(e, 'notifyClubMembers exception');
    }

    if (userIds.size === 0) {
      // Broadcast club-scoped notice (user_id undefined) if no profile matched club_id yet
      await adminService.addNotification({
        title: notice.title,
        description: `${proposal.code} · ${notice.description}`,
        timestamp: nowStamp(),
        read: false,
        type: notice.type,
        icon: notice.icon,
        link: notice.link,
      });
      return;
    }

    for (const uid of userIds) {
      await adminService.addNotification({
        title: notice.title,
        description: `${proposal.code} · ${notice.description}`,
        timestamp: nowStamp(),
        read: false,
        type: notice.type,
        icon: notice.icon,
        user_id: uid,
        link: notice.link,
      });
    }
  },

  /**
   * Fan-out a targeted notification to live Supabase profiles holding one of the specified roles.
   * Optionally narrows by club (for organizers/committee) or department (for routed authority seats).
   */
  async notifyRoles(
    roles: string[],
    notice: { title: string; description: string; type: NotificationItem['type']; icon: string; link?: string },
    opts?: { clubId?: string; clubName?: string; departments?: string[] }
  ): Promise<void> {
    if (!ensureSupabase('notifyRoles') || roles.length === 0) return;

    try {
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, role, club_id, club_name, department')
        .in('role', roles);

      if (!recordDbResult(error, 'notifyRoles profiles') || !profiles || profiles.length === 0) {
        return;
      }

      type ProfileRow = {
        id: string;
        role?: string;
        club_id?: string;
        club_name?: string;
        department?: string;
      };
      const rows = profiles as ProfileRow[];
      let targets = rows;

      if (opts?.clubId || opts?.clubName) {
        const targetClubId = (opts.clubId || '').toLowerCase();
        const targetClubName = (opts.clubName || '').toLowerCase();
        const clubMatched = rows.filter((row) => {
          const cid = (row.club_id || '').toLowerCase();
          const cname = (row.club_name || '').toLowerCase();
          return (
            (targetClubId && cid === targetClubId) ||
            (targetClubName && cname && cname === targetClubName)
          );
        });
        if (clubMatched.length > 0) targets = clubMatched;
      }

      if (opts?.departments && opts.departments.length > 0) {
        const seats = opts.departments.map((d) => d.toLowerCase());
        const deptMatched = targets.filter((row) => {
          const dept = (row.department || '').toLowerCase();
          if (!dept) return false;
          return seats.some((s) => s.includes(dept) || dept.includes(s));
        });
        if (deptMatched.length > 0) targets = deptMatched;
      }

      const uniqueIds = new Set(targets.map((r) => r.id).filter(Boolean));
      for (const uid of uniqueIds) {
        await adminService.addNotification({
          title: notice.title,
          description: notice.description,
          timestamp: nowStamp(),
          read: false,
          type: notice.type,
          icon: notice.icon,
          user_id: uid,
          link: notice.link,
        });
      }
    } catch (e) {
      recordDbResult(e, 'notifyRoles exception');
    }
  },

  // --- CENTRAL ADMIN OPERATIONS (SUPABASE ONLY) ---
  async getOfficialClubs(): Promise<OfficialClubRecord[]> {
    if (!ensureSupabase('getOfficialClubs')) return [];
    return cachedRead('admin:official_clubs', ['admin'], async () => {
      try {
        const { data, error } = await supabase.from('official_clubs').select('*');
        if (recordDbResult(error, 'getOfficialClubs') && data) {
          return data as OfficialClubRecord[];
        }
      } catch (e) {
        recordDbResult(e, 'getOfficialClubs exception');
      }
      return [];
    });
  },

  async activateOfficialClub(id: string): Promise<boolean> {
    if (!ensureSupabase('activateOfficialClub')) return false;
    try {
      const { error } = await supabase
        .from('official_clubs')
        .update({ status: 'Active', committee_status: '5/5 Verified' })
        .eq('id', id);
      const ok = recordDbResult(error, 'activateOfficialClub');
      if (ok) emitChange('admin');
      return ok;
    } catch (e) {
      recordDbResult(e, 'activateOfficialClub exception');
      return false;
    }
  },

  async updateOfficialClub(id: string, updates: Partial<OfficialClubRecord>): Promise<boolean> {
    if (!ensureSupabase('updateOfficialClub')) return false;
    try {
      const { error } = await supabase.from('official_clubs').update(updates).eq('id', id);
      const ok = recordDbResult(error, 'updateOfficialClub');
      if (ok) emitChange('admin');
      return ok;
    } catch (e) {
      recordDbResult(e, 'updateOfficialClub exception');
      return false;
    }
  },

  async registerOfficialClub(record: Omit<OfficialClubRecord, 'id'>): Promise<OfficialClubRecord> {
    const newRecord: OfficialClubRecord = {
      ...record,
      id: `rec-${Date.now()}`,
    };
    if (ensureSupabase('registerOfficialClub')) {
      try {
        const { error } = await supabase.from('official_clubs').insert([newRecord]);
        recordDbResult(error, 'registerOfficialClub');
      } catch (e) {
        recordDbResult(e, 'registerOfficialClub exception');
      }
    }
    emitChange('admin');
    return newRecord;
  },

  async getRoleAssignments(): Promise<RoleAssignment[]> {
    if (!ensureSupabase('getRoleAssignments')) return [];
    return cachedRead('admin:roles', ['admin'], async () => {
      try {
        const { data, error } = await supabase.from('role_assignments').select('*');
        if (recordDbResult(error, 'getRoleAssignments') && data) {
          return data as RoleAssignment[];
        }
      } catch (e) {
        recordDbResult(e, 'getRoleAssignments exception');
      }
      return [];
    });
  },

  async revokeRole(id: string): Promise<boolean> {
    if (!ensureSupabase('revokeRole')) return false;
    try {
      const { error } = await supabase.from('role_assignments').delete().eq('id', id);
      const ok = recordDbResult(error, 'revokeRole');
      if (ok) emitChange('admin');
      return ok;
    } catch (e) {
      recordDbResult(e, 'revokeRole exception');
      return false;
    }
  },

  async assignRole(assignment: Omit<RoleAssignment, 'id'>): Promise<RoleAssignment> {
    const newRole: RoleAssignment = {
      ...assignment,
      id: `role-${Date.now()}`,
    };
    if (ensureSupabase('assignRole')) {
      try {
        const { error } = await supabase.from('role_assignments').insert([newRole]);
        recordDbResult(error, 'assignRole');
      } catch (e) {
        recordDbResult(e, 'assignRole exception');
      }
    }
    emitChange('admin');
    return newRole;
  },

  async updateRoleAssignment(id: string, updates: Partial<RoleAssignment>): Promise<boolean> {
    if (!ensureSupabase('updateRoleAssignment')) return false;
    try {
      const { error } = await supabase.from('role_assignments').update(updates).eq('id', id);
      const ok = recordDbResult(error, 'updateRoleAssignment');
      if (ok) emitChange('admin');
      return ok;
    } catch (e) {
      recordDbResult(e, 'updateRoleAssignment exception');
      return false;
    }
  },

  async getPaymentMerchants(): Promise<PaymentMerchant[]> {
    if (!ensureSupabase('getPaymentMerchants')) return [];
    return cachedRead('admin:merchants', ['admin'], async () => {
      try {
        const { data, error } = await supabase.from('payment_merchants').select('*');
        if (recordDbResult(error, 'getPaymentMerchants') && data) {
          return data as PaymentMerchant[];
        }
      } catch (e) {
        recordDbResult(e, 'getPaymentMerchants exception');
      }
      return [];
    });
  },

  async createPaymentMerchant(merchant: Omit<PaymentMerchant, 'id'>): Promise<PaymentMerchant> {
    const created: PaymentMerchant = { ...merchant, id: `mer-${Date.now()}` };
    if (ensureSupabase('createPaymentMerchant')) {
      try {
        const { error } = await supabase.from('payment_merchants').insert([created]);
        recordDbResult(error, 'createPaymentMerchant');
      } catch (e) {
        recordDbResult(e, 'createPaymentMerchant exception');
      }
    }
    emitChange('admin');
    return created;
  },

  async toggleMerchantStatus(id: string): Promise<boolean> {
    if (!ensureSupabase('toggleMerchantStatus')) return false;
    try {
      const { data: current } = await supabase
        .from('payment_merchants')
        .select('status')
        .eq('id', id)
        .maybeSingle();
      const nextStatus = current?.status === 'Active' ? 'Suspended' : 'Active';
      const { error } = await supabase
        .from('payment_merchants')
        .update({ status: nextStatus })
        .eq('id', id);
      const ok = recordDbResult(error, 'toggleMerchantStatus');
      if (ok) emitChange('admin');
      return ok;
    } catch (e) {
      recordDbResult(e, 'toggleMerchantStatus exception');
      return false;
    }
  },

  async getQRDevices(): Promise<QRScannerDevice[]> {
    if (!ensureSupabase('getQRDevices')) return [];
    return cachedRead('admin:qr_devices', ['admin'], async () => {
      try {
        const { data, error } = await supabase.from('qr_devices').select('*');
        if (recordDbResult(error, 'getQRDevices') && data) {
          return data as QRScannerDevice[];
        }
      } catch (e) {
        recordDbResult(e, 'getQRDevices exception');
      }
      return [];
    });
  },

  async revokeQRDevice(id: string): Promise<boolean> {
    if (!ensureSupabase('revokeQRDevice')) return false;
    try {
      const { error } = await supabase.from('qr_devices').update({ status: 'Revoked' }).eq('id', id);
      const ok = recordDbResult(error, 'revokeQRDevice');
      if (ok) emitChange('admin');
      return ok;
    } catch (e) {
      recordDbResult(e, 'revokeQRDevice exception');
      return false;
    }
  },

  async pairQRDevice(device: Omit<QRScannerDevice, 'id'>): Promise<QRScannerDevice> {
    const newDev: QRScannerDevice = {
      ...device,
      id: `dev-${Date.now()}`,
    };
    if (ensureSupabase('pairQRDevice')) {
      try {
        const { error } = await supabase.from('qr_devices').insert([newDev]);
        recordDbResult(error, 'pairQRDevice');
      } catch (e) {
        recordDbResult(e, 'pairQRDevice exception');
      }
    }
    emitChange('admin');
    return newDev;
  },

  async getAuditLogs(): Promise<AuditLog[]> {
    if (!ensureSupabase('getAuditLogs')) return [];
    return cachedRead('admin:audit_logs', ['admin'], async () => {
      try {
        const { data, error } = await supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getAuditLogs') && data) {
          return data as AuditLog[];
        }
      } catch (e) {
        recordDbResult(e, 'getAuditLogs exception');
      }
      return [];
    });
  },

  async logAuditEvent(action: string, target: string, actor?: string): Promise<AuditLog> {
    let resolvedActor = actor;
    if (!resolvedActor && typeof window !== 'undefined') {
      try {
        const raw =
          localStorage.getItem('campuspulse_auth_user') ||
          sessionStorage.getItem('campuspulse_auth_user');
        if (raw) {
          const u = JSON.parse(raw) as { name?: string; role?: string };
          if (u?.name) resolvedActor = u.role ? `${u.name} (${u.role})` : u.name;
        }
      } catch {
        // ignore storage parse failure
      }
    }
    resolvedActor = resolvedActor || 'System';

    const newLog: AuditLog = {
      id: `AUD-${Math.floor(Math.random() * 9000 + 1000)}`,
      timestamp: new Date()
        .toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
        .replace(',', ' ·'),
      actor: resolvedActor,
      action,
      target,
    };

    if (ensureSupabase('logAuditEvent')) {
      try {
        const { error } = await supabase.from('audit_logs').insert([newLog]);
        recordDbResult(error, 'logAuditEvent');
      } catch (e) {
        recordDbResult(e, 'logAuditEvent exception');
      }
    }
    emitChange('admin');
    return newLog;
  },

  // --- ADMIN ROSTER, SYSTEM CONFIG, SUPPORT ---
  async getStudentRoster(): Promise<StudentRosterEntry[]> {
    if (!ensureSupabase('getStudentRoster')) return [];
    return cachedRead('admin:roster', ['admin'], async () => {
      try {
        const { data, error } = await supabase
          .from('student_roster')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getStudentRoster') && data) {
          return data as StudentRosterEntry[];
        }
      } catch (e) {
        recordDbResult(e, 'getStudentRoster exception');
      }
      return [];
    });
  },

  async addRosterEntry(
    entry: Omit<StudentRosterEntry, 'id'>
  ): Promise<{ entry?: StudentRosterEntry; error?: string }> {
    if (!ensureSupabase('addRosterEntry')) {
      return { error: 'Database connection is unavailable.' };
    }
    const newRow: StudentRosterEntry = {
      ...entry,
      id: `ros-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    try {
      const { error } = await supabase.from('student_roster').insert([newRow]);
      if (error) {
        recordDbResult(error, 'addRosterEntry');
        if (error.code === '23505') {
          return { error: 'A student with that Student ID or university email already exists.' };
        }
        return { error: error.message || 'Could not add student to roster.' };
      }
      recordDbResult(null, 'addRosterEntry');
    } catch (e) {
      recordDbResult(e, 'addRosterEntry exception');
      return { error: 'Unexpected error while saving student record.' };
    }
    await adminService.logAuditEvent(`Added Student Roster Record (${newRow.full_name})`, newRow.student_id);
    invalidateCache('admin');
    emitChange('admin');
    return { entry: newRow };
  },

  async addRosterEntries(entries: Array<Omit<StudentRosterEntry, 'id'>>): Promise<number> {
    if (!ensureSupabase('addRosterEntries') || entries.length === 0) return 0;
    const newRows: StudentRosterEntry[] = entries.map((e, idx) => ({
      ...e,
      id: `ros-${Date.now()}-${idx}`,
    }));
    try {
      const { error } = await supabase.from('student_roster').insert(newRows);
      if (!recordDbResult(error, 'addRosterEntries')) return 0;
    } catch (e) {
      recordDbResult(e, 'addRosterEntries exception');
      return 0;
    }
    await adminService.logAuditEvent(`Imported ${newRows.length} Student Roster Records`, 'ROSTER-CSV');
    invalidateCache('admin');
    emitChange('admin');
    return newRows.length;
  },

  async updateRosterEntry(
    id: string,
    updates: Partial<Omit<StudentRosterEntry, 'id'>>
  ): Promise<{ ok: boolean; error?: string }> {
    if (!ensureSupabase('updateRosterEntry')) {
      return { ok: false, error: 'Database connection is unavailable.' };
    }
    try {
      const { error } = await supabase.from('student_roster').update(updates).eq('id', id);
      if (error) {
        recordDbResult(error, 'updateRosterEntry');
        if (error.code === '23505') {
          return { ok: false, error: 'Another student already uses that Student ID or email.' };
        }
        return { ok: false, error: error.message || 'Could not update student record.' };
      }
      recordDbResult(null, 'updateRosterEntry');
    } catch (e) {
      recordDbResult(e, 'updateRosterEntry exception');
      return { ok: false, error: 'Unexpected error while updating student record.' };
    }
    const target = updates.student_id || id;
    const detail = updates.status ? `Updated Student Roster Record (${updates.status})` : 'Updated Student Roster Record';
    await adminService.logAuditEvent(detail, target);
    invalidateCache('admin');
    emitChange('admin');
    return { ok: true };
  },

  async toggleRosterStatus(id: string): Promise<boolean> {
    if (!ensureSupabase('toggleRosterStatus')) return false;
    try {
      const { data: current } = await supabase
        .from('student_roster')
        .select('status, student_id')
        .eq('id', id)
        .maybeSingle();
      const nextStatus: StudentRosterEntry['status'] =
        current?.status === 'Verified' ? 'Suspended' : 'Verified';
      const { error } = await supabase
        .from('student_roster')
        .update({ status: nextStatus })
        .eq('id', id);
      const ok = recordDbResult(error, 'toggleRosterStatus');
      if (ok) {
        await adminService.logAuditEvent(
          `Set Student Roster Status to ${nextStatus}`,
          current?.student_id || id
        );
        invalidateCache('admin');
        emitChange('admin');
      }
      return ok;
    } catch (e) {
      recordDbResult(e, 'toggleRosterStatus exception');
      return false;
    }
  },

  async bulkUpdateRosterStatus(
    ids: string[],
    status: StudentRosterEntry['status']
  ): Promise<number> {
    if (!ensureSupabase('bulkUpdateRosterStatus') || ids.length === 0) return 0;
    try {
      const { error } = await supabase
        .from('student_roster')
        .update({ status })
        .in('id', ids);
      if (!recordDbResult(error, 'bulkUpdateRosterStatus')) return 0;
    } catch (e) {
      recordDbResult(e, 'bulkUpdateRosterStatus exception');
      return 0;
    }
    await adminService.logAuditEvent(
      `Bulk Updated ${ids.length} Student Roster Records to ${status}`,
      'ROSTER-BULK'
    );
    invalidateCache('admin');
    emitChange('admin');
    return ids.length;
  },

  async deleteRosterEntries(ids: string[]): Promise<number> {
    if (!ensureSupabase('deleteRosterEntries') || ids.length === 0) return 0;
    try {
      const { error } = await supabase
        .from('student_roster')
        .delete()
        .in('id', ids);
      if (!recordDbResult(error, 'deleteRosterEntries')) return 0;
    } catch (e) {
      recordDbResult(e, 'deleteRosterEntries exception');
      return 0;
    }
    await adminService.logAuditEvent(
      `Removed ${ids.length} Student Roster ${ids.length === 1 ? 'Record' : 'Records'}`,
      ids.length === 1 ? ids[0] : 'ROSTER-BULK'
    );
    invalidateCache('admin');
    emitChange('admin');
    return ids.length;
  },

  async getSystemConfig(): Promise<SystemConfigSettings> {
    if (!ensureSupabase('getSystemConfig')) return { ...DEFAULT_SYSTEM_CONFIG };
    return cachedRead('admin:system_config', ['admin'], async () => {
      try {
        const { data, error } = await supabase
          .from('system_config')
          .select('*')
          .eq('id', 'global')
          .maybeSingle();
        if (recordDbResult(error, 'getSystemConfig') && data) {
          return data as SystemConfigSettings;
        }
      } catch (e) {
        recordDbResult(e, 'getSystemConfig exception');
      }
      return { ...DEFAULT_SYSTEM_CONFIG };
    });
  },

  async updateSystemConfig(updates: Partial<SystemConfigSettings>): Promise<SystemConfigSettings> {
    const current = await adminService.getSystemConfig();
    const merged: SystemConfigSettings = {
      payment_hold_minutes: updates.payment_hold_minutes ?? current.payment_hold_minutes,
      qr_ttl_seconds: updates.qr_ttl_seconds ?? current.qr_ttl_seconds,
      refund_window_hours: updates.refund_window_hours ?? current.refund_window_hours,
      reward_tokens_per_event: updates.reward_tokens_per_event ?? current.reward_tokens_per_event,
      allow_external_registrations:
        updates.allow_external_registrations ?? current.allow_external_registrations,
      updated_at: new Date().toISOString(),
    };
    if (ensureSupabase('updateSystemConfig')) {
      try {
        const { error } = await supabase.from('system_config').upsert({
          id: 'global',
          payment_hold_minutes: merged.payment_hold_minutes,
          qr_ttl_seconds: merged.qr_ttl_seconds,
          refund_window_hours: merged.refund_window_hours,
          reward_tokens_per_event: merged.reward_tokens_per_event,
          allow_external_registrations: merged.allow_external_registrations,
          updated_at: merged.updated_at,
        });
        recordDbResult(error, 'updateSystemConfig');
      } catch (e) {
        recordDbResult(e, 'updateSystemConfig exception');
      }
    }
    await adminService.logAuditEvent(
      `Updated Global System Config (Hold: ${merged.payment_hold_minutes}m, QR TTL: ${merged.qr_ttl_seconds}s, Refund: ${merged.refund_window_hours}h, Tokens: ${merged.reward_tokens_per_event}, External: ${merged.allow_external_registrations ? 'On' : 'Off'})`,
      'SYS-CONFIG'
    );
    invalidateCache('admin');
    emitChange('admin');
    return merged;
  },

  async getSupportRequests(): Promise<SupportRequestItem[]> {
    if (!ensureSupabase('getSupportRequests')) return [];
    return cachedRead('admin:support', ['admin'], async () => {
      try {
        const { data, error } = await supabase
          .from('support_requests')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getSupportRequests') && data) {
          return data as SupportRequestItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getSupportRequests exception');
      }
      return [];
    });
  },

  async createSupportRequest(req: {
    user_email: string;
    category: SupportRequestItem['category'];
    subject: string;
  }): Promise<SupportRequestItem> {
    const item: SupportRequestItem = {
      id: `sup-${Date.now()}`,
      user_email: req.user_email,
      category: req.category,
      subject: req.subject,
      status: 'Open',
      created_at: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    if (ensureSupabase('createSupportRequest')) {
      try {
        const { error } = await supabase.from('support_requests').insert([item]);
        recordDbResult(error, 'createSupportRequest');
      } catch (e) {
        recordDbResult(e, 'createSupportRequest exception');
      }
      await adminService.notifyRoles(['admin'], {
        title: `New ${req.category} Ticket`,
        description: `${req.subject} (${req.user_email})`,
        type: 'warning',
        icon: 'support_agent',
        link: '/admin/config?tab=support',
      });
    }
    emitChange('admin');
    return item;
  },

  async resolveSupportRequest(id: string, response: string): Promise<boolean> {
    if (!ensureSupabase('resolveSupportRequest')) return false;
    try {
      const { error } = await supabase
        .from('support_requests')
        .update({ status: 'Resolved', response })
        .eq('id', id);
      const ok = recordDbResult(error, 'resolveSupportRequest');
      if (ok) {
        await adminService.logAuditEvent('Resolved Support / Privacy Request', id);
      }
      return ok;
    } catch (e) {
      recordDbResult(e, 'resolveSupportRequest exception');
      return false;
    }
  },
};
