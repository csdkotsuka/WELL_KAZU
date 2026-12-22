import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Role } from '../shared/types';
import { MemberLayout, TherapistLayout } from './components/Layout';
import { LoadingCard } from './components/ui';
import { AuthProvider, useAuth } from './lib/authContext';
import { setupAutoPwaUpdate } from './lib/pwa';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { QrEntryPage } from './pages/QrEntryPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { MemberCommunityPage } from './pages/member/MemberCommunityPage';
import { MemberEventsPage } from './pages/member/MemberEventsPage';
import { MemberHomePage } from './pages/member/MemberHomePage';
import { MemberPosturePage } from './pages/member/MemberPosturePage';
import { MemberSettingsPage } from './pages/member/MemberSettingsPage';
import { PrintPrescriptionPage } from './pages/print/PrintPrescriptionPage';
import { PrintReceiptPage } from './pages/print/PrintReceiptPage';
import { DashboardPage } from './pages/therapist/DashboardPage';
import { EventDetailPage } from './pages/therapist/EventDetailPage';
import { EventsPage } from './pages/therapist/EventsPage';
import { ExercisesPage } from './pages/therapist/ExercisesPage';
import { MemberDetailPage } from './pages/therapist/MemberDetailPage';
import { MembersPage } from './pages/therapist/MembersPage';
import { PersonalPage } from './pages/therapist/PersonalPage';
import { PostureCapturePage } from './pages/therapist/PostureCapturePage';
import { PostureReportPage } from './pages/therapist/PostureReportPage';
import { PrescriptionNewPage } from './pages/therapist/PrescriptionNewPage';
import { TherapistSettingsPage } from './pages/therapist/SettingsPage';
import { VoiceKartePage } from './pages/therapist/VoiceKartePage';

function RootRedirect() {
  const { me, loading } = useAuth();
  if (loading) return <div className="mx-auto max-w-md p-8"><LoadingCard /></div>;
  if (!me) return <Navigate to="/login" replace />;
  return <Navigate to={me.role === 'therapist' ? '/t' : '/m'} replace />;
}

function RequireRole({ role, children }: { role?: Role; children: ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return <div className="mx-auto max-w-md p-8"><LoadingCard /></div>;
  if (!me) return <Navigate to="/login" replace />;
  if (role && me.role !== role) return <Navigate to={me.role === 'therapist' ? '/t' : '/m'} replace />;
  return <>{children}</>;
}

export function App() {
  useEffect(() => {
    return setupAutoPwaUpdate();
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/q/e/:token" element={<QrEntryPage mode="event" />} />
          <Route path="/q/i/:code" element={<QrEntryPage mode="invite" />} />

          {/* セラピスト画面 */}
          <Route
            path="/t"
            element={
              <RequireRole role="therapist">
                <TherapistLayout />
              </RequireRole>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="events" element={<EventsPage />} />
            <Route path="events/:id" element={<EventDetailPage />} />
            <Route path="personal" element={<PersonalPage />} />
            <Route path="members" element={<MembersPage />} />
            <Route path="members/:id" element={<MemberDetailPage />} />
            <Route path="members/:id/karte/new" element={<VoiceKartePage />} />
            <Route path="members/:id/posture/new" element={<PostureCapturePage />} />
            <Route path="members/:id/prescriptions/new" element={<PrescriptionNewPage />} />
            <Route path="posture-reports/:id" element={<PostureReportPage />} />
            <Route path="exercises" element={<ExercisesPage />} />
            <Route path="settings" element={<TherapistSettingsPage />} />
          </Route>

          {/* 参加者画面 */}
          <Route
            path="/m"
            element={
              <RequireRole role="member">
                <MemberLayout />
              </RequireRole>
            }
          >
            <Route index element={<MemberHomePage />} />
            <Route path="events" element={<MemberEventsPage />} />
            <Route path="community" element={<MemberCommunityPage />} />
            <Route path="posture" element={<MemberPosturePage />} />
            <Route path="me" element={<MemberSettingsPage />} />
          </Route>

          {/* A4印刷用チェックリスト（セラピスト・参加者共通） */}
          <Route
            path="/print/prescriptions/:id"
            element={
              <RequireRole>
                <PrintPrescriptionPage />
              </RequireRole>
            }
          />

          {/* A4縦 領収書プレビュー・PDFダウンロード・印刷（セラピスト・参加者共通） */}
          <Route
            path="/print/receipts/:eventId"
            element={
              <RequireRole>
                <PrintReceiptPage />
              </RequireRole>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
