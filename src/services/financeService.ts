import { supabase } from '../supabaseClient';
import { TransactionItem, RefundRequestItem, RegistrationItem } from '../types';
import { ensureSupabase, recordDbResult, emitChange, cachedRead } from './core';
import { adminService } from './adminService';

export const financeService = {
  // --- PAYMENTS & REFUNDS ---
  async getPayments(userId?: string): Promise<TransactionItem[]> {
    if (!ensureSupabase('getPayments')) return [];
    const list = await cachedRead<TransactionItem[]>('finance:payments', ['finance'], async () => {
      try {
        const { data, error } = await supabase.from('payments').select('*');
        if (recordDbResult(error, 'getPayments') && data) {
          return data as TransactionItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getPayments exception');
      }
      return [];
    });
    if (userId) {
      return list.filter((t) => !t.user_id || t.user_id === userId);
    }
    return list;
  },

  async updatePaymentStatus(id: string, status: TransactionItem['status']): Promise<boolean> {
    if (!ensureSupabase('updatePaymentStatus')) return false;
    try {
      const { error } = await supabase.from('payments').update({ status }).eq('id', id);
      const ok = recordDbResult(error, 'updatePaymentStatus');
      if (ok) emitChange('finance');
      return ok;
    } catch (e) {
      recordDbResult(e, 'updatePaymentStatus exception');
      return false;
    }
  },

  async createPayment(payment: TransactionItem): Promise<TransactionItem> {
    if (ensureSupabase('createPayment')) {
      try {
        const { error } = await supabase.from('payments').insert([payment]);
        recordDbResult(error, 'createPayment');
      } catch (e) {
        recordDbResult(e, 'createPayment exception');
      }
    }
    emitChange('finance');
    return payment;
  },

  async confirmPayment(params: {
    transactionId?: string;
    registrationId?: string;
    eventTitle?: string;
    amount?: number;
    userId?: string;
  }): Promise<{
    success: boolean;
    expired?: boolean;
    error?: string;
    transaction?: TransactionItem;
    registration?: RegistrationItem;
  }> {
    if (!ensureSupabase('confirmPayment')) {
      return { success: false, error: 'Supabase is not configured or unreachable.' };
    }

    const { transactionId, registrationId, eventTitle, amount, userId } = params;

    let existingTx: TransactionItem | null = null;
    if (transactionId) {
      const { data } = await supabase.from('payments').select('*').eq('id', transactionId).maybeSingle();
      if (data) existingTx = data as TransactionItem;
    }

    let targetReg: RegistrationItem | null = null;
    if (registrationId) {
      const { data } = await supabase
        .from('registrations')
        .select('*')
        .or(`id.eq.${registrationId},reg_code.eq.${registrationId}`)
        .maybeSingle();
      if (data) targetReg = data as RegistrationItem;
    } else if (existingTx?.reg_id) {
      const { data } = await supabase
        .from('registrations')
        .select('*')
        .eq('id', existingTx.reg_id)
        .maybeSingle();
      if (data) targetReg = data as RegistrationItem;
    }

    // Hold window check
    if (targetReg && targetReg.status === 'payment_pending' && targetReg.hold_expires_at) {
      if (new Date(targetReg.hold_expires_at).getTime() < Date.now()) {
        await supabase.from('registrations').update({ status: 'cancelled' }).eq('id', targetReg.id);
        if (existingTx) {
          await supabase.from('payments').update({ status: 'Expired' }).eq('id', existingTx.id);
        }
        emitChange('finance', 'registrations');
        return {
          success: false,
          expired: true,
          error: 'Your 10-minute payment hold window has expired and your reserved seat was released.',
        };
      }
    }

    const nowDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const receiptNo = existingTx?.receipt_no || `RCP-2026-${Math.floor(10000 + Math.random() * 90000)}`;

    let confirmedTx: TransactionItem;
    if (existingTx) {
      const { error } = await supabase
        .from('payments')
        .update({ status: 'Successful', receipt_no: receiptNo, date: nowDate })
        .eq('id', existingTx.id);
      if (!recordDbResult(error, 'confirmPayment update payment')) {
        return { success: false, error: 'Failed to update payment record in Supabase.' };
      }
      confirmedTx = { ...existingTx, status: 'Successful', receipt_no: receiptNo, date: nowDate };
    } else {
      const newTx: TransactionItem = {
        id: `tx-${Date.now()}`,
        receipt_no: receiptNo,
        event_id: targetReg?.event_id,
        reg_id: targetReg?.id,
        user_id: userId || targetReg?.user_id,
        event_title: eventTitle || targetReg?.event_title || 'Campus Event Ticket',
        club_name: targetReg?.club_name || 'Campus Club',
        amount: amount || 500,
        date: nowDate,
        status: 'Successful',
      };
      const { error } = await supabase.from('payments').insert([newTx]);
      if (!recordDbResult(error, 'confirmPayment insert payment')) {
        return { success: false, error: 'Failed to save payment receipt in Supabase.' };
      }
      confirmedTx = newTx;
    }

    if (targetReg) {
      let rpcSucceeded = false;
      try {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('verify_payment_and_confirm', {
          p_tx_id: confirmedTx.id,
          p_reg_id: targetReg.id,
        });
        if (!rpcErr && rpcRes?.success) {
          rpcSucceeded = true;
        } else if (!rpcErr && rpcRes?.expired) {
          emitChange('finance', 'registrations');
          return {
            success: false,
            expired: true,
            error: rpcRes.error || 'Payment hold expired.',
          };
        }
      } catch {
        // Direct table update below if RPC not present
      }

      if (!rpcSucceeded) {
        const { error: regErr } = await supabase
          .from('registrations')
          .update({ status: 'confirmed', hold_expires_at: null })
          .eq('id', targetReg.id);
        if (!recordDbResult(regErr, 'confirmPayment update registration')) {
          return { success: false, error: 'Failed to confirm registration in Supabase.' };
        }
      }
      targetReg = { ...targetReg, status: 'confirmed', hold_expires_at: undefined };
    }

    await adminService.addNotification({
      title: `Payment Recorded (Sandbox): ${confirmedTx.event_title}`,
      description: `Simulated receipt ${receiptNo} for LKR ${confirmedTx.amount.toLocaleString()} (test mode — no real charge). Seat confirmed and dynamic QR pass activated.`,
      timestamp: 'Just now',
      read: false,
      type: 'success',
      icon: 'receipt_long',
      link: '/my-qr',
      user_id: userId || targetReg?.user_id,
    });

    await adminService.logAuditEvent(
      `Sandbox Payment Recorded (${receiptNo}): ${confirmedTx.event_title}`,
      targetReg?.reg_code || receiptNo
    );

    emitChange('finance', 'registrations');
    return { success: true, transaction: confirmedTx, registration: targetReg || undefined };
  },

  async getRefundRequests(userId?: string): Promise<RefundRequestItem[]> {
    if (!ensureSupabase('getRefundRequests')) return [];
    const list = await cachedRead<RefundRequestItem[]>('finance:refunds', ['finance'], async () => {
      try {
        const { data, error } = await supabase
          .from('refund_requests')
          .select('*')
          .order('created_at', { ascending: false });
        if (recordDbResult(error, 'getRefundRequests') && data) {
          return data as RefundRequestItem[];
        }
      } catch (e) {
        recordDbResult(e, 'getRefundRequests exception');
      }
      return [];
    });
    if (userId) {
      return list.filter((r) => !r.user_id || r.user_id === userId);
    }
    return list;
  },

  async requestRefund(params: {
    tx: TransactionItem;
    reason: string;
    studentName: string;
    studentId: string;
    userId?: string;
  }): Promise<RefundRequestItem> {
    const refundCode = `RFD-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const req: RefundRequestItem = {
      id: `rfd-${Date.now()}`,
      refund_code: refundCode,
      tx_id: params.tx.id,
      receipt_no: params.tx.receipt_no,
      event_id: params.tx.event_id,
      event_title: params.tx.event_title,
      club_name: params.tx.club_name,
      user_id: params.userId,
      student_name: params.studentName,
      student_id: params.studentId,
      amount: params.tx.amount,
      reason: params.reason,
      status: 'Requested',
      requested_at: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };

    if (ensureSupabase('requestRefund')) {
      try {
        const { error: insErr } = await supabase.from('refund_requests').insert([req]);
        recordDbResult(insErr, 'requestRefund insert');
        const { error: updErr } = await supabase
          .from('payments')
          .update({ refund_id: refundCode })
          .eq('id', params.tx.id);
        recordDbResult(updErr, 'requestRefund update payment');
        await adminService.notifyRoles(
          ['organizer'],
          {
            title: `Refund Requested: ${params.tx.event_title}`,
            description: `${params.studentName} requested LKR ${params.tx.amount.toLocaleString()} (${refundCode}).`,
            type: 'warning',
            icon: 'payments',
            link: '/organizer/refunds',
          },
          { clubName: params.tx.club_name }
        );
      } catch (e) {
        recordDbResult(e, 'requestRefund exception');
      }
    }
    emitChange('finance');
    return req;
  },

  async processRefundDecision(
    id: string,
    status: 'Approved' | 'Completed' | 'Rejected',
    note: string
  ): Promise<boolean> {
    if (!ensureSupabase('processRefundDecision')) return false;

    const resolvedAt =
      status === 'Completed'
        ? new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : null;

    try {
      const { data: existing } = await supabase
        .from('refund_requests')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      const { error } = await supabase
        .from('refund_requests')
        .update({ status, officer_note: note, resolved_at: resolvedAt })
        .eq('id', id);

      if (!recordDbResult(error, 'processRefundDecision')) return false;

      if (status === 'Completed' && existing?.tx_id) {
        await supabase
          .from('payments')
          .update({ status: 'Refund Completed' })
          .eq('id', existing.tx_id);
      }

      if (existing?.user_id) {
        await adminService.addNotification({
          title: `Refund ${status}: ${existing.event_title}`,
          description: note
            ? `${existing.refund_code} — ${note}`
            : `Your refund request (${existing.refund_code}) was marked ${status}.`,
          timestamp: 'Just now',
          read: false,
          type: status === 'Rejected' ? 'error' : 'success',
          icon: 'currency_exchange',
          user_id: existing.user_id,
          link: '/refund-status',
        });
      }

      await adminService.logAuditEvent(
        `Refund Decision (${status}): ${existing?.refund_code || id}`,
        existing?.receipt_no || id
      );
      emitChange('finance');
      return true;
    } catch (e) {
      recordDbResult(e, 'processRefundDecision exception');
      return false;
    }
  },
};
