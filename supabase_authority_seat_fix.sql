CREATE OR REPLACE FUNCTION public.governance_authority_decide(
    p_proposal_id TEXT,
    p_seat TEXT,
    p_decision TEXT,
    p_remarks TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT := public.current_app_role();
    v_profile RECORD;
    v_prop public.proposals%ROWTYPE;
    v_seats TEXT[];
    v_decisions JSONB;
    v_rev INTEGER;
    v_approved INTEGER := 0;
    v_seat_norm TEXT := lower(trim(COALESCE(p_seat, '')));
    v_external_seat CONSTANT TEXT := 'external-approval verification staff';
    v_owns_seat BOOLEAN := false;
BEGIN
    IF v_role = 'inactive_custom_role' OR v_role = 'anonymous' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Access blocked: account role is inactive or unauthorized.');
    END IF;

    IF v_role = 'admin' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Central Admin cannot decide Higher Authority seats.');
    END IF;

    IF v_role NOT IN ('authority', 'verification') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only Higher Authority or Verification Staff may decide this seat.');
    END IF;

    IF v_seat_norm = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authority seat identity is required.');
    END IF;

    SELECT id, email, full_name, department
    INTO v_profile
    FROM public.profiles
    WHERE id = auth.uid()::text
       OR lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Caller profile not found.');
    END IF;

    IF v_role = 'verification' THEN
        IF v_seat_norm <> v_external_seat THEN
            RETURN jsonb_build_object('success', false, 'error', 'Verification staff may only decide the External-Approval Verification Staff seat.');
        END IF;
    ELSIF v_role = 'authority' THEN
        IF v_seat_norm = v_external_seat THEN
            RETURN jsonb_build_object('success', false, 'error', 'Higher Authority users cannot decide the External-Approval Verification Staff seat.');
        END IF;

        v_owns_seat := (
            v_profile.department IS NOT NULL
            AND lower(trim(v_profile.department)) = v_seat_norm
        ) OR EXISTS (
            SELECT 1
            FROM public.role_assignments ra
            WHERE (
                ra.user_id = v_profile.id
                OR lower(COALESCE(ra.email, '')) = lower(COALESCE(v_profile.email, ''))
            )
            AND ra.status = 'Active'
            AND EXISTS (
                SELECT 1
                FROM unnest(string_to_array(COALESCE(ra.scope, ''), ',')) sc
                WHERE lower(trim(sc)) = v_seat_norm
            )
        );

        IF NOT v_owns_seat THEN
            RETURN jsonb_build_object('success', false, 'error', 'Seat "' || trim(p_seat) || '" is not assigned to this authority user.');
        END IF;
    END IF;

    SELECT * INTO v_prop FROM public.proposals WHERE id = p_proposal_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Proposal not found.');
    END IF;

    IF v_prop.status <> 'Higher Authority' THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Decision requires status "Higher Authority" (current: ' || v_prop.status || ').');
    END IF;

    v_seats := COALESCE(NULLIF(v_prop.authority_assignments, '{}'), v_prop.authorities, '{}');
    v_rev := COALESCE(v_prop.current_revision, 1);

    IF NOT EXISTS (SELECT 1 FROM unnest(v_seats) s WHERE lower(trim(s)) = v_seat_norm) THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Seat "' || trim(p_seat) || '" is not assigned to ' || v_prop.code || ' rev #' || v_rev || '.');
    END IF;

    IF p_decision NOT IN ('Approved', 'Rejected', 'Returned') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unknown decision.');
    END IF;

    v_decisions := COALESCE(v_prop.authority_decisions, '[]'::jsonb);
    SELECT COALESCE(jsonb_agg(d), '[]'::jsonb) INTO v_decisions
    FROM jsonb_array_elements(v_decisions) d
    WHERE NOT (lower(trim(d->>'authority')) = v_seat_norm AND (d->>'revision_number')::int = v_rev);

    v_decisions := v_decisions || jsonb_build_array(jsonb_build_object(
        'proposal_id', p_proposal_id,
        'revision_number', v_rev,
        'authority', trim(p_seat),
        'decision', CASE WHEN p_decision = 'Returned' THEN 'Rejected' ELSE p_decision END,
        'remarks', p_remarks,
        'decided_by', COALESCE(v_profile.full_name, v_role),
        'decided_at', to_char(timezone('utc', now()), 'DD Mon YYYY')
    ));

    IF p_decision = 'Approved' THEN
        SELECT count(*) INTO v_approved
        FROM jsonb_array_elements(v_decisions) d
        WHERE (d->>'revision_number')::int = v_rev
          AND d->>'decision' = 'Approved'
          AND EXISTS (SELECT 1 FROM unnest(v_seats) s WHERE lower(trim(s)) = lower(trim(d->>'authority')));

        IF v_approved >= array_length(v_seats, 1) THEN
            UPDATE public.proposals SET
                status = 'Approved',
                stage = 4,
                stage_label = 'Approved · unanimous ' || v_approved || '/' || array_length(v_seats, 1) || ' · Ready for Officer Publication',
                authority_decisions = v_decisions,
                comment = p_remarks
            WHERE id = p_proposal_id;
            RETURN jsonb_build_object('success', true, 'complete', true, 'approved', v_approved, 'required', array_length(v_seats, 1));
        ELSE
            UPDATE public.proposals SET
                stage_label = 'Stage 3: awaiting ' || (array_length(v_seats, 1) - v_approved) || ' more (' || v_approved || '/' || array_length(v_seats, 1) || ')',
                authority_decisions = v_decisions
            WHERE id = p_proposal_id;
            RETURN jsonb_build_object('success', true, 'complete', false, 'approved', v_approved, 'required', array_length(v_seats, 1));
        END IF;
    ELSIF p_decision = 'Returned' THEN
        UPDATE public.proposals SET
            status = 'Revision Requested',
            stage = 2,
            stage_label = 'Revision Requested by Authority',
            authority_decisions = v_decisions,
            comment = p_remarks
        WHERE id = p_proposal_id;
        RETURN jsonb_build_object('success', true, 'returned', true);
    ELSE
        UPDATE public.proposals SET
            status = 'Rejected',
            authority_decisions = v_decisions,
            comment = p_remarks
        WHERE id = p_proposal_id;
        RETURN jsonb_build_object('success', true, 'rejected', true);
    END IF;
END;
$$;
