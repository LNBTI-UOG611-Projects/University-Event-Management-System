import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, isLocalPreviewMode } from '../supabaseClient';
import { defaultAccounts, type UserRole, type UserProfile } from '../data/defaultAccounts';
import { subscribe } from '../services/core';

export { defaultAccounts };
export type { UserRole, UserProfile };

export const isDemoModeEnabled =
  import.meta.env.VITE_DEMO_MODE !== 'false' || isLocalPreviewMode;

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

interface AuthContextType {
  user: UserProfile | null;
  role: UserRole;
  loading: boolean;
  accessBlocked: boolean;
  accessBlockedReason: string | null;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  signInDemoPreset: (email: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  signUp: (data: {
    email: string;
    password: string;
    fullName: string;
    studentId: string;
    faculty: string;
  }) => Promise<{ success: boolean; needsVerification?: boolean; error?: string }>;
  signOut: () => Promise<void>;
  switchRole: (newRole: UserRole) => boolean;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  changePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  resendVerification: (email: string) => Promise<{ success: boolean; error?: string }>;
  refreshVerificationStatus: () => Promise<boolean>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<boolean>;
  getRoleHomeRoute: (r?: UserRole) => string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const getRoleHomeRoute = (r?: UserRole): string => {
  switch (r) {
    case 'organizer':
      return '/organizer';
    case 'committee':
      return '/committee';
    case 'coordinator':
      return '/coordinator';
    case 'authority':
      return '/authority';
    case 'verification':
      return '/verification';
    case 'admin':
      return '/admin';
    case 'student':
    default:
      return '/home';
  }
};

function computeAvailableRoles(baseRole: UserRole, presetRoles?: UserRole[]): UserRole[] {
  if (presetRoles && presetRoles.length > 0) return presetRoles;
  if (baseRole === 'organizer' || baseRole === 'committee') {
    return [baseRole, 'student'];
  }
  return [baseRole];
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem('campuspulse_auth_user') || sessionStorage.getItem('campuspulse_auth_user');
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as UserProfile;
        if (parsed.custom_role_active === false) {
          parsed.available_roles = [];
        } else if (!parsed.available_roles) {
          parsed.available_roles = computeAvailableRoles(parsed.role);
        }
        return parsed;
      } catch {
        return null;
      }
    }
    return null;
  });
  const [loading, setLoading] = useState(false);
  const [accessBlockedReason, setAccessBlockedReason] = useState<string | null>(null);
  const accessBlocked = Boolean(user && user.custom_role_active === false);

  useEffect(() => {
    const remember = localStorage.getItem('campuspulse_remember_me') !== 'false';
    if (user) {
      if (remember) {
        localStorage.setItem('campuspulse_auth_user', JSON.stringify(user));
        sessionStorage.removeItem('campuspulse_auth_user');
      } else {
        sessionStorage.setItem('campuspulse_auth_user', JSON.stringify(user));
        localStorage.removeItem('campuspulse_auth_user');
      }
    } else {
      localStorage.removeItem('campuspulse_auth_user');
      sessionStorage.removeItem('campuspulse_auth_user');
    }
  }, [user]);

  const hydrateFromSessionUser = async (supaUser: User): Promise<UserProfile> => {
    const email = (supaUser.email || '').toLowerCase();
    const meta = supaUser.user_metadata || {};
    const preset = defaultAccounts[email];

    try {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .or(`id.eq.${supaUser.id},email.eq.${email}`)
        .limit(1)
        .maybeSingle();

      if (
        profileError &&
        (profileError.code === '42501' || (profileError.message || '').toLowerCase().includes('inactive'))
      ) {
        setAccessBlockedReason('Access blocked: your assigned custom role is inactive.');
        return {
          id: supaUser.id,
          email,
          name: meta.full_name || preset?.name || email.split('@')[0],
          role: 'student',
          available_roles: [],
          avatar_initials: (preset?.avatar_initials || email.slice(0, 2)).toUpperCase(),
          email_verified: Boolean(supaUser.email_confirmed_at),
          is_demo_session: false,
          custom_role_id: preset?.custom_role_id ?? null,
          custom_role_name: null,
          custom_role_active: false,
        };
      }

      if (profile) {
        const fullName = profile.full_name || meta.full_name || preset?.name || email.split('@')[0];
        const initials =
          profile.avatar_initials ||
          fullName
            .split(' ')
            .map((n: string) => n[0])
            .join('')
            .toUpperCase()
            .substring(0, 2);

        const customRoleId = (profile.custom_role_id as string | null | undefined) ?? null;
        if (customRoleId) {
          const { data: roleDef, error: rdError } = await supabase
            .from('role_definitions')
            .select('id, name, base_workspace, is_active, is_system')
            .eq('id', customRoleId)
            .maybeSingle();

          const def = roleDef as {
            id?: string;
            name?: string;
            base_workspace?: string;
            is_active?: boolean;
            is_system?: boolean;
          } | null;

          if (
            rdError ||
            !def ||
            def.is_active === false ||
            def.base_workspace === 'admin' ||
            def.is_system === true
          ) {
            const label = def?.name || customRoleId;
            setAccessBlockedReason(
              `Access blocked: assigned custom role "${label}" is inactive or unavailable.`
            );
            return {
              id: profile.id || supaUser.id,
              email: profile.email || email,
              name: fullName,
              role: (profile.role as UserRole) || 'student',
              available_roles: [],
              student_id: profile.student_id || meta.student_id || preset?.student_id,
              staff_id: profile.staff_id || preset?.staff_id,
              faculty: profile.faculty || meta.faculty || preset?.faculty,
              department: profile.department || preset?.department,
              avatar_initials: initials || 'ST',
              club_id: profile.club_id || preset?.club_id,
              club_name: profile.club_name || preset?.club_name,
              email_verified: Boolean(supaUser.email_confirmed_at),
              is_demo_session: false,
              custom_role_id: customRoleId,
              custom_role_name: def?.name ?? null,
              custom_role_active: false,
            };
          }

          setAccessBlockedReason(null);
          const customWorkspace = def.base_workspace as UserRole;
          return {
            id: profile.id || supaUser.id,
            email: profile.email || email,
            name: fullName,
            role: customWorkspace,
            available_roles: [customWorkspace],
            student_id: profile.student_id || meta.student_id || preset?.student_id,
            staff_id: profile.staff_id || preset?.staff_id,
            faculty: profile.faculty || meta.faculty || preset?.faculty,
            department: profile.department || preset?.department,
            avatar_initials: initials || 'ST',
            club_id: profile.club_id || preset?.club_id,
            club_name: profile.club_name || preset?.club_name,
            email_verified: Boolean(supaUser.email_confirmed_at),
            is_demo_session: false,
            registered_device_name: profile.registered_device_name || 'Google Pixel 8 Pro',
            registered_device_date: profile.registered_device_date || '12 Jan 2026',
            pref_registration: profile.pref_registration ?? true,
            pref_reminders: profile.pref_reminders ?? true,
            pref_announcements: profile.pref_announcements ?? true,
            custom_role_id: customRoleId,
            custom_role_name: def.name ?? null,
            custom_role_active: true,
          };
        }

        setAccessBlockedReason(null);
        const resolvedRole = (profile.role as UserRole) || preset?.role || 'student';
        return {
          id: profile.id || supaUser.id,
          email: profile.email || email,
          name: fullName,
          role: resolvedRole,
          available_roles: computeAvailableRoles(
            resolvedRole,
            preset?.role === resolvedRole ? preset?.available_roles : undefined
          ),
          student_id: profile.student_id || meta.student_id || preset?.student_id,
          staff_id: profile.staff_id || preset?.staff_id,
          faculty: profile.faculty || meta.faculty || preset?.faculty,
          department: profile.department || preset?.department,
          avatar_initials: initials || 'ST',
          club_id: profile.club_id || preset?.club_id,
          club_name: profile.club_name || preset?.club_name,
          email_verified: Boolean(supaUser.email_confirmed_at),
          is_demo_session: false,
          registered_device_name: profile.registered_device_name || 'Google Pixel 8 Pro',
          registered_device_date: profile.registered_device_date || '12 Jan 2026',
          pref_registration: profile.pref_registration ?? true,
          pref_reminders: profile.pref_reminders ?? true,
          pref_announcements: profile.pref_announcements ?? true,
          custom_role_id: null,
          custom_role_name: null,
          custom_role_active: true,
        };
      }
    } catch (err) {
      console.warn('Profiles lookup warning:', err);
    }

    setAccessBlockedReason(null);
    if (preset) {
      return {
        ...preset,
        id: supaUser.id,
        email_verified: Boolean(supaUser.email_confirmed_at),
        is_demo_session: false,
        custom_role_id: null,
        custom_role_name: null,
        custom_role_active: true,
      };
    }

    const name = meta.full_name || email.split('@')[0];
    const initials = name
      .split(' ')
      .map((n: string) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);

    return {
      id: supaUser.id,
      email,
      name,
      role: 'student',
      available_roles: ['student'],
      student_id: meta.student_id,
      faculty: meta.faculty,
      avatar_initials: initials || 'ST',
      email_verified: Boolean(supaUser.email_confirmed_at),
      is_demo_session: false,
    };
  };

  useEffect(() => {
    try {
      const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (session?.user) {
          const hydrated = await hydrateFromSessionUser(session.user);
          setUser(hydrated);
        } else if (event === 'SIGNED_OUT') {
          setAccessBlockedReason(null);
          setUser(null);
        }
      });

      return () => {
        authListener?.subscription?.unsubscribe();
      };
    } catch (e) {
      console.warn('Supabase auth listener setup:', e);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    let lastCheckedAt = 0;
    const verifyAccess = async () => {
      try {
        lastCheckedAt = Date.now();
        const { data } = await supabase.auth.getUser();
        if (!cancelled && data?.user) {
          const hydrated = await hydrateFromSessionUser(data.user);
          if (!cancelled) {
            setUser(hydrated);
          }
        }
      } catch {
        return;
      }
    };
    const handleFocus = () => {
      if (Date.now() - lastCheckedAt < 1000) return;
      void verifyAccess();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleFocus();
      }
    };
    void verifyAccess();
    const unsubscribe = subscribe(() => {
      void verifyAccess();
    }, ['roles']);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.id]);

  const signIn = async (
    email: string,
    password: string,
    rememberMe = true
  ): Promise<{ success: boolean; role?: UserRole; error?: string }> => {
    setLoading(true);
    localStorage.setItem('campuspulse_remember_me', rememberMe ? 'true' : 'false');
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        return { success: false, error: 'Campus email and password are required.' };
      }

      if (!isSupabaseConfigured && !isLocalPreviewMode) {
        return { success: false, error: 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.' };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        return { success: false, error: error.message || 'Invalid campus email or password.' };
      }

      if (data.user) {
        const hydrated = await hydrateFromSessionUser(data.user);
        if (hydrated.custom_role_active === false) {
          await supabase.auth.signOut();
          setUser(null);
          return {
            success: false,
            error: 'Access blocked: your assigned custom role is inactive.',
          };
        }
        setUser(hydrated);
        return { success: true, role: hydrated.role };
      }

      return { success: false, error: 'Authentication service returned no user session.' };
    } catch (err: unknown) {
      return { success: false, error: getErrorMessage(err, 'Login failed') };
    } finally {
      setLoading(false);
    }
  };

  const signInDemoPreset = async (
    presetEmail: string
  ): Promise<{ success: boolean; role?: UserRole; error?: string }> => {
    if (!isDemoModeEnabled && !isLocalPreviewMode) {
      return { success: false, error: 'Quick demo login is disabled in production mode.' };
    }
    if (!isSupabaseConfigured && !isLocalPreviewMode) {
      return { success: false, error: 'Supabase is not configured. Cannot sign in without Supabase Auth.' };
    }
    setLoading(true);
    try {
      const cleanEmail = presetEmail.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: 'password123',
      });
      if (error) {
        return { success: false, error: error.message || 'Supabase sign-in failed for demo account.' };
      }
      if (data.user) {
        const hydrated = await hydrateFromSessionUser(data.user);
        if (hydrated.custom_role_active === false) {
          await supabase.auth.signOut();
          setUser(null);
          return {
            success: false,
            error: 'Access blocked: your assigned custom role is inactive.',
          };
        }
        setUser(hydrated);
        return { success: true, role: hydrated.role };
      }
      return { success: false, error: 'Supabase Auth returned no session.' };
    } catch (err: unknown) {
      return { success: false, error: getErrorMessage(err, 'Supabase sign-in failed.') };
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (data: {
    email: string;
    password: string;
    fullName: string;
    studentId: string;
    faculty: string;
  }): Promise<{ success: boolean; needsVerification?: boolean; error?: string }> => {
    setLoading(true);
    try {
      const cleanEmail = data.email.trim().toLowerCase();
      const initials = data.fullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .substring(0, 2);

      // Security rule: public self-signup ALWAYS registers strictly as 'student' in Supabase
      if (!isSupabaseConfigured && !isLocalPreviewMode) {
        return { success: false, error: 'Registration requires an active Supabase connection.' };
      }

      const { data: supaData, error: supaErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password: data.password,
        options: {
          data: {
            full_name: data.fullName,
            student_id: data.studentId,
            faculty: data.faculty,
          },
        },
      });

      if (supaErr) {
        return { success: false, error: supaErr.message || 'Account creation failed.' };
      }

      const createdId = supaData.user?.id || `user-${Date.now()}`;
      const isVerified = Boolean(supaData.user?.email_confirmed_at);

      if (supaData.session) {
        try {
          await supabase.from('profiles').upsert({
            id: createdId,
            email: cleanEmail,
            full_name: data.fullName,
            role: 'student',
            custom_role_id: null,
            student_id: data.studentId,
            faculty: data.faculty,
            avatar_initials: initials || 'ST',
          });
        } catch (profErr) {
          console.warn('Profile table upsert notice:', profErr);
        }
      }

      setUser({
        id: createdId,
        email: cleanEmail,
        name: data.fullName,
        role: 'student',
        available_roles: ['student'],
        student_id: data.studentId,
        faculty: data.faculty,
        avatar_initials: initials || 'ST',
        email_verified: isVerified,
        is_demo_session: false,
      });

      return { success: true, needsVerification: !isVerified };
    } catch (err: unknown) {
      return { success: false, error: getErrorMessage(err, 'Signup failed') };
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('Sign out notice:', e);
    }
    setAccessBlockedReason(null);
    setUser(null);
    localStorage.removeItem('campuspulse_auth_user');
    sessionStorage.removeItem('campuspulse_auth_user');
    localStorage.removeItem('campuspulse_remember_me');
  };

  const switchRole = (newRole: UserRole): boolean => {
    if (!user || accessBlocked || user.custom_role_active === false) return false;
    if (!user.available_roles.includes(newRole)) {
      console.warn(`Unauthorized workspace switch attempt from ${user.role} to ${newRole}`);
      return false;
    }
    setUser({ ...user, role: newRole });
    return true;
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (e: unknown) {
      return { success: false, error: getErrorMessage(e, 'Could not send reset email.') };
    }
  };

  const changePassword = async (newPassword: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured && !isLocalPreviewMode) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (e: unknown) {
      return { success: false, error: getErrorMessage(e, 'Failed to update password.') };
    }
  };

  const resendVerification = async (email: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (e: unknown) {
      return { success: false, error: getErrorMessage(e, 'Could not resend verification email.') };
    }
  };

  const refreshVerificationStatus = async (): Promise<boolean> => {
    try {
      const { data } = await supabase.auth.getUser();
      const verified = Boolean(data?.user?.email_confirmed_at);
      if (user) {
        setUser({ ...user, email_verified: verified });
      }
      return verified;
    } catch {
      return Boolean(user?.email_verified);
    }
  };

  const updateUserProfile = async (updates: Partial<UserProfile>): Promise<boolean> => {
    if (!user || (!isSupabaseConfigured && !isLocalPreviewMode)) return false;
    // Never allow client-side role modification here
    const { role: _ignoredRole, available_roles: _ignoredAvail, ...safeUpdates } = updates;
    const nextUser = { ...user, ...safeUpdates };

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: nextUser.name,
          faculty: nextUser.faculty,
          registered_device_name: nextUser.registered_device_name,
          pref_registration: nextUser.pref_registration,
          pref_reminders: nextUser.pref_reminders,
          pref_announcements: nextUser.pref_announcements,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);
      if (error) {
        console.warn('Profile update failed:', error.message);
        return false;
      }
      setUser(nextUser);
      return true;
    } catch (e) {
      console.warn('Profile sync error:', e);
      return false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || 'student',
        loading,
        accessBlocked,
        accessBlockedReason,
        signIn,
        signInDemoPreset,
        signUp,
        signOut,
        switchRole,
        resetPassword,
        changePassword,
        resendVerification,
        refreshVerificationStatus,
        updateUserProfile,
        getRoleHomeRoute,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
