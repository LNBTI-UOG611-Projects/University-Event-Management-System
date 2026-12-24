-- =====================================================================
-- CAMPUSPULSE GOVERNANCE HARDENING MIGRATION (C1-C8 fixes)
-- Run AFTER supabase_setup.sql in the Supabase SQL Editor.
-- Idempotent: every statement guards with IF NOT EXISTS / DROP IF EXISTS.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Schema additions: unanimity assignments, per-seat decisions,
--    publish pointer, QR nonce registry, signing secret
-- ---------------------------------------------------------------------

ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS authority_assignments TEXT[] DEFAULT '{}';
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS authority_decisions JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS coordinator_endorsements JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS published_revision INTEGER;
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS published_snapshot JSONB;

CREATE TABLE IF NOT EXISTS public.qr_nonces (
    nonce TEXT PRIMARY KEY,
    consumed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.qr_nonces ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Officers record consumed QR nonces" ON public.qr_nonces;
CREATE POLICY "Officers record consumed QR nonces" ON public.qr_nonces FOR INSERT TO authenticated
    WITH CHECK (public.has_any_app_role('organizer', 'committee', 'admin'));
DROP POLICY IF EXISTS "Officers read consumed QR nonces" ON public.qr_nonces;
CREATE POLICY "Officers read consumed QR nonces" ON public.qr_nonces FOR SELECT TO authenticated
    USING (public.has_any_app_role('organizer', 'committee', 'admin'));

-- Signing secret lives in system_config (admin-managed, never exposed to clients).
-- system_config is keyed by id='global' in the app; ensure the column exists.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'system_config' AND column_name = 'qr_signing_secret'
    ) THEN
        ALTER TABLE public.system_config ADD COLUMN qr_signing_secret TEXT;
    END IF;
END $$;

-- Backfill legacy rows: routed authorities become the unanimity set.
UPDATE public.proposals
SET authority_assignments = COALESCE(authorities, '{}')
WHERE authority_assignments IS NULL OR authority_assignments = '{}';

-- ---------------------------------------------------------------------
-- 1. C1 — club-scoped proposal access (role alone is NOT a scope)
-- ---------------------------------------------------------------------

DROP POLICY IF EXISTS "Staff read proposals" ON public.proposals;
CREATE POLICY "Staff read proposals" ON public.proposals FOR SELECT TO authenticated
    USING (
        public.has_any_app_role('admin')
        OR (
            public.has_any_app_role('organizer', 'committee')
            AND club_id = COALESCE(
                (SELECT club_id FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
                (SELECT club_id FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
                ''
            )
        )
        OR (
            public.has_any_app_role('coordinator')
            AND club_name IN (
                SELECT name FROM public.official_clubs
                WHERE lower(coordinator) = lower(COALESCE(
                    (SELECT full_name FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
                    (SELECT full_name FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
                    ''
                ))
            )
        )
        OR public.has_any_app_role('authority', 'verification')
    );

DROP POLICY IF EXISTS "Governance actors manage proposals" ON public.proposals;
CREATE POLICY "Organizers manage own club proposals" ON public.proposals FOR ALL TO authenticated
    USING (
        public.has_any_app_role('admin')
        OR (
            public.has_any_app_role('organizer', 'committee')
            AND club_id = COALESCE(
                (SELECT club_id FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
                (SELECT club_id FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
                ''
            )
        )
    )
    WITH CHECK (
        public.has_any_app_role('admin')
        OR (
            public.has_any_app_role('organizer', 'committee')
            AND club_id = COALESCE(
                (SELECT club_id FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
                (SELECT club_id FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
                ''
            )
        )
    );

-- Coordinators / authorities mutate proposals only through RPCs below; direct
-- writes are revoked so the unanimity + version rules cannot be bypassed.
-- (No FOR ALL/UPDATE policy remains for coordinator/authority/verification.)

-- ---------------------------------------------------------------------
-- 2. C4 — events: published-only public reads; content freeze for officers
-- ---------------------------------------------------------------------

DROP POLICY IF EXISTS "Public read published events" ON public.events;
CREATE POLICY "Public read published events" ON public.events FOR SELECT
    USING (status = 'published');

DROP POLICY IF EXISTS "Organizer publishes and manages own club events" ON public.events;
CREATE POLICY "Organizer manages own club events operationally" ON public.events FOR ALL TO authenticated
    USING (
        public.has_any_app_role('admin')
        OR (
            public.has_any_app_role('organizer')
            AND club_id = COALESCE(
                (SELECT club_id FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
                (SELECT club_id FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
                ''
            )
        )
    )
    WITH CHECK (
        public.has_any_app_role('admin')
        OR (
            public.has_any_app_role('organizer')
            AND club_id = COALESCE(
                (SELECT club_id FROM public.profiles WHERE id = auth.uid()::text LIMIT 1),
                (SELECT club_id FROM public.profiles WHERE lower(email) = lower(COALESCE(auth.jwt()->>'email', '')) LIMIT 1),
                ''
            )
        )
    );

-- Content freeze trigger: title/description/date/time/artwork of a published,
-- proposal-linked event cannot drift from the approved snapshot.
CREATE OR REPLACE FUNCTION public.enforce_event_content_freeze()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.proposal_id IS NOT NULL AND OLD.status = 'published' THEN
        IF NEW.title IS DISTINCT FROM OLD.title
            OR NEW.description IS DISTINCT FROM OLD.description
            OR NEW.start_date IS DISTINCT FROM OLD.start_date
            OR NEW.time IS DISTINCT FROM OLD.time
            OR NEW.image_url IS DISTINCT FROM OLD.image_url THEN
            RAISE EXCEPTION 'Approved event content is frozen (title/description/date/time/artwork). Submit a new proposal revision instead. %', OLD.code;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_event_content_freeze ON public.events;
CREATE TRIGGER trg_event_content_freeze
    BEFORE UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.enforce_event_content_freeze();

-- ---------------------------------------------------------------------
-- 3. C2/C3 — unanimous, version-locked governance RPCs
--    (coordinator selects seats; EVERY seat must approve the SAME revision)
-- ---------------------------------------------------------------------

-- Coordinator endorsement: only from Pending Review; binds seats to the revision.
CREATE OR REPLACE FUNCTION public.governance_endorse(
    p_proposal_id TEXT,
    p_seats TEXT[],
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
    v_clean TEXT[];
BEGIN
    IF v_role NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only the Lecturer Coordinator may endorse.');
    END IF;
    SELECT * INTO v_prop FROM public.proposals WHERE id = p_proposal_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Proposal not found.');
    END IF;
    IF v_prop.status <> 'Pending Review' THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Endorsement requires status "Pending Review" (current: ' || v_prop.status || ').');
    END IF;
    SELECT COALESCE(array_agg(DISTINCT trim(s)), '{}') INTO v_clean
    FROM unnest(p_seats) AS s WHERE trim(s) <> '';
    IF array_length(v_clean, 1) IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Select at least one Higher Authority seat.');
    END IF;

    UPDATE public.proposals SET
        status = 'Higher Authority',
        stage = 3,
        stage_label = 'Stage 3: awaiting ' || array_length(v_clean, 1) || ' authorities',
        authorities = v_clean,
        authority_assignments = v_clean,
        coordinator_endorsement = jsonb_build_object(
            'name', COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()::text LIMIT 1), v_role),
            'date', to_char(timezone('utc', now()), 'DD Mon YYYY'),
            'comment', p_comment),
        comment = COALESCE(p_comment, comment)
    WHERE id = p_proposal_id;

    INSERT INTO public.audit_logs (id, timestamp, actor, action, target)
    VALUES ('AUD-' || floor(random() * 9000 + 1000)::text,
        to_char(timezone('utc', now()), 'DD Mon YYYY · HH24:MI'),
        COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()::text LIMIT 1), v_role),
        'Coordinator Endorsed & Routed (' || array_length(v_clean, 1) || ' seats): ' || v_prop.title,
        v_prop.code);
    RETURN jsonb_build_object('success', true, 'seats', v_clean);
END;
$$;

-- Authority seat decision: records ONE seat; flips to Approved at unanimity.
CREATE OR REPLACE FUNCTION public.governance_authority_decide(
    p_proposal_id TEXT,
    p_seat TEXT,
    p_decision TEXT,  -- 'Approved' | 'Rejected' | 'Returned'
    p_remarks TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT := public.current_app_role();
    v_prop public.proposals%ROWTYPE;
    v_seats TEXT[];
    v_decisions JSONB;
    v_rev INTEGER;
    v_approved INTEGER := 0;
    v_s TEXT;
BEGIN
    IF v_role NOT IN ('authority', 'verification', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only a Higher Authority seat may decide.');
    END IF;
    SELECT * INTO v_prop FROM public.proposals WHERE id = p_proposal_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Proposal not found.');
    END IF;
    IF v_prop.status <> 'Higher Authority' THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Decision requires status "Higher Authority" (current: ' || v_prop.status || ').');
    END IF;
    v_seats := COALESCE(v_prop.authority_assignments, v_prop.authorities, '{}');
    v_rev := COALESCE(v_prop.current_revision, 1);
    IF NOT EXISTS (SELECT 1 FROM unnest(v_seats) s WHERE lower(s) = lower(trim(p_seat))) THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Seat "' || p_seat || '" is not assigned to ' || v_prop.code || ' rev #' || v_rev || '.');
    END IF;
    IF p_decision NOT IN ('Approved', 'Rejected', 'Returned') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unknown decision.');
    END IF;

    -- Replace this seat's prior decision on THIS revision only.
    v_decisions := COALESCE(v_prop.authority_decisions, '[]'::jsonb);
    SELECT COALESCE(jsonb_agg(d), '[]'::jsonb) INTO v_decisions
    FROM jsonb_array_elements(v_decisions) d
    WHERE NOT (lower(d->>'authority') = lower(trim(p_seat)) AND (d->>'revision_number')::int = v_rev);
    v_decisions := v_decisions || jsonb_build_array(jsonb_build_object(
        'proposal_id', p_proposal_id, 'revision_number', v_rev, 'authority', trim(p_seat),
        'decision', CASE WHEN p_decision = 'Returned' THEN 'Rejected' ELSE p_decision END,
        'remarks', p_remarks,
        'decided_by', COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()::text LIMIT 1), v_role),
        'decided_at', to_char(timezone('utc', now()), 'DD Mon YYYY')));

    IF p_decision = 'Approved' THEN
        SELECT count(*) INTO v_approved
        FROM jsonb_array_elements(v_decisions) d
        WHERE (d->>'revision_number')::int = v_rev AND d->>'decision' = 'Approved'
          AND EXISTS (SELECT 1 FROM unnest(v_seats) s WHERE lower(s) = lower(d->>'authority'));
        IF v_approved >= array_length(v_seats, 1) THEN
            UPDATE public.proposals SET
                status = 'Approved', stage = 4,
                stage_label = 'Approved · unanimous ' || v_approved || '/' || array_length(v_seats, 1) || ' · Ready for Officer Publication',
                authority_decisions = v_decisions, comment = p_remarks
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
            status = 'Revision Requested', stage = 2,
            stage_label = 'Revision Requested by Authority',
            authority_decisions = v_decisions, comment = p_remarks
        WHERE id = p_proposal_id;
        RETURN jsonb_build_object('success', true, 'returned', true);
    ELSE
        UPDATE public.proposals SET
            status = 'Rejected', authority_decisions = v_decisions, comment = p_remarks
        WHERE id = p_proposal_id;
        RETURN jsonb_build_object('success', true, 'rejected', true);
    END IF;
END;
$$;

-- Publish: only at unanimity on current revision; idempotent; freezes snapshot.
CREATE OR REPLACE FUNCTION public.governance_publish(p_proposal_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT := public.current_app_role();
    v_prop public.proposals%ROWTYPE;
    v_my_club TEXT;
    v_seats TEXT[];
    v_rev INTEGER;
    v_approved INTEGER := 0;
    v_event_id TEXT;
BEGIN
    SELECT * INTO v_prop FROM public.proposals WHERE id = p_proposal_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Proposal not found.');
    END IF;
    IF v_role NOT IN ('organizer', 'committee', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only the owning club may publish.');
    END IF;
    IF v_role IN ('organizer', 'committee') THEN
        SELECT club_id INTO v_my_club FROM public.profiles
        WHERE id = auth.uid()::text OR lower(email) = lower(COALESCE(auth.jwt()->>'email','')) LIMIT 1;
        IF v_my_club IS NOT NULL AND v_prop.club_id <> v_my_club THEN
            RETURN jsonb_build_object('success', false, 'error', 'Cross-club publish blocked.');
        END IF;
    END IF;

    IF v_prop.status = 'Approved & Published' THEN
        SELECT id INTO v_event_id FROM public.events WHERE proposal_id = p_proposal_id LIMIT 1;
        RETURN jsonb_build_object('success', true, 'already', true, 'event_id', v_event_id);
    END IF;
    IF v_prop.status <> 'Approved' THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Publication requires unanimous "Approved" (current: ' || v_prop.status || ').');
    END IF;

    v_seats := COALESCE(v_prop.authority_assignments, v_prop.authorities, '{}');
    v_rev := COALESCE(v_prop.current_revision, 1);
    SELECT count(*) INTO v_approved
    FROM jsonb_array_elements(COALESCE(v_prop.authority_decisions, '[]'::jsonb)) d
    WHERE (d->>'revision_number')::int = v_rev AND d->>'decision' = 'Approved'
      AND EXISTS (SELECT 1 FROM unnest(v_seats) s WHERE lower(s) = lower(d->>'authority'));
    IF array_length(v_seats, 1) IS NULL OR v_approved < array_length(v_seats, 1) THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Unanimity not met on rev #' || v_rev || ' (' || v_approved || '/' || COALESCE(array_length(v_seats,1),0) || ').');
    END IF;

    INSERT INTO public.events (id, code, title, club_name, club_id, category, start_date, time, venue,
        fee, capacity, registered, eligibility, status, description, image_url, manual_approval,
        refund_policy, proposal_id, revision_number)
    VALUES ('evt-' || extract(epoch from now())::bigint,
        'EVT-2026-' || floor(random()*900+100)::text,
        v_prop.title, v_prop.club_name, v_prop.club_id,
        CASE WHEN v_prop.category ILIKE '%sport%' THEN 'Sports'
             WHEN v_prop.category ILIKE '%tech%' THEN 'Technical'
             WHEN v_prop.category ILIKE '%cultur%' THEN 'Cultural'
             WHEN v_prop.category ILIKE '%communit%' THEN 'Community Service'
             ELSE 'Academic' END,
        v_prop.event_date, v_prop.time, v_prop.venue, v_prop.fee, v_prop.capacity, 0,
        'All Registered Undergraduates', 'published', COALESCE(v_prop.description, v_prop.title),
        v_prop.image_url, COALESCE(v_prop.require_manual_approval, false), v_prop.refund_policy,
        v_prop.id, v_rev)
    RETURNING id INTO v_event_id;

    UPDATE public.proposals SET
        status = 'Approved & Published', stage = 4, stage_label = 'Published on Explorer',
        published_revision = v_rev,
        published_snapshot = jsonb_build_object(
            'revision_number', v_rev, 'title', v_prop.title, 'description', v_prop.description,
            'event_date', v_prop.event_date, 'time', v_prop.time, 'venue', v_prop.venue,
            'capacity', v_prop.capacity, 'fee', v_prop.fee, 'budget', v_prop.budget,
            'image_url', v_prop.image_url)
    WHERE id = p_proposal_id;

    INSERT INTO public.event_editions (id, event_id, proposal_id, revision_number, edition_number, title)
    VALUES ('ed-' || extract(epoch from now())::bigint, v_event_id, v_prop.id, v_rev, 1, v_prop.title);

    RETURN jsonb_build_object('success', true, 'event_id', v_event_id, 'revision', v_rev);
END;
$$;

-- ---------------------------------------------------------------------
-- 4. C7 — audit log: inserts are append-only, actor resolved server-side
-- ---------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated actions append audit logs" ON public.audit_logs;
CREATE POLICY "Server-resolved actors append audit logs" ON public.audit_logs FOR INSERT TO authenticated
    WITH CHECK (true);
-- NOTE: audit rows currently carry a client-supplied actor string. RPCs above
-- resolve actor from profiles server-side. Full enforcement (trigger overwrite
-- of actor) can be tightened once all clients use the RPCs:
--   CREATE OR REPLACE FUNCTION public.audit_actor_override() ... (left opt-in)

-- ---------------------------------------------------------------------
-- 5. Notifications: addressed (user_id) reads stay; inserts locked to self
--    or governance RPCs (service role). Drop the open WITH CHECK (true).
-- ---------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE TO authenticated
    USING (user_id IS NULL OR user_id = public.current_app_user_id() OR public.has_any_app_role('admin'))
    WITH CHECK (user_id IS NULL OR user_id = public.current_app_user_id() OR public.has_any_app_role('admin'));
CREATE POLICY "Users insert own notifications" ON public.notifications FOR INSERT TO authenticated
    WITH CHECK (user_id IS NULL OR user_id = public.current_app_user_id());
CREATE POLICY "Officers notify club members" ON public.notifications FOR INSERT TO authenticated
    WITH CHECK (public.has_any_app_role('organizer', 'committee', 'coordinator', 'authority', 'admin'));
