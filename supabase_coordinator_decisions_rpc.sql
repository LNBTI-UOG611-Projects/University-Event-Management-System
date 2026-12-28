-- =====================================================================
-- CAMPUSPULSE — COORDINATOR REVISION / REJECTION RPC MIGRATION
-- Run in Supabase SQL Editor (safe & idempotent; run AFTER supabase_governance_fix.sql).
--
-- Why this is needed:
-- supabase_governance_fix.sql revokes direct UPDATE on public.proposals for
-- coordinator/authority roles so all workflow transitions run through
-- SECURITY DEFINER RPCs. It defined `governance_endorse` and
-- `governance_authority_decide`, but did not include an RPC for Coordinator
-- "Request Revision" or "Reject". This adds `governance_coordinator_decide`.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.governance_coordinator_decide(
    p_proposal_id TEXT,
    p_decision TEXT,   -- 'Revision Requested' | 'Rejected'
    p_comment TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT := public.current_app_role();
    v_prop public.proposals%ROWTYPE;
    v_actor TEXT;
BEGIN
    IF v_role NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only the Lecturer Coordinator or Admin may request revision or reject.');
    END IF;

    SELECT * INTO v_prop FROM public.proposals WHERE id = p_proposal_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Proposal not found.');
    END IF;

    IF p_decision NOT IN ('Revision Requested', 'Rejected') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unsupported coordinator decision: ' || COALESCE(p_decision, 'NULL'));
    END IF;

    IF p_decision = 'Rejected' AND v_prop.status <> 'Pending Review' THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Rejection requires status "Pending Review" (current: ' || v_prop.status || ').');
    END IF;

    IF p_decision = 'Revision Requested' AND v_prop.status NOT IN ('Pending Review', 'Higher Authority') THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Requesting revision requires status "Pending Review" or "Higher Authority" (current: ' || v_prop.status || ').');
    END IF;

    v_actor := COALESCE(
        (SELECT full_name FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
        (SELECT full_name FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
        v_role
    );

    IF p_decision = 'Revision Requested' THEN
        UPDATE public.proposals SET
            status = 'Revision Requested',
            stage = 2,
            stage_label = 'Corrections Requested by Coordinator',
            comment = COALESCE(p_comment, comment)
        WHERE id = p_proposal_id;
    ELSE
        UPDATE public.proposals SET
            status = 'Rejected',
            stage = 2,
            stage_label = 'Rejected by Lecturer Coordinator',
            comment = COALESCE(p_comment, comment)
        WHERE id = p_proposal_id;
    END IF;

    INSERT INTO public.audit_logs (id, timestamp, actor, action, target)
    VALUES (
        'AUD-' || floor(random() * 9000 + 1000)::text,
        to_char(timezone('utc', now()), 'DD Mon YYYY · HH24:MI'),
        v_actor,
        CASE
            WHEN p_decision = 'Revision Requested' THEN 'Coordinator Requested Revision: ' || v_prop.title
            ELSE 'Coordinator Rejected Proposal: ' || v_prop.title
        END,
        v_prop.code
    );

    RETURN jsonb_build_object('success', true, 'status', p_decision);
END;
$$;

GRANT EXECUTE ON FUNCTION public.governance_coordinator_decide(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.governance_endorse(TEXT, TEXT[], TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.governance_authority_decide(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.governance_publish(TEXT) TO authenticated;
