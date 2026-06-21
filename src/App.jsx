import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import HomePage from './pages/HomePage';
import BlogPage from './pages/BlogPage';
import BlogPostPage from './pages/BlogPostPage';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import NotificationReportPage from './pages/NotificationReportPage';
import AttendanceDashboardPage from './pages/AttendanceDashboardPage';
import AttendanceScannerPage from './pages/AttendanceScannerPage';
import SurveyAdminPage from './pages/SurveyAdminPage';
import GoogleCalendarCallbackPage from './pages/GoogleCalendarCallbackPage';
import RsvpPage from './pages/RsvpPage';
import SurveyPage from './pages/SurveyPage';

function ProtectedDashboard({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<HomePage />} />
      <Route path="/services" element={<HomePage />} />
      <Route path="/contact" element={<HomePage />} />
      <Route path="/why-us" element={<HomePage />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/:articleId" element={<BlogPostPage />} />
      <Route path="/rsvp" element={<RsvpPage />} />
      <Route path="/survey" element={<SurveyPage />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route
        path="/admin"
        element={
          <ProtectedDashboard>
            <AdminDashboard />
          </ProtectedDashboard>
        }
      />
      <Route
        path="/admin/notifications-report"
        element={
          <ProtectedDashboard>
            <NotificationReportPage />
          </ProtectedDashboard>
        }
      />
      <Route
        path="/admin/attendance"
        element={
          <ProtectedDashboard>
            <AttendanceDashboardPage />
          </ProtectedDashboard>
        }
      />
      <Route
        path="/admin/survey"
        element={
          <ProtectedDashboard>
            <SurveyAdminPage />
          </ProtectedDashboard>
        }
      />
      <Route
        path="/admin/attendance/scanner"
        element={
          <ProtectedDashboard>
            <AttendanceScannerPage />
          </ProtectedDashboard>
        }
      />
      <Route
        path="/admin/google-calendar/callback"
        element={<GoogleCalendarCallbackPage />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
