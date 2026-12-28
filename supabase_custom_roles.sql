CREATE TABLE IF NOT EXISTS public.role_definitions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    base_workspace TEXT NOT NULL,
    is_system BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT role_definitions_name_nonempty CHECK (length(trim(name)) > 0),
    CONSTRAINT role_definitions_description_nonempty CHECK (length(trim(description)) > 0),
    CONSTRAINT role_definitions_base_workspace_check CHECK (
        (is_system = true AND base_workspace IN ('student', 'organizer', 'committee', 'coordinator', 'authority', 'verification', 'admin'))
        OR (is_system = false AND base_workspace IN ('student', 'organizer', 'committee', 'coordinator', 'authority', 'verification'))
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS role_definitions_name_lower_uidx
    ON public.role_definitions (lower(trim(name)));

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS custom_role_id TEXT REFERENCES public.role_definitions(id);

ALTER TABLE public.role_assignments
    ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES public.profiles(id);

ALTER TABLE public.role_assignments
    ADD COLUMN IF NOT EXISTS role_definition_id TEXT REFERENCES public.role_definitions(id);

CREATE OR REPLACE FUNCTION public.guard_role_definitions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_allow_seed BOOLEAN := COALESCE(current_setting('campuspulse.allow_system_seed', true), '') = 'true';
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.name := trim(NEW.name);
        NEW.description := trim(NEW.description);
        IF NEW.is_system AND NOT v_allow_seed THEN
            RAISE EXCEPTION 'System roles cannot be created via client operations.';
        END IF;
        IF NOT NEW.is_system AND NEW.base_workspace = 'admin' THEN
            RAISE EXCEPTION 'Custom roles cannot use admin as base_workspace.';
        END IF;
        IF length(NEW.name) = 0 THEN
            RAISE EXCEPTION 'Role name is required.';
        END IF;
        IF length(NEW.description) = 0 THEN
            RAISE EXCEPTION 'Role description is required.';
        END IF;
        NEW.created_at := COALESCE(NEW.created_at, timezone('utc', now()));
        NEW.updated_at := timezone('utc', now());
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF OLD.is_system AND NOT v_allow_seed THEN
            RAISE EXCEPTION 'System roles are locked and cannot be modified.';
        END IF;
        IF NEW.id <> OLD.id THEN
            RAISE EXCEPTION 'Role id cannot be changed.';
        END IF;
        IF NEW.is_system <> OLD.is_system THEN
            RAISE EXCEPTION 'System role flag cannot be changed.';
        END IF;
        IF NEW.base_workspace <> OLD.base_workspace THEN
            RAISE EXCEPTION 'base_workspace cannot be changed after a role is created.';
        END IF;
        NEW.name := trim(NEW.name);
        NEW.description := trim(NEW.description);
        IF length(NEW.name) = 0 THEN
            RAISE EXCEPTION 'Role name is required.';
        END IF;
        IF length(NEW.description) = 0 THEN
            RAISE EXCEPTION 'Role description is required.';
        END IF;
        NEW.updated_at := timezone('utc', now());
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.is_system THEN
            RAISE EXCEPTION 'System roles are locked and cannot be deleted.';
        END IF;
        IF EXISTS (SELECT 1 FROM public.profiles WHERE custom_role_id = OLD.id) THEN
            RAISE EXCEPTION 'Cannot delete a custom role assigned to existing profiles.';
        END IF;
        IF EXISTS (SELECT 1 FROM public.role_assignments WHERE role_definition_id = OLD.id) THEN
            RAISE EXCEPTION 'Cannot delete a custom role referenced by role assignments.';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_role_definitions ON public.role_definitions;
CREATE TRIGGER trg_guard_role_definitions
    BEFORE INSERT OR UPDATE OR DELETE ON public.role_definitions
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_role_definitions();

DO $$
BEGIN
    PERFORM set_config('campuspulse.allow_system_seed', 'true', true);

    INSERT INTO public.role_definitions (id, name, description, base_workspace, is_system, is_active, created_by)
    VALUES
        ('sys-student', 'Student', 'Browse published events, register, pay in sandbox, use QR passes, manage memberships and badges.', 'student', true, true, 'system'),
        ('sys-organizer', 'Club Organizer', 'Submit event proposals, publish approved events, manage club registrations, attendance scanning, refunds and members.', 'organizer', true, true, 'system'),
        ('sys-committee', 'Committee Member', 'Read-only advisory tracker for own club proposals and committee sign-off status.', 'committee', true, true, 'system'),
        ('sys-coordinator', 'Lecturer Coordinator', 'Gate 1 review queue for assigned clubs, endorse and route proposals to Higher Authority seats.', 'coordinator', true, true, 'system'),
        ('sys-authority', 'Higher Authority', 'Gate 2 approval stages and decision history for assigned authority seats.', 'authority', true, true, 'system'),
        ('sys-verification', 'External Verification Staff', 'Review and clear external sponsor, venue and clearance documentation.', 'verification', true, true, 'system'),
        ('sys-admin', 'Central Admin', 'Manage official club charters, roles, payment merchants, QR devices, student roster, config and audit logs.', 'admin', true, true, 'system')
    ON CONFLICT (id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (
            SELECT CASE
                WHEN p.custom_role_id IS NULL THEN p.role
                WHEN rd.id IS NULL OR rd.is_active = false OR rd.base_workspace = 'admin' THEN 'inactive_custom_role'
                ELSE rd.base_workspace
            END
            FROM public.profiles p
            LEFT JOIN public.role_definitions rd ON rd.id = p.custom_role_id
            WHERE p.id = auth.uid()::text
               OR lower(p.email) = lower(COALESCE(auth.jwt()->>'email', ''))
            LIMIT 1
        ),
        'anonymous'
    );
$$;

CREATE OR REPLACE FUNCTION public.has_any_app_role(VARIADIC allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.current_app_role() = ANY(allowed_roles);
$$;

CREATE OR REPLACE FUNCTION public.is_active_app_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.current_app_role() NOT IN ('anonymous', 'inactive_custom_role');
$$;

CREATE OR REPLACE FUNCTION public.guard_profile_role_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role_def public.role_definitions%ROWTYPE;
    v_is_admin BOOLEAN := public.has_any_app_role('admin');
BEGIN
    IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
        IF TG_OP = 'INSERT' THEN
            IF NEW.role <> 'student' OR NEW.custom_role_id IS NOT NULL THEN
                RAISE EXCEPTION 'Only Central Admin can assign roles or custom roles.';
            END IF;
        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.role IS DISTINCT FROM OLD.role OR NEW.custom_role_id IS DISTINCT FROM OLD.custom_role_id THEN
                RAISE EXCEPTION 'Only Central Admin can modify profiles.role or profiles.custom_role_id.';
            END IF;
        END IF;
    END IF;

    IF NEW.custom_role_id IS NOT NULL THEN
        SELECT * INTO v_role_def FROM public.role_definitions WHERE id = NEW.custom_role_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Referenced custom role does not exist.';
        END IF;
        IF v_role_def.is_system THEN
            RAISE EXCEPTION 'profiles.custom_role_id cannot reference a system role.';
        END IF;
        IF v_role_def.base_workspace = 'admin' THEN
            RAISE EXCEPTION 'Custom roles cannot grant the admin workspace.';
        END IF;
        IF (TG_OP = 'INSERT' OR NEW.custom_role_id IS DISTINCT FROM OLD.custom_role_id) AND NOT v_role_def.is_active THEN
            RAISE EXCEPTION 'Cannot assign an inactive custom role.';
        END IF;
        IF NEW.role <> v_role_def.base_workspace THEN
            RAISE EXCEPTION 'profiles.role must match custom role base_workspace.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_role_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_role_fields
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_profile_role_fields();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT;
BEGIN
    v_role := COALESCE(NULLIF(NEW.raw_app_meta_data->>'role', ''), 'student');
    IF v_role NOT IN ('student', 'organizer', 'committee', 'coordinator', 'authority', 'verification', 'admin') THEN
        v_role := 'student';
    END IF;

    INSERT INTO public.profiles (
        id, email, full_name, role, custom_role_id, student_id, staff_id, faculty, department, club_id, club_name, avatar_initials
    )
    VALUES (
        NEW.id::text,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        v_role,
        NULL,
        NEW.raw_user_meta_data->>'student_id',
        NEW.raw_user_meta_data->>'staff_id',
        NEW.raw_user_meta_data->>'faculty',
        NEW.raw_user_meta_data->>'department',
        NEW.raw_user_meta_data->>'club_id',
        NEW.raw_user_meta_data->>'club_name',
        UPPER(LEFT(COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), 2))
    )
    ON CONFLICT (email) DO NOTHING;

    RETURN NEW;
END;
$$;

ALTER TABLE public.role_definitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read role definitions" ON public.role_definitions;
DROP POLICY IF EXISTS "Admin manages custom role definitions" ON public.role_definitions;

CREATE POLICY "Authenticated users read role definitions"
ON public.role_definitions FOR SELECT
TO authenticated
USING (
    public.has_any_app_role('admin')
    OR public.is_active_app_user()
);

CREATE POLICY "Admin manages custom role definitions"
ON public.role_definitions FOR ALL
TO authenticated
USING (public.has_any_app_role('admin'))
WITH CHECK (public.has_any_app_role('admin'));

DROP POLICY IF EXISTS "Authenticated users read own or admin reads all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users insert own student profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile without escalating role" ON public.profiles;

CREATE POLICY "Authenticated users read own or admin reads all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (
    public.has_any_app_role('admin')
    OR (
        public.is_active_app_user()
        AND (
            id = auth.uid()::text
            OR lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
            OR public.has_any_app_role('coordinator', 'authority', 'organizer', 'verification')
        )
    )
);

CREATE POLICY "Users insert own student profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (
    public.has_any_app_role('admin')
    OR (
        public.current_app_role() <> 'inactive_custom_role'
        AND id = auth.uid()::text
        AND lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
        AND role = 'student'
        AND custom_role_id IS NULL
    )
);

CREATE POLICY "Users update own profile without escalating role"
ON public.profiles FOR UPDATE
TO authenticated
USING (
    public.has_any_app_role('admin')
    OR (
        public.is_active_app_user()
        AND (
            id = auth.uid()::text
            OR lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
        )
    )
)
WITH CHECK (
    public.has_any_app_role('admin')
    OR (
        public.is_active_app_user()
        AND (
            id = auth.uid()::text
            OR lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
        )
        AND role = (
            SELECT p.role FROM public.profiles p
            WHERE p.id = profiles.id
            LIMIT 1
        )
        AND custom_role_id IS NOT DISTINCT FROM (
            SELECT p.custom_role_id FROM public.profiles p
            WHERE p.id = profiles.id
            LIMIT 1
        )
    )
);

DROP POLICY IF EXISTS "Authenticated read own or admin reads roles" ON public.role_assignments;
DROP POLICY IF EXISTS "Admin manages role assignments" ON public.role_assignments;

CREATE POLICY "Authenticated read own or admin reads roles"
ON public.role_assignments FOR SELECT
TO authenticated
USING (
    public.has_any_app_role('admin')
    OR (
        public.is_active_app_user()
        AND (
            user_id = public.current_app_user_id()
            OR lower(COALESCE(email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
        )
    )
);

CREATE POLICY "Admin manages role assignments"
ON public.role_assignments FOR ALL
TO authenticated
USING (public.has_any_app_role('admin'))
WITH CHECK (public.has_any_app_role('admin'));

DROP POLICY IF EXISTS "Authenticated read club members" ON public.club_members;
CREATE POLICY "Authenticated read club members"
ON public.club_members FOR SELECT
TO authenticated
USING (public.is_active_app_user());

DROP POLICY IF EXISTS "Staff read official clubs" ON public.official_clubs;
CREATE POLICY "Staff read official clubs"
ON public.official_clubs FOR SELECT
TO authenticated
USING (public.is_active_app_user());

DROP POLICY IF EXISTS "Users see own registrations or officers see event roster" ON public.registrations;
CREATE POLICY "Users see own registrations or officers see event roster"
ON public.registrations FOR SELECT
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR lower(COALESCE(user_email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
        OR public.has_any_app_role('organizer', 'committee', 'coordinator', 'admin')
    )
);

DROP POLICY IF EXISTS "Students create own registrations" ON public.registrations;
CREATE POLICY "Students create own registrations"
ON public.registrations FOR INSERT
TO authenticated
WITH CHECK (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'admin')
    )
);

DROP POLICY IF EXISTS "Users cancel own or officers update registrations" ON public.registrations;
CREATE POLICY "Users cancel own or officers update registrations"
ON public.registrations FOR UPDATE
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR lower(COALESCE(user_email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
        OR public.has_any_app_role('organizer', 'committee')
    )
)
WITH CHECK (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR lower(COALESCE(user_email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
        OR public.has_any_app_role('organizer', 'committee')
    )
);

DROP POLICY IF EXISTS "Users see own payments or finance officers see all" ON public.payments;
CREATE POLICY "Users see own payments or finance officers see all"
ON public.payments FOR SELECT
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'committee', 'admin')
    )
);

DROP POLICY IF EXISTS "Authenticated users manage own payments" ON public.payments;
CREATE POLICY "Authenticated users manage own payments"
ON public.payments FOR ALL
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'committee', 'admin')
    )
)
WITH CHECK (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'committee', 'admin')
    )
);

DROP POLICY IF EXISTS "Users see own or broadcast notifications" ON public.notifications;
CREATE POLICY "Users see own or broadcast notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id IS NULL
        OR user_id = public.current_app_user_id()
        OR public.has_any_app_role('admin')
    )
);

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
ON public.notifications FOR UPDATE
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id IS NULL
        OR user_id = public.current_app_user_id()
        OR public.has_any_app_role('admin')
    )
)
WITH CHECK (
    public.is_active_app_user()
    AND (
        user_id IS NULL
        OR user_id = public.current_app_user_id()
        OR public.has_any_app_role('admin')
    )
);

DROP POLICY IF EXISTS "Users insert own notifications" ON public.notifications;
CREATE POLICY "Users insert own notifications"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (
    public.is_active_app_user()
    AND (
        user_id IS NULL
        OR user_id = public.current_app_user_id()
    )
);

DROP POLICY IF EXISTS "Users see own badges" ON public.badges;
CREATE POLICY "Users see own badges"
ON public.badges FOR SELECT
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id IS NULL
        OR user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'admin')
    )
);

DROP POLICY IF EXISTS "Students see own refunds or officers see all" ON public.refund_requests;
CREATE POLICY "Students see own refunds or officers see all"
ON public.refund_requests FOR SELECT
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'committee', 'admin')
    )
);

DROP POLICY IF EXISTS "Students request refunds and officers process" ON public.refund_requests;
CREATE POLICY "Students request refunds and officers process"
ON public.refund_requests FOR ALL
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'committee', 'admin')
    )
)
WITH CHECK (
    public.is_active_app_user()
    AND (
        user_id = public.current_app_user_id()
        OR public.has_any_app_role('organizer', 'committee', 'admin')
    )
);

DROP POLICY IF EXISTS "Users manage own support requests or admin all" ON public.support_requests;
CREATE POLICY "Users manage own support requests or admin all"
ON public.support_requests FOR ALL
TO authenticated
USING (
    public.is_active_app_user()
    AND (
        lower(user_email) = lower(COALESCE(auth.jwt()->>'email', ''))
        OR public.has_any_app_role('admin')
    )
)
WITH CHECK (
    public.is_active_app_user()
    AND (
        lower(user_email) = lower(COALESCE(auth.jwt()->>'email', ''))
        OR public.has_any_app_role('admin')
    )
);

DROP POLICY IF EXISTS "Server-resolved actors append audit logs" ON public.audit_logs;
CREATE POLICY "Server-resolved actors append audit logs"
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (public.is_active_app_user());

CREATE OR REPLACE FUNCTION public.register_student_for_event(
    p_id TEXT,
    p_reg_code TEXT,
    p_event_id TEXT,
    p_user_id TEXT,
    p_user_name TEXT,
    p_student_id TEXT,
    p_user_email TEXT,
    p_activity TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_event public.events%ROWTYPE;
    v_existing INTEGER;
    v_status TEXT;
    v_hold TIMESTAMPTZ;
BEGIN
    IF NOT public.is_active_app_user() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Access blocked: account role is inactive or unauthorized.');
    END IF;

    SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Event not found.');
    END IF;

    IF v_event.status <> 'published' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Event registration is not open (' || v_event.status || ').');
    END IF;

    IF v_event.registered >= v_event.capacity THEN
        RETURN jsonb_build_object('success', false, 'error', 'Event capacity is full.');
    END IF;

    SELECT count(*) INTO v_existing
    FROM public.registrations
    WHERE event_id = p_event_id
      AND (user_id = p_user_id OR lower(COALESCE(user_email, '')) = lower(COALESCE(p_user_email, '')))
      AND status NOT IN ('cancelled', 'rejected');

    IF v_existing > 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'You already have an active registration for this event.');
    END IF;

    IF v_event.manual_approval THEN
        v_status := 'pending';
        v_hold := NULL;
    ELSIF v_event.fee > 0 THEN
        v_status := 'payment_pending';
        v_hold := timezone('utc', now()) + make_interval(mins => COALESCE(v_event.hold_minutes, 10));
    ELSE
        v_status := 'confirmed';
        v_hold := NULL;
    END IF;

    INSERT INTO public.registrations (
        id, reg_code, event_id, event_title, club_name, user_id, user_name, student_id,
        user_email, activity, date, time, venue, status, fee, image_url, check_in_status, hold_expires_at
    ) VALUES (
        p_id, p_reg_code, v_event.id, v_event.title, v_event.club_name, p_user_id, p_user_name, p_student_id,
        p_user_email, p_activity, v_event.start_date, v_event.time, v_event.venue, v_status, v_event.fee,
        v_event.image_url, 'not_checked_in', v_hold
    );

    IF NOT v_event.manual_approval THEN
        UPDATE public.events SET registered = registered + 1 WHERE id = v_event.id;
    END IF;

    RETURN jsonb_build_object('success', true, 'status', v_status, 'hold_expires_at', v_hold);
END;
$$;
