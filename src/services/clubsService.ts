import { supabase } from '../supabaseClient';
import { ClubItem, ClubMemberItem, BadgeItem, ClubPostItem } from '../types';
import { ensureSupabase, recordDbResult, emitChange, cachedRead, invalidateCache } from './core';
import { adminService } from './adminService';
import { clubNamesMatch } from '../utils/governance';

const CLUB_LOGO_STORAGE_KEY = 'campuspulse_club_logo_overrides_v1';

function readLocalClubLogos(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CLUB_LOGO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeLocalClubLogo(clubId: string, logoUrl: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalClubLogos();
    if (logoUrl) {
      map[clubId] = logoUrl;
    } else {
      delete map[clubId];
    }
    window.localStorage.setItem(CLUB_LOGO_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota failure
  }
}

function isMissingLogoColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  const msg = (err.message || '').toLowerCase();
  return (err.code === 'PGRST204' || err.code === '42703') && msg.includes('logo_url');
}

function applyClubLogoOverride(club: ClubItem): ClubItem {
  if (club.logo_url) return club;
  const overrides = readLocalClubLogos();
  const override = overrides[club.id];
  return override ? { ...club, logo_url: override } : club;
}

export const clubsService = {
  // --- CLUBS & MEMBERSHIPS ---
  async getClubs(): Promise<ClubItem[]> {
    if (!ensureSupabase('getClubs')) return [];
    const list = await cachedRead('clubs:all', ['clubs'], async () => {
      try {
        const { data, error } = await supabase.from('clubs').select('*');
        if (recordDbResult(error, 'getClubs') && data) {
          return data as ClubItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getClubs exception');
      }
      return [];
    });
    return list.map(applyClubLogoOverride);
  },

  async getClubById(id: string): Promise<ClubItem | null> {
    if (!ensureSupabase('getClubById')) return null;
    try {
      const { data, error } = await supabase.from('clubs').select('*').eq('id', id).maybeSingle();
      if (recordDbResult(error, 'getClubById') && data) {
        return applyClubLogoOverride(data as ClubItem);
      }
    } catch (e) {
      recordDbResult(e, 'getClubById exception');
    }
    return null;
  },

  async joinClub(
    club: ClubItem,
    user: { id: string; name: string; email: string; studentId?: string; faculty?: string }
  ): Promise<boolean> {
    if (!ensureSupabase('joinClub')) return false;

    const memberReq: ClubMemberItem = {
      id: `mem-${Date.now()}`,
      student_id: user.studentId || 'UG/2024/NEW',
      name: user.name,
      email: user.email,
      faculty: user.faculty || 'Faculty of Computing',
      role: 'General Member',
      club_id: club.id,
      status: 'Pending',
      requested_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };

    try {
      const { error } = await supabase
        .from('club_members')
        .insert([{ ...memberReq, user_id: user.id }]);
      const ok = recordDbResult(error, 'joinClub');
      if (ok) {
        await adminService.notifyRoles(
          ['organizer'],
          {
            title: `New Club Request: ${user.name}`,
            description: `Applied to join ${club.name} (${memberReq.student_id}).`,
            type: 'info',
            icon: 'group_add',
            link: '/organizer/members',
          },
          { clubId: club.id, clubName: club.name }
        );
        emitChange('clubs');
      }
      return ok;
    } catch (e) {
      recordDbResult(e, 'joinClub exception');
      return false;
    }
  },

  async updateClubContent(clubId: string, description: string): Promise<boolean> {
    const res = await clubsService.updateClubProfile(clubId, { description });
    return res.ok;
  },

  async updateClubProfile(
    clubId: string,
    updates: { description?: string; logo_url?: string | null }
  ): Promise<{ ok: boolean; syncedToDb: boolean; warning?: string; error?: string }> {
    if (!ensureSupabase('updateClubProfile')) {
      return { ok: false, syncedToDb: false, error: 'Database connection is unavailable.' };
    }

    const payload: Record<string, string | null> = {};
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.logo_url !== undefined) payload.logo_url = updates.logo_url || null;

    if (Object.keys(payload).length === 0) {
      return { ok: true, syncedToDb: true };
    }

    try {
      const { error } = await supabase.from('clubs').update(payload).eq('id', clubId);
      if (error) {
        // Live DB may not have `logo_url` column migrated yet; save description to DB and keep logo locally without flagging DB offline.
        if (updates.logo_url !== undefined && isMissingLogoColumnError(error)) {
          if (updates.description !== undefined) {
            const { error: descErr } = await supabase
              .from('clubs')
              .update({ description: updates.description })
              .eq('id', clubId);
            if (!recordDbResult(descErr, 'updateClubProfile description')) {
              return { ok: false, syncedToDb: false, error: 'Could not save club description.' };
            }
          }
          writeLocalClubLogo(clubId, updates.logo_url || null);
          invalidateCache('clubs');
          emitChange('clubs');
          await adminService.logAuditEvent('Updated Club Logo Branding', clubId);
          return {
            ok: true,
            syncedToDb: false,
            warning:
              'Logo updated for this browser. Run supabase_branding_migration.sql in Supabase SQL Editor so custom club logos sync across all devices.',
          };
        }

        recordDbResult(error, 'updateClubProfile');
        return { ok: false, syncedToDb: false, error: error.message || 'Could not update club profile.' };
      }

      recordDbResult(null, 'updateClubProfile');
      if (updates.logo_url !== undefined) {
        writeLocalClubLogo(clubId, null);
      }
      invalidateCache('clubs');
      emitChange('clubs');
      const actionLabel =
        updates.logo_url !== undefined && updates.description !== undefined
          ? 'Updated Club Profile & Logo'
          : updates.logo_url !== undefined
          ? 'Updated Club Logo'
          : 'Updated Club Description';
      await adminService.logAuditEvent(actionLabel, clubId);
      return { ok: true, syncedToDb: true };
    } catch (e) {
      recordDbResult(e, 'updateClubProfile exception');
      return { ok: false, syncedToDb: false, error: 'Unexpected error while saving club profile.' };
    }
  },

  async updateClubLogoByName(
    clubName: string,
    logoUrl: string | null,
    fallbackMeta?: { coordinator?: string }
  ): Promise<{ ok: boolean; syncedToDb: boolean; warning?: string; error?: string }> {
    const allClubs = await clubsService.getClubs();
    const normalized = clubName.trim().toLowerCase();
    const matched = allClubs.find(
      (c) =>
        clubNamesMatch(c.name, clubName) ||
        c.name.trim().toLowerCase() === normalized ||
        c.name.trim().toLowerCase().includes(normalized) ||
        normalized.includes(c.name.trim().toLowerCase())
    );
    if (matched) {
      return clubsService.updateClubProfile(matched.id, { logo_url: logoUrl });
    }

    // Create a linked directory club row for newly registered charters that aren't in `clubs` yet
    if (!ensureSupabase('updateClubLogoByName')) {
      return { ok: false, syncedToDb: false, error: 'Database connection is unavailable.' };
    }
    const slug = normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `${Date.now()}`;
    const newId = `club-${slug}`;
    const baseRow = {
      id: newId,
      name: clubName.trim(),
      category: 'General',
      description: `Official LNBTI chartered society — ${clubName.trim()}.`,
      member_count: 1,
      status: 'Not Joined',
      annual_fee: 0,
      lead: fallbackMeta?.coordinator || 'Dr. Kavinda Silva',
      committee: [],
      announcements: [],
    };

    try {
      let { error } = await supabase
        .from('clubs')
        .upsert([{ ...baseRow, logo_url: logoUrl || null }], { onConflict: 'id' });

      if (error && isMissingLogoColumnError(error)) {
        const retry = await supabase.from('clubs').upsert([baseRow], { onConflict: 'id' });
        if (!recordDbResult(retry.error, 'updateClubLogoByName upsert')) {
          return { ok: false, syncedToDb: false, error: retry.error?.message || 'Could not create directory entry for logo.' };
        }
        writeLocalClubLogo(newId, logoUrl || null);
        invalidateCache('clubs');
        emitChange('clubs');
        await adminService.logAuditEvent('Updated Club Logo Branding', newId);
        return {
          ok: true,
          syncedToDb: false,
          warning:
            'Logo updated for this browser. Run supabase_branding_migration.sql in Supabase SQL Editor so custom club logos sync across all devices.',
        };
      }

      if (!recordDbResult(error, 'updateClubLogoByName upsert')) {
        return { ok: false, syncedToDb: false, error: error?.message || 'Could not save club logo.' };
      }

      writeLocalClubLogo(newId, null);
      invalidateCache('clubs');
      emitChange('clubs');
      await adminService.logAuditEvent('Updated Club Logo', newId);
      return { ok: true, syncedToDb: true };
    } catch (e) {
      recordDbResult(e, 'updateClubLogoByName exception');
      return { ok: false, syncedToDb: false, error: 'Unexpected error while saving club logo.' };
    }
  },

  async getClubMembers(clubId: string = 'club-sports'): Promise<ClubMemberItem[]> {
    if (!ensureSupabase('getClubMembers')) return [];
    return cachedRead(`clubs:members:${clubId}`, ['clubs'], async () => {
      try {
        const { data, error } = await supabase
          .from('club_members')
          .select('*')
          .eq('club_id', clubId);
        if (recordDbResult(error, 'getClubMembers') && data) {
          return data as ClubMemberItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getClubMembers exception');
      }
      return [];
    });
  },

  async getStudentClubMemberships(email?: string): Promise<ClubMemberItem[]> {
    if (!ensureSupabase('getStudentClubMemberships')) return [];
    try {
      const query = supabase.from('club_members').select('*');
      const { data, error } = email ? await query.eq('email', email) : await query;
      if (recordDbResult(error, 'getStudentClubMemberships') && data) {
        return data as ClubMemberItem[];
      }
    } catch (e) {
      recordDbResult(e, 'getStudentClubMemberships exception');
    }
    return [];
  },

  async approveClubMember(id: string): Promise<boolean> {
    if (!ensureSupabase('approveClubMember')) return false;
    const joinedDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    try {
      const { error } = await supabase
        .from('club_members')
        .update({ status: 'Active', joined_date: joinedDate })
        .eq('id', id);
      const ok = recordDbResult(error, 'approveClubMember');
      if (ok) emitChange('clubs');
      return ok;
    } catch (e) {
      recordDbResult(e, 'approveClubMember exception');
      return false;
    }
  },

  async declineClubMember(id: string): Promise<boolean> {
    if (!ensureSupabase('declineClubMember')) return false;
    try {
      const { error } = await supabase.from('club_members').delete().eq('id', id);
      const ok = recordDbResult(error, 'declineClubMember');
      if (ok) emitChange('clubs');
      return ok;
    } catch (e) {
      recordDbResult(e, 'declineClubMember exception');
      return false;
    }
  },

  // --- BADGES ---
  async getBadges(userId?: string): Promise<BadgeItem[]> {
    if (!ensureSupabase('getBadges')) return [];
    const list = await cachedRead<BadgeItem[]>('clubs:badges', ['clubs'], async () => {
      try {
        const { data, error } = await supabase
          .from('badges')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getBadges') && data) {
          return data as BadgeItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getBadges exception');
      }
      return [];
    });
    if (userId) {
      return list.filter((b) => !b.user_id || b.user_id === userId);
    }
    return list;
  },

  async createBadge(
    input: Omit<BadgeItem, 'id'>
  ): Promise<{ badge?: BadgeItem; error?: string }> {
    if (!ensureSupabase('createBadge')) {
      return { error: 'Database connection is unavailable.' };
    }
    const created: BadgeItem = {
      ...input,
      id: `bdg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    try {
      const { error } = await supabase.from('badges').insert([created]);
      if (error) {
        recordDbResult(error, 'createBadge');
        return { error: error.message || 'Could not create badge.' };
      }
      recordDbResult(null, 'createBadge');
      await adminService.logAuditEvent(`Issued Badge (${created.name})`, created.code);
      invalidateCache('clubs');
      emitChange('clubs');
      return { badge: created };
    } catch (e) {
      recordDbResult(e, 'createBadge exception');
      return { error: 'Unexpected error while creating badge.' };
    }
  },

  async updateBadge(
    id: string,
    updates: Partial<Omit<BadgeItem, 'id'>>
  ): Promise<{ ok: boolean; error?: string }> {
    if (!ensureSupabase('updateBadge')) {
      return { ok: false, error: 'Database connection is unavailable.' };
    }
    const payload: Record<string, string | null | undefined> = { ...updates };
    if (updates.status === 'Issued' && updates.revoke_reason === undefined) {
      payload.revoke_reason = null;
    }
    try {
      const { error } = await supabase.from('badges').update(payload).eq('id', id);
      if (error) {
        recordDbResult(error, 'updateBadge');
        return { ok: false, error: error.message || 'Could not update badge.' };
      }
      recordDbResult(null, 'updateBadge');
      await adminService.logAuditEvent(
        `Updated Badge (${updates.name || updates.status || id})`,
        updates.code || id
      );
      invalidateCache('clubs');
      emitChange('clubs');
      return { ok: true };
    } catch (e) {
      recordDbResult(e, 'updateBadge exception');
      return { ok: false, error: 'Unexpected error while updating badge.' };
    }
  },

  async revokeBadge(id: string, reason: string): Promise<boolean> {
    if (!ensureSupabase('revokeBadge')) return false;
    try {
      const { data: target } = await supabase
        .from('badges')
        .select('code')
        .eq('id', id)
        .maybeSingle();
      const { error } = await supabase
        .from('badges')
        .update({ status: 'Revoked', revoke_reason: reason })
        .eq('id', id);
      const ok = recordDbResult(error, 'revokeBadge');
      if (ok) {
        await adminService.logAuditEvent(`Revoked Badge (${reason})`, target?.code || id);
        invalidateCache('clubs');
        emitChange('clubs');
      }
      return ok;
    } catch (e) {
      recordDbResult(e, 'revokeBadge exception');
      return false;
    }
  },

  async deleteBadge(id: string): Promise<boolean> {
    if (!ensureSupabase('deleteBadge')) return false;
    try {
      const { data: target } = await supabase
        .from('badges')
        .select('code, name')
        .eq('id', id)
        .maybeSingle();
      const { error } = await supabase.from('badges').delete().eq('id', id);
      const ok = recordDbResult(error, 'deleteBadge');
      if (ok) {
        await adminService.logAuditEvent(
          `Deleted Badge (${target?.name || id})`,
          target?.code || id
        );
        invalidateCache('clubs');
        emitChange('clubs');
      }
      return ok;
    } catch (e) {
      recordDbResult(e, 'deleteBadge exception');
      return false;
    }
  },

  // --- CLUB POSTS & MODERATION ---
  async getClubPosts(includeHidden = false): Promise<ClubPostItem[]> {
    if (!ensureSupabase('getClubPosts')) return [];
    const list = await cachedRead<ClubPostItem[]>('clubs:posts', ['clubs'], async () => {
      try {
        const { data, error } = await supabase
          .from('club_posts')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getClubPosts') && data) {
          return data as ClubPostItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getClubPosts exception');
      }
      return [];
    });
    return includeHidden ? list : list.filter((p) => p.status === 'Published');
  },

  async createClubPost(post: Omit<ClubPostItem, 'id' | 'created_at' | 'status'>): Promise<ClubPostItem> {
    const item: ClubPostItem = {
      ...post,
      id: `post-${Date.now()}`,
      status: 'Published',
      created_at: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    if (ensureSupabase('createClubPost')) {
      try {
        const { error } = await supabase.from('club_posts').insert([item]);
        recordDbResult(error, 'createClubPost');
      } catch (e) {
        recordDbResult(e, 'createClubPost exception');
      }
    }
    emitChange('clubs');
    return item;
  },

  async moderateClubPost(
    id: string,
    status: 'Published' | 'Hidden by Moderator',
    reason?: string
  ): Promise<boolean> {
    if (!ensureSupabase('moderateClubPost')) return false;
    try {
      const { data: target } = await supabase
        .from('club_posts')
        .select('title')
        .eq('id', id)
        .maybeSingle();
      const { error } = await supabase
        .from('club_posts')
        .update({ status, moderation_reason: reason || null })
        .eq('id', id);
      const ok = recordDbResult(error, 'moderateClubPost');
      if (ok) {
        await adminService.logAuditEvent(`Content Moderation (${status}): ${target?.title || id}`, id);
        emitChange('clubs');
      }
      return ok;
    } catch (e) {
      recordDbResult(e, 'moderateClubPost exception');
      return false;
    }
  },
};
