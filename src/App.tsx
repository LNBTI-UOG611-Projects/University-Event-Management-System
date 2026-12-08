import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth, getRoleHomeRoute } from './context/AuthContext';
import { DatabaseStatusProvider } from './context/DatabaseStatusContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';

// Auth Pages
import { Login } from './pages/Login';
import { SignUp } from './pages/SignUp';
import { AccountVerification } from './pages/AccountVerification';
import { NotFound } from './pages/NotFound';

// Committee Pages
import { CommitteeDashboard } from './pages/committee/CommitteeDashboard';
import { AssignedCommitteeActions } from './pages/committee/AssignedCommitteeActions';
import { CommitteeActionDetail } from './pages/committee/CommitteeActionDetail';

// Coordinator Pages
import { CoordinatorDashboard } from './pages/coordinator/CoordinatorDashboard';
import { ProposalReviewQueue } from './pages/coordinator/ProposalReviewQueue';
import { ProposalReviewRouting } from './pages/coordinator/ProposalReviewRouting';
import { AssignedClubs } from './pages/coordinator/AssignedClubs';

// Higher Authority Pages
import { AuthorityDashboard } from './pages/authority/AuthorityDashboard';
import { ApprovalStages } from './pages/authority/ApprovalStages';
import { StageDecisionSignOff } from './pages/authority/StageDecisionSignOff';
import { DecisionHistory } from './pages/authority/DecisionHistory';

// External Verification Staff Pages
import { VerificationQueue } from './pages/verification/VerificationQueue';

// Central Admin Pages
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { OfficialRecords } from './pages/admin/OfficialRecords';
import { RolesPermissions } from './pages/admin/RolesPermissions';
import { MerchantsAndDevices } from './pages/admin/MerchantsAndDevices';
import { AdminGovernance } from './pages/admin/AdminGovernance';
import { SystemAudits } from './pages/admin/SystemAudits';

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

export function App() {
  return (
    <ThemeProvider>
      <DatabaseStatusProvider>
        <AuthProvider>
          <Router>
            <Routes>
              {/* Public / Auth Routes */}
              <Route path="/" element={<LandingRedirect />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<SignUp />} />
              <Route path="/verify" element={<AccountVerification />} />
              <Route path="/verify-account" element={<AccountVerification />} />

              {/* Central Admin Workspace */}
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
                path="/admin/devices"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <MerchantsAndDevices />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/governance"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminGovernance />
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

              {/* Catch-all 404 Route */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Router>
        </AuthProvider>
      </DatabaseStatusProvider>
    </ThemeProvider>
  );
}

export default App;
