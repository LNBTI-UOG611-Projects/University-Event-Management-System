import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth, getRoleHomeRoute } from './context/AuthContext';
import { DatabaseStatusProvider } from './context/DatabaseStatusContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/ErrorBoundary';

const TopBarTimelineProvider = lazy(() =>
  import('./context/TopBarTimelineContext').then((m) => ({ default: m.TopBarTimelineProvider }))
);

// Eager entry auth page for instant initial paint
import { Login } from './pages/Login';

// Lazy-loaded Auth & Fallback Pages
const SignUp = lazy(() => import('./pages/SignUp').then((m) => ({ default: m.SignUp })));
const AccountVerification = lazy(() =>
  import('./pages/AccountVerification').then((m) => ({ default: m.AccountVerification }))
);
const NotFound = lazy(() => import('./pages/NotFound').then((m) => ({ default: m.NotFound })));

// Lazy-loaded Student Pages
const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })));
const EventExplorer = lazy(() => import('./pages/EventExplorer').then((m) => ({ default: m.EventExplorer })));
const EventDetails = lazy(() => import('./pages/EventDetails').then((m) => ({ default: m.EventDetails })));
const Register = lazy(() => import('./pages/Register').then((m) => ({ default: m.Register })));
const EventCalendar = lazy(() => import('./pages/EventCalendar').then((m) => ({ default: m.EventCalendar })));
const MyRegistrations = lazy(() =>
  import('./pages/MyRegistrations').then((m) => ({ default: m.MyRegistrations }))
);
const PaymentAndReceipt = lazy(() =>
  import('./pages/PaymentAndReceipt').then((m) => ({ default: m.PaymentAndReceipt }))
);
const MyQR = lazy(() => import('./pages/MyQR').then((m) => ({ default: m.MyQR })));
const RefundStatus = lazy(() => import('./pages/RefundStatus').then((m) => ({ default: m.RefundStatus })));
const ClubsDirectory = lazy(() => import('./pages/ClubsDirectory').then((m) => ({ default: m.ClubsDirectory })));
const ClubProfile = lazy(() => import('./pages/ClubProfile').then((m) => ({ default: m.ClubProfile })));
const MyMemberships = lazy(() => import('./pages/MyMemberships').then((m) => ({ default: m.MyMemberships })));
const MyBadges = lazy(() => import('./pages/MyBadges').then((m) => ({ default: m.MyBadges })));
const Notifications = lazy(() => import('./pages/Notifications').then((m) => ({ default: m.Notifications })));
const MyProfile = lazy(() => import('./pages/MyProfile').then((m) => ({ default: m.MyProfile })));

// Lazy-loaded Organizer Pages
const OrganizerDashboard = lazy(() =>
  import('./pages/organizer/OrganizerDashboard').then((m) => ({ default: m.OrganizerDashboard }))
);
const ProposalsAndApprovals = lazy(() =>
  import('./pages/organizer/ProposalsAndApprovals').then((m) => ({ default: m.ProposalsAndApprovals }))
);
const CreateEventProposal = lazy(() =>
  import('./pages/organizer/CreateEventProposal').then((m) => ({ default: m.CreateEventProposal }))
);
const ProposalDetails = lazy(() =>
  import('./pages/organizer/ProposalDetails').then((m) => ({ default: m.ProposalDetails }))
);
const ManageEvents = lazy(() =>
  import('./pages/organizer/ManageEvents').then((m) => ({ default: m.ManageEvents }))
);
const EventCancellation = lazy(() =>
  import('./pages/organizer/EventCancellation').then((m) => ({ default: m.EventCancellation }))
);
const EventRegistrations = lazy(() =>
  import('./pages/organizer/EventRegistrations').then((m) => ({ default: m.EventRegistrations }))
);
const AttendanceScanner = lazy(() =>
  import('./pages/organizer/AttendanceScanner').then((m) => ({ default: m.AttendanceScanner }))
);
const OrganizerRefunds = lazy(() =>
  import('./pages/organizer/OrganizerRefunds').then((m) => ({ default: m.OrganizerRefunds }))
);
const ClubMembers = lazy(() =>
  import('./pages/organizer/ClubMembers').then((m) => ({ default: m.ClubMembers }))
);

// Lazy-loaded Committee Pages
const CommitteeDashboard = lazy(() =>
  import('./pages/committee/CommitteeDashboard').then((m) => ({ default: m.CommitteeDashboard }))
);
const AssignedCommitteeActions = lazy(() =>
  import('./pages/committee/AssignedCommitteeActions').then((m) => ({ default: m.AssignedCommitteeActions }))
);
const CommitteeActionDetail = lazy(() =>
  import('./pages/committee/CommitteeActionDetail').then((m) => ({ default: m.CommitteeActionDetail }))
);

// Lazy-loaded Coordinator Pages
const CoordinatorDashboard = lazy(() =>
  import('./pages/coordinator/CoordinatorDashboard').then((m) => ({ default: m.CoordinatorDashboard }))
);
const ProposalReviewQueue = lazy(() =>
  import('./pages/coordinator/ProposalReviewQueue').then((m) => ({ default: m.ProposalReviewQueue }))
);
const ProposalReviewRouting = lazy(() =>
  import('./pages/coordinator/ProposalReviewRouting').then((m) => ({ default: m.ProposalReviewRouting }))
);
const AssignedClubs = lazy(() =>
  import('./pages/coordinator/AssignedClubs').then((m) => ({ default: m.AssignedClubs }))
);

// Lazy-loaded Higher Authority Pages
const AuthorityDashboard = lazy(() =>
  import('./pages/authority/AuthorityDashboard').then((m) => ({ default: m.AuthorityDashboard }))
);
const ApprovalStages = lazy(() =>
  import('./pages/authority/ApprovalStages').then((m) => ({ default: m.ApprovalStages }))
);
const StageDecisionSignOff = lazy(() =>
  import('./pages/authority/StageDecisionSignOff').then((m) => ({ default: m.StageDecisionSignOff }))
);
const DecisionHistory = lazy(() =>
  import('./pages/authority/DecisionHistory').then((m) => ({ default: m.DecisionHistory }))
);

// Lazy-loaded External Verification Staff Pages
const VerificationQueue = lazy(() =>
  import('./pages/verification/VerificationQueue').then((m) => ({ default: m.VerificationQueue }))
);

// Lazy-loaded Central Admin Pages
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const OfficialRecords = lazy(() =>
  import('./pages/admin/OfficialRecords').then((m) => ({ default: m.OfficialRecords }))
);
const RolesPermissions = lazy(() =>
  import('./pages/admin/RolesPermissions').then((m) => ({ default: m.RolesPermissions }))
);
const MerchantsAndDevices = lazy(() =>
  import('./pages/admin/MerchantsAndDevices').then((m) => ({ default: m.MerchantsAndDevices }))
);
const StudentRoster = lazy(() =>
  import('./pages/admin/StudentRoster').then((m) => ({ default: m.StudentRoster }))
);
const SystemConfig = lazy(() =>
  import('./pages/admin/SystemConfig').then((m) => ({ default: m.SystemConfig }))
);
const SystemAudits = lazy(() =>
  import('./pages/admin/SystemAudits').then((m) => ({ default: m.SystemAudits }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-sm bg-light-surface text-light-on-surface-variant font-body">
    <div className="w-8 h-8 rounded-full border-2 border-light-primary border-t-transparent animate-spin" />
    <span className="font-label text-label-md">Loading workspace...</span>
  </div>
);

const LandingRedirect: React.FC = () => {
  const { user, role, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface-variant font-body">
        Initializing CampusPulse...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHomeRoute(role)} replace />;
};

const AuthenticatedWorkspaceLayout: React.FC = () => (
  <TopBarTimelineProvider>
    <Suspense fallback={<RouteLoadingFallback />}>
      <Outlet />
    </Suspense>
  </TopBarTimelineProvider>
);

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <DatabaseStatusProvider>
          <AuthProvider>
            <Router>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  <Route path="/" element={<LandingRedirect />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<SignUp />} />
                  <Route path="/verify" element={<AccountVerification />} />
                  <Route path="/verify-account" element={<AccountVerification />} />

                  <Route element={<AuthenticatedWorkspaceLayout />}>

            {/* Student Portal Routes */}
            <Route
              path="/home"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <Home />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <EventExplorer />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events/:id"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <EventDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events/:id/register"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <Register />
                </ProtectedRoute>
              }
            />
            <Route
              path="/calendar"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <EventCalendar />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-registrations"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <MyRegistrations />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payments"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <PaymentAndReceipt />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payment"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <PaymentAndReceipt />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-qr"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <MyQR />
                </ProtectedRoute>
              }
            />
            <Route
              path="/refunds"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <RefundStatus />
                </ProtectedRoute>
              }
            />
            <Route
              path="/refund-status"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <RefundStatus />
                </ProtectedRoute>
              }
            />
            <Route
              path="/clubs"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <ClubsDirectory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/clubs/:id"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <ClubProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-memberships"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <MyMemberships />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-badges"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <MyBadges />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute
                  allowedRoles={[
                    'student',
                    'organizer',
                    'committee',
                    'coordinator',
                    'authority',
                    'verification',
                    'admin',
                  ]}
                >
                  <Notifications />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-profile"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <MyProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['student', 'organizer', 'committee']}>
                  <MyProfile />
                </ProtectedRoute>
              }
            />

            {/* Organizer Portal Routes (strictly scoped) */}
            <Route
              path="/organizer"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <OrganizerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/proposals"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <ProposalsAndApprovals />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/proposals/new"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <CreateEventProposal />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/proposals/:id"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <ProposalDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/events"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <ManageEvents />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/events/:id/cancel"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <EventCancellation />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/registrations"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <EventRegistrations />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/attendance"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <AttendanceScanner />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/refunds"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <OrganizerRefunds />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/members"
              element={
                <ProtectedRoute allowedRoles={['organizer', 'committee']}>
                  <ClubMembers />
                </ProtectedRoute>
              }
            />

            {/* Committee Portal Routes */}
            <Route
              path="/committee"
              element={
                <ProtectedRoute allowedRoles={['committee']}>
                  <CommitteeDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/committee/actions"
              element={
                <ProtectedRoute allowedRoles={['committee']}>
                  <AssignedCommitteeActions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/committee/actions/:id"
              element={
                <ProtectedRoute allowedRoles={['committee']}>
                  <CommitteeActionDetail />
                </ProtectedRoute>
              }
            />

            {/* Lecturer Coordinator Routes (strictly isolated) */}
            <Route
              path="/coordinator"
              element={
                <ProtectedRoute allowedRoles={['coordinator']}>
                  <CoordinatorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordinator/proposals"
              element={
                <ProtectedRoute allowedRoles={['coordinator']}>
                  <ProposalReviewQueue />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordinator/queue"
              element={
                <ProtectedRoute allowedRoles={['coordinator']}>
                  <ProposalReviewQueue />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordinator/proposals/:id"
              element={
                <ProtectedRoute allowedRoles={['coordinator']}>
                  <ProposalReviewRouting />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordinator/proposals/:id/review"
              element={
                <ProtectedRoute allowedRoles={['coordinator']}>
                  <ProposalReviewRouting />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordinator/clubs"
              element={
                <ProtectedRoute allowedRoles={['coordinator']}>
                  <AssignedClubs />
                </ProtectedRoute>
              }
            />

            {/* Higher Authority Routes (strictly isolated) */}
            <Route
              path="/authority"
              element={
                <ProtectedRoute allowedRoles={['authority']}>
                  <AuthorityDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/authority/stages"
              element={
                <ProtectedRoute allowedRoles={['authority']}>
                  <ApprovalStages />
                </ProtectedRoute>
              }
            />
            <Route
              path="/authority/stages/:id/sign-off"
              element={
                <ProtectedRoute allowedRoles={['authority']}>
                  <StageDecisionSignOff />
                </ProtectedRoute>
              }
            />
            <Route
              path="/authority/stages/:id"
              element={
                <ProtectedRoute allowedRoles={['authority']}>
                  <StageDecisionSignOff />
                </ProtectedRoute>
              }
            />
            <Route
              path="/authority/history"
              element={
                <ProtectedRoute allowedRoles={['authority']}>
                  <DecisionHistory />
                </ProtectedRoute>
              }
            />

            {/* External Verification Staff Routes (strictly isolated) */}
            <Route
              path="/verification"
              element={
                <ProtectedRoute allowedRoles={['verification']}>
                  <VerificationQueue />
                </ProtectedRoute>
              }
            />
            <Route
              path="/verification/history"
              element={
                <ProtectedRoute allowedRoles={['verification']}>
                  <VerificationQueue />
                </ProtectedRoute>
              }
            />

            {/* Central Admin Routes (strictly isolated) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/records"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <OfficialRecords />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/roles"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <RolesPermissions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/merchants"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <MerchantsAndDevices />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/roster"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <StudentRoster />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/config"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <SystemConfig />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/governance"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <Navigate to="/admin/config" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audits"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <SystemAudits />
                </ProtectedRoute>
              }
            />

                  </Route>

                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </Router>
          </AuthProvider>
        </DatabaseStatusProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
