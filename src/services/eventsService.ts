import { supabase } from '../supabaseClient';
import { dbHealthBus } from '../context/DatabaseStatusContext';
import { getEventCoverImage } from '../utils/eventImages';
import { qrSigningSecret, verifyQrToken } from '../utils/qrSigning';
import {
  EventItem,
  RegistrationItem,
  RefundRequestItem,
  AttendanceScanLog,
  QRScanOutcome,
  TransactionItem,
  BadgeItem,
} from '../types';
import { ensureSupabase, recordDbResult, emitChange, cachedRead, invalidateCache } from './core';
import { adminService } from './adminService';
import { financeService } from './financeService';

export const eventsService = {
  // --- EVENTS ---
  async getEvents(): Promise<EventItem[]> {
    if (!ensureSupabase('getEvents')) return [];
    return cachedRead('events:published', ['events'], async () => {
      try {
        const { data, error } = await supabase
          .from('events')
          .select('*')
          .eq('status', 'published')
          .order('start_date', { ascending: true });

        if (recordDbResult(error, 'getEvents') && data) {
          return (data as EventItem[]).map((ev) => ({
            ...ev,
            image_url: ev.image_url || getEventCoverImage(ev),
          }));
        }
      } catch (e) {
        recordDbResult(e, 'getEvents exception');
      }
      return [];
    });
  },

  /** All events regardless of status — restricted to organizer/committee/admin views. Never used for the student explorer. */
  async getAllEventsForManagement(): Promise<EventItem[]> {
    if (!ensureSupabase('getAllEventsForManagement')) return [];
    return cachedRead('events:all', ['events'], async () => {
      try {
        const { data, error } = await supabase
          .from('events')
          .select('*')
          .order('start_date', { ascending: true });

        if (recordDbResult(error, 'getAllEventsForManagement') && data) {
          return (data as EventItem[]).map((ev) => ({
            ...ev,
            image_url: ev.image_url || getEventCoverImage(ev),
          }));
        }
      } catch (e) {
        recordDbResult(e, 'getAllEventsForManagement exception');
      }
      return [];
    });
  },

  async getEventById(id: string): Promise<EventItem | null> {
    if (!ensureSupabase('getEventById')) return null;
    try {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (recordDbResult(error, 'getEventById') && data) {
        const ev = data as EventItem;
        return { ...ev, image_url: ev.image_url || getEventCoverImage(ev) };
      }
    } catch (e) {
      recordDbResult(e, 'getEventById exception');
    }
    return null;
  },

  async createEvent(event: Omit<EventItem, 'id' | 'code'> & { code?: string }): Promise<EventItem> {
    const newId = `evt-${Date.now()}`;
    const newCode = event.code || `EVT-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newEvent: EventItem = {
      ...event,
      id: newId,
      code: newCode,
      image_url: event.image_url || getEventCoverImage(event),
    };

    if (!ensureSupabase('createEvent')) {
      throw new Error('Cannot create event: Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('events')
      .insert([newEvent])
      .select()
      .maybeSingle();

    if (!recordDbResult(error, 'createEvent')) {
      throw new Error(error?.message || 'Failed to insert event into Supabase.');
    }

    emitChange('events');
    return (data as EventItem) || newEvent;
  },

  /**
   * C4 — post-publish event edits are restricted to operational fields
   * (capacity, fee, venue, status, counters, cancellation). Content fields
   * (title, description, date, time, artwork, eligibility, schedule, policies)
   * are frozen to the approved proposal snapshot; changing them requires a new
   * proposal revision + re-approval. Returns false when blocked.
   */
  async updateEvent(id: string, updates: Partial<EventItem>): Promise<boolean> {
    if (!ensureSupabase('updateEvent')) return false;

    const CONTENT_FROZEN: Array<keyof EventItem> = [
      'title',
      'description',
      'start_date',
      'time',
      'image_url',
      'eligibility',
      'schedule',
      'refund_policy',
    ];

    const target = await eventsService.getEventById(id);
    if (target?.proposal_id && target.status === 'published') {
      const contentBlocked = CONTENT_FROZEN.filter((k) => updates[k] !== undefined);
      if (contentBlocked.length > 0) {
        console.warn(
          `updateEvent blocked: approved content is frozen (${contentBlocked.join(', ')}). Submit a new proposal revision instead.`
        );
        return false;
      }
    }

    const safeUpdates = { ...updates };
    if (safeUpdates.capacity !== undefined && target && safeUpdates.capacity < target.registered) {
      safeUpdates.capacity = target.registered;
    }

    invalidateCache('events');
    try {
      const { error } = await supabase.from('events').update(safeUpdates).eq('id', id);
      const ok = recordDbResult(error, 'updateEvent');
      if (ok) emitChange('events');
      return ok;
    } catch (e) {
      recordDbResult(e, 'updateEvent exception');
      return false;
    }
  },

  async cancelEventWithImpact(
    eventId: string,
    reason: string,
    initiateRefunds: boolean
  ): Promise<{ success: boolean; affectedRegistrations: number; refundsCreated: number; error?: string }> {
    if (!ensureSupabase('cancelEventWithImpact')) {
      return {
        success: false,
        affectedRegistrations: 0,
        refundsCreated: 0,
        error: 'Supabase database is not configured or offline.',
      };
    }

    const ev = await eventsService.getEventById(eventId);
    if (!ev) {
      return { success: false, affectedRegistrations: 0, refundsCreated: 0, error: 'Event not found.' };
    }

    const updated = await eventsService.updateEvent(eventId, {
      status: 'cancelled',
      cancellation_reason: reason,
    });
    if (!updated) {
      return {
        success: false,
        affectedRegistrations: 0,
        refundsCreated: 0,
        error: 'Could not update event status in Supabase.',
      };
    }

    const regs = await eventsService.getRegistrationsByEvent(eventId);
    const payments = await financeService.getPayments();
    let affected = 0;
    let refundsCreated = 0;

    for (const r of regs) {
      if (r.status !== 'cancelled' && r.status !== 'rejected') {
        affected += 1;
        await eventsService.updateRegistrationStatus(r.id, 'cancelled');

        const matchingTx = payments.find(
          (t: TransactionItem) =>
            (t.reg_id === r.id || t.event_title === ev.title) && t.status === 'Successful'
        );

        if (initiateRefunds && (matchingTx || ev.fee > 0)) {
          const refundCode = `RFD-2026-${Math.floor(1000 + Math.random() * 9000)}`;
          const newRefund: RefundRequestItem = {
            id: `rfd-${Date.now()}-${affected}`,
            refund_code: refundCode,
            tx_id: matchingTx?.id || `tx-auto-${r.id}`,
            receipt_no: matchingTx?.receipt_no || `RCP-CANCEL-${r.reg_code}`,
            event_id: ev.id,
            event_title: ev.title,
            club_name: ev.club_name,
            user_id: r.user_id,
            student_name: r.user_name || 'Student Registrant',
            student_id: r.student_id || 'UG/2024/CS/0142',
            amount: matchingTx?.amount || ev.fee,
            reason: `Event Cancelled by Organizer: ${reason}`,
            status: 'Requested',
            officer_note: 'Queued on event cancellation — awaiting finance review (sandbox simulator).',
            requested_at: new Date().toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            }),
          };
          refundsCreated += 1;
          try {
            await supabase.from('refund_requests').insert([newRefund]);
            if (matchingTx) {
              await supabase
                .from('payments')
                .update({ refund_id: refundCode })
                .eq('id', matchingTx.id);
            }
          } catch (e) {
            recordDbResult(e, 'cancelEventWithImpact refund insert');
          }
        }
      }
    }

    await adminService.addNotification({
      title: `Event Cancelled: ${ev.title}`,
      description: `Reason: ${reason}. ${
        refundsCreated > 0
          ? `${refundsCreated} refund request(s) queued for finance review.`
          : 'Registrations have been closed.'
      }`,
      timestamp: 'Just now',
      read: false,
      type: 'error',
      icon: 'event_busy',
      link: '/refund-status',
    });

    await adminService.logAuditEvent(
      `Cancelled Event (${affected} affected, ${refundsCreated} refunds): ${ev.title}`,
      ev.code
    );
    emitChange('events', 'registrations', 'finance');
    return { success: true, affectedRegistrations: affected, refundsCreated };
  },

  // --- REGISTRATIONS ---
  async getRegistrations(userFilter?: { userId?: string; userEmail?: string }): Promise<RegistrationItem[]> {
    if (!ensureSupabase('getRegistrations')) return [];
    const list = await cachedRead<RegistrationItem[]>('registrations:all', ['registrations'], async () => {
      try {
        const { data, error } = await supabase
          .from('registrations')
          .select('*')
          .order('created_at', { ascending: false });

        if (recordDbResult(error, 'getRegistrations') && data) {
          return data as RegistrationItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getRegistrations exception');
      }
      return [];
    });

    if (userFilter && (userFilter.userId || userFilter.userEmail)) {
      const uid = userFilter.userId;
      const email = userFilter.userEmail?.toLowerCase();
      return list.filter(
        (r) =>
          (uid && r.user_id === uid) ||
          (email && r.user_email?.toLowerCase() === email)
      );
    }

    return list;
  },

  async getRegistrationsByEvent(eventId: string): Promise<RegistrationItem[]> {
    const all = await eventsService.getRegistrations();
    return all.filter((r) => r.event_id === eventId);
  },

  async registerForEventAtomic(params: {
    event: EventItem;
    userId: string;
    userName: string;
    studentId: string;
    userEmail: string;
    activity?: string;
  }): Promise<{ success: boolean; registration?: RegistrationItem; error?: string }> {
    if (!ensureSupabase('registerForEventAtomic')) {
      return { success: false, error: 'Supabase database is not configured or offline.' };
    }

    const { event, userId, userName, studentId, userEmail, activity } = params;

    if (event.status !== 'published') {
      return { success: false, error: 'Registrations are closed or this event has been cancelled.' };
    }

    const userRegs = await eventsService.getRegistrations({ userId, userEmail });
    const duplicate = userRegs.find(
      (r) =>
        r.event_id === event.id &&
        r.status !== 'cancelled' &&
        r.status !== 'rejected'
    );
    if (duplicate) {
      return {
        success: false,
        error: `You already hold an active registration (${duplicate.reg_code}) for this event.`,
      };
    }

    if (event.registered >= event.capacity) {
      return { success: false, error: 'Event capacity is full. No remaining seats available.' };
    }

    const needsApproval = Boolean(event.manual_approval);
    const isPaid = event.fee > 0;
    const cfg = await adminService.getSystemConfig();
    const holdMinutes = event.hold_minutes || cfg.payment_hold_minutes || 10;
    const holdExpiresAt =
      !needsApproval && isPaid ? new Date(Date.now() + holdMinutes * 60 * 1000).toISOString() : undefined;

    let targetStatus: RegistrationItem['status'] = 'confirmed';
    if (needsApproval) {
      targetStatus = 'pending';
    } else if (isPaid) {
      targetStatus = 'payment_pending';
    }

    const newId = `reg-${Date.now()}`;
    const regCode = `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReg: RegistrationItem = {
      id: newId,
      reg_code: regCode,
      event_id: event.id,
      user_id: userId,
      user_name: userName,
      student_id: studentId,
      user_email: userEmail,
      event_title: event.title,
      club_name: event.club_name,
      date: event.start_date,
      time: event.time,
      venue: event.venue,
      fee: event.fee,
      status: targetStatus,
      activity: activity || 'General Participant',
      check_in_status: 'not_checked_in',
      created_at: new Date().toISOString(),
      hold_expires_at: holdExpiresAt,
    };

    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('register_student_for_event', {
        p_id: newId,
        p_reg_code: regCode,
        p_event_id: event.id,
        p_user_id: userId,
        p_user_name: userName,
        p_student_id: studentId,
        p_user_email: userEmail,
        p_activity: activity || 'General Participant',
      });

      if (!rpcErr && rpcRes) {
        if (rpcRes.success === false) {
          return { success: false, error: rpcRes.error || 'Registration failed.' };
        }
        newReg.status = rpcRes.status || targetStatus;
        newReg.hold_expires_at = rpcRes.hold_expires_at || holdExpiresAt;
        dbHealthBus.emitLive();
      } else {
        const { error: insErr } = await supabase.from('registrations').insert([newReg]);
        if (!recordDbResult(insErr, 'registerForEventAtomic insert')) {
          return { success: false, error: insErr?.message || 'Failed to save registration to Supabase.' };
        }
        if (!needsApproval) {
          await supabase
            .from('events')
            .update({ registered: event.registered + 1 })
            .eq('id', event.id);
        }
      }
    } catch (e) {
      recordDbResult(e, 'registerForEventAtomic exception');
      return { success: false, error: 'Database error while completing registration.' };
    }

    if (newReg.status === 'payment_pending' && isPaid) {
      await financeService.createPayment({
        id: `tx-${Date.now()}`,
        receipt_no: `HOLD-${regCode}`,
        event_id: event.id,
        reg_id: newReg.id,
        user_id: userId,
        event_title: event.title,
        club_name: event.club_name,
        amount: event.fee,
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        status: 'Pending',
      });
      await adminService.addNotification({
        title: `Seat Held (${holdMinutes} min): ${event.title}`,
        description: `Complete payment of LKR ${event.fee.toLocaleString()} within ${holdMinutes} minutes to lock your seat (${regCode}).`,
        timestamp: 'Just now',
        read: false,
        type: 'warning',
        icon: 'schedule',
        link: `/payment?regId=${newReg.id}`,
        user_id: userId,
      });
    } else if (newReg.status === 'pending') {
      await adminService.addNotification({
        title: `Registration Pending Approval: ${event.title}`,
        description: `Your application (${regCode}) has been queued for Club Officer review.`,
        timestamp: 'Just now',
        read: false,
        type: 'info',
        icon: 'hourglass_top',
        link: '/my-registrations',
        user_id: userId,
      });
    } else {
      await adminService.addNotification({
        title: `Seat Confirmed: ${event.title}`,
        description: `Registration ${regCode} confirmed. Your dynamic QR entry pass is ready.`,
        timestamp: 'Just now',
        read: false,
        type: 'success',
        icon: 'confirmation_number',
        link: '/my-qr',
        user_id: userId,
      });
    }

    emitChange('events', 'registrations');
    return { success: true, registration: newReg };
  },

  async createRegistration(
    registration: Omit<RegistrationItem, 'id' | 'reg_code'> & { reg_code?: string }
  ): Promise<RegistrationItem> {
    const newId = `reg-${Date.now()}`;
    const newCode = registration.reg_code || `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReg: RegistrationItem = {
      ...registration,
      id: newId,
      reg_code: newCode,
    };

    if (!ensureSupabase('createRegistration')) {
      throw new Error('Cannot create registration: Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('registrations')
      .insert([newReg])
      .select()
      .maybeSingle();

    if (!recordDbResult(error, 'createRegistration')) {
      throw new Error(error?.message || 'Failed to create registration in Supabase.');
    }

    emitChange('registrations');
    return (data as RegistrationItem) || newReg;
  },

  async addRegistration(
    registration: Omit<RegistrationItem, 'id' | 'reg_code'> & { reg_code?: string }
  ): Promise<RegistrationItem> {
    return eventsService.createRegistration(registration);
  },

  async updateRegistrationStatus(id: string, status: RegistrationItem['status']): Promise<boolean> {
    if (!ensureSupabase('updateRegistrationStatus')) return false;
    try {
      const { error } = await supabase
        .from('registrations')
        .update({ status })
        .or(`id.eq.${id},reg_code.eq.${id}`);
      const ok = recordDbResult(error, 'updateRegistrationStatus');
      if (ok) emitChange('registrations');
      return ok;
    } catch (e) {
      recordDbResult(e, 'updateRegistrationStatus exception');
      return false;
    }
  },

  async cancelRegistration(id: string): Promise<boolean> {
    if (!ensureSupabase('cancelRegistration')) return false;
    try {
      const { data: target } = await supabase
        .from('registrations')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      const { error } = await supabase
        .from('registrations')
        .update({ status: 'cancelled' })
        .eq('id', id);

      if (!recordDbResult(error, 'cancelRegistration')) return false;

      if (target?.event_id && target.status === 'confirmed') {
        const ev = await eventsService.getEventById(target.event_id);
        if (ev && ev.registered > 0) {
          await supabase
            .from('events')
            .update({ registered: ev.registered - 1 })
            .eq('id', ev.id);
        }
      }

      emitChange('events', 'registrations');
      return true;
    } catch (e) {
      recordDbResult(e, 'cancelRegistration exception');
      return false;
    }
  },

  async approveRegistration(id: string): Promise<boolean> {
    if (!ensureSupabase('approveRegistration')) return false;

    const { data: target } = await supabase
      .from('registrations')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!target) return false;

    const reg = target as RegistrationItem;
    const ev = await eventsService.getEventById(reg.event_id);
    const cfg = await adminService.getSystemConfig();
    const holdMinutes = cfg.payment_hold_minutes || 10;

    let nextStatus: RegistrationItem['status'] = 'confirmed';
    let holdExpiresAt: string | null = null;

    if (ev && ev.fee > 0) {
      nextStatus = 'payment_pending';
      holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000).toISOString();
      await financeService.createPayment({
        id: `tx-appr-${Date.now()}`,
        receipt_no: `HOLD-${reg.reg_code}`,
        event_id: ev.id,
        reg_id: reg.id,
        user_id: reg.user_id,
        event_title: ev.title,
        club_name: ev.club_name,
        amount: ev.fee,
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        status: 'Pending',
      });
    }

    try {
      const { error } = await supabase
        .from('registrations')
        .update({ status: nextStatus, hold_expires_at: holdExpiresAt })
        .eq('id', id);
      if (!recordDbResult(error, 'approveRegistration')) return false;

      if (ev) {
        await supabase
          .from('events')
          .update({ registered: ev.registered + 1 })
          .eq('id', ev.id);
      }

      emitChange('events', 'registrations', 'finance');
      return true;
    } catch (e) {
      recordDbResult(e, 'approveRegistration exception');
      return false;
    }
  },

  async declineRegistration(id: string, reason?: string): Promise<boolean> {
    if (!ensureSupabase('declineRegistration')) return false;
    try {
      const { error } = await supabase
        .from('registrations')
        .update({ status: 'rejected', rejection_reason: reason || 'Declined by Club Officer' })
        .eq('id', id);
      const ok = recordDbResult(error, 'declineRegistration');
      if (ok) emitChange('registrations');
      return ok;
    } catch (e) {
      recordDbResult(e, 'declineRegistration exception');
      return false;
    }
  },

  async checkInRegistration(id: string): Promise<boolean> {
    if (!ensureSupabase('checkInRegistration')) return false;

    const { data: target } = await supabase
      .from('registrations')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    try {
      const { error } = await supabase
        .from('registrations')
        .update({ status: 'checked_in', check_in_status: 'checked_in', checked_in_time: nowTime })
        .eq('id', id);
      if (!recordDbResult(error, 'checkInRegistration')) return false;

      // C5 — verified attendance automatically awards exactly one Participation badge
      if (target) {
        const reg = target as RegistrationItem;
        const badgeName = `${reg.event_title} — Verified Participant`;
        const { data: existingBadges } = await supabase
          .from('badges')
          .select('id')
          .eq('name', badgeName)
          .eq('user_id', reg.user_id || '');

        if (!existingBadges || existingBadges.length === 0) {
          const badge: BadgeItem = {
            id: `bdg-${Date.now()}-${Math.floor(Math.random() * 100)}`,
            code: `BDG-2026-${Math.floor(1000 + Math.random() * 9000)}`,
            name: badgeName,
            type: 'Participation',
            status: 'Issued',
            club: reg.club_name,
            date_issued: new Date().toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            }),
            description: `Automatically awarded upon verified QR attendance check-in (${reg.reg_code}).`,
            icon: 'verified',
            user_id: reg.user_id,
          };
          await supabase.from('badges').insert([badge]);
        }
      }

      emitChange('registrations', 'clubs');
      return true;
    } catch (e) {
      recordDbResult(e, 'checkInRegistration exception');
      return false;
    }
  },

  // --- QR SCAN VERIFICATION (M05-M07, NO MANUAL BYPASS) ---
  /**
   * C5 — Single-use QR nonce claim backed strictly by Supabase public.qr_nonces.
   * Returns true the FIRST time a nonce is seen; false on replay or DB failure.
   */
  async claimQrNonce(nonce: string): Promise<boolean> {
    if (!nonce || !ensureSupabase('claimQrNonce')) return false;
    try {
      const { error } = await supabase.from('qr_nonces').insert([{ nonce }]);
      if (error) {
        if (error.code === '23505') return false;
        recordDbResult(error, 'claimQrNonce');
        return false;
      }
      return true;
    } catch (e) {
      recordDbResult(e, 'claimQrNonce exception');
      return false;
    }
  },

  async verifyAndScanQR(params: {
    qrToken: string;
    eventId: string;
    deviceId: string;
  }): Promise<{ outcome: QRScanOutcome; message: string; log: AttendanceScanLog }> {
    const { qrToken, eventId, deviceId } = params;
    const events = await eventsService.getEvents();
    const targetEvent = events.find((e) => e.id === eventId);
    const devices = await adminService.getQRDevices();
    const activeDevice = devices.find((d) => d.id === deviceId || d.device_id === deviceId);

    const recordLog = async (
      outcome: QRScanOutcome,
      message: string,
      reg?: RegistrationItem
    ): Promise<{ outcome: QRScanOutcome; message: string; log: AttendanceScanLog }> => {
      const log: AttendanceScanLog = {
        id: `scan-${Date.now()}`,
        event_id: eventId,
        event_title: targetEvent?.title || 'Campus Event',
        reg_code: reg?.reg_code || qrToken.substring(0, 24),
        student_name: reg?.user_name || 'Unknown / Unmatched',
        student_id: reg?.student_id || 'N/A',
        device_id: activeDevice?.device_id || deviceId,
        outcome,
        message,
        scanned_at: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };

      if (ensureSupabase('recordScanLog')) {
        try {
          const { error } = await supabase.from('attendance_logs').insert([log]);
          recordDbResult(error, 'recordScanLog');
        } catch (e) {
          recordDbResult(e, 'recordScanLog exception');
        }
      }
      return { outcome, message, log };
    };

    if (activeDevice && activeDevice.status === 'Revoked') {
      return recordLog(
        'Invalid Device',
        `Scanner device ${activeDevice.device_id} has been revoked by Central Administration.`
      );
    }

    const cfg = await adminService.getSystemConfig();
    const ttlMs = (cfg.qr_ttl_seconds || 30) * 1000;
    const secret = qrSigningSecret(cfg);
    const parsed = await verifyQrToken(qrToken, secret, ttlMs);

    if (!parsed.ok) {
      const errMsg = parsed.error || 'Invalid QR payload.';
      const outcome: QRScanOutcome = errMsg.toLowerCase().includes('expired')
        ? 'Expired'
        : 'Precondition Failed';
      return recordLog(outcome, errMsg);
    }

    const regCode = parsed.regCode!;
    const payloadEventId = parsed.eventId!;

    if (payloadEventId !== eventId) {
      return recordLog(
        'Wrong Event',
        `QR ticket is issued for event "${payloadEventId}", not "${targetEvent?.title || eventId}".`
      );
    }

    const nonceFresh = await eventsService.claimQrNonce(parsed.nonce!);
    if (!nonceFresh) {
      const allRegsForReplay = await eventsService.getRegistrations();
      const replayReg = allRegsForReplay.find((r) => r.reg_code === regCode);
      return recordLog(
        'Already Used',
        'Replay detected — this single-use QR token has already been scanned. Ask the student to refresh their live pass.',
        replayReg
      );
    }

    const allRegs = await eventsService.getRegistrations();
    const reg = allRegs.find((r) => r.reg_code === regCode || r.id === regCode);

    if (!reg) {
      return recordLog('Precondition Failed', `No valid registration found for ticket code ${regCode}.`);
    }

    if (reg.event_id !== eventId) {
      return recordLog(
        'Wrong Event',
        `Ticket ${reg.reg_code} belongs to "${reg.event_title}", not "${targetEvent?.title || eventId}".`,
        reg
      );
    }

    if (reg.status === 'payment_pending') {
      return recordLog(
        'Precondition Failed',
        `Payment not completed for ${reg.reg_code} (Status: ${reg.status}). Check-in denied.`,
        reg
      );
    }

    if (reg.status === 'pending' || reg.status === 'cancelled' || reg.status === 'rejected') {
      return recordLog(
        'Precondition Failed',
        `Registration ${reg.reg_code} is not confirmed (Status: ${reg.status}).`,
        reg
      );
    }

    if (reg.status === 'checked_in' || reg.check_in_status === 'checked_in') {
      return recordLog(
        'Already Checked In',
        `Duplicate scan blocked: ${reg.user_name || reg.reg_code} already checked in at ${reg.checked_in_time || 'earlier'}.`,
        reg
      );
    }

    await eventsService.checkInRegistration(reg.id);
    return recordLog(
      'Verified',
      `Verified & Checked In: ${reg.user_name || reg.reg_code} (${reg.student_id || 'Student'}). Participation badge issued.`,
      reg
    );
  },

  async getAttendanceLogs(): Promise<AttendanceScanLog[]> {
    if (!ensureSupabase('getAttendanceLogs')) return [];
    return cachedRead('events:attendance_logs', ['registrations'], async () => {
      try {
        const { data, error } = await supabase
          .from('attendance_logs')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getAttendanceLogs') && data) {
          return data as AttendanceScanLog[];
        }
      } catch (e) {
        recordDbResult(e, 'getAttendanceLogs exception');
      }
      return [];
    });
  },
};
