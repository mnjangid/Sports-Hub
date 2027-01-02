import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PublicOnlyRoute from "./components/auth/PublicOnlyRoute";
import RoleRoute from "./components/auth/RoleRoute";
import HomePage from "./pages/HomePage";
import LivePage from "./pages/LivePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import SelectRolePage from "./pages/SelectRolePage";
import WorkspacePlaceholderPage from "./pages/WorkspacePlaceholderPage";
import StudentDashboardPage from "./pages/StudentDashboardPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { useAuthInit } from "./hooks/useAuthInit";
import { useLenis } from "./hooks/useLenis.ts";
import StudentProfilePage from "./pages/StudentProfilePage";
import CoordinatorLayout from "./components/coordinator/CoordinatorLayout";
import CoordinatorOverviewPage from "./pages/coordinator/CoordinatorOverviewPage";
import CoordinatorMatchesPage from "./pages/coordinator/CoordinatorMatchesPage";
import CoordinatorCreateMatchPage from "./pages/coordinator/CoordinatorCreateMatchPage";
import CoordinatorLiveScoringPage from "./pages/coordinator/CoordinatorLiveScoringPage";
import CoordinatorTeamsPage from "./pages/coordinator/CoordinatorTeamsPage";
import CoordinatorProfilePage from "./pages/coordinator/CoordinatorProfilePage";
import AboutPage from "./pages/AboutPage";
import AdminLayout from "./components/admin/AdminLayout";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminTournamentsPage from "./pages/admin/AdminTournamentsPage";
import AdminCoordinatorsPage from "./pages/admin/AdminCoordinatorsPage";
import ContactPage from "./pages/ContactPage.tsx";
import AdminControlPanelPage from "./pages/admin/AdminControlPanelPage.tsx";

function Shell() {
  useLenis();
  useAuthInit();

  const { pathname } = useLocation();
  const isDashboard =
    pathname.startsWith("/student") ||
    pathname.startsWith("/coordinator") ||
    pathname.startsWith("/admin");

  return (
    <>
      {!isDashboard && <Navbar />}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/live" element={<LivePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />

        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/select-role" element={<SelectRolePage />} />

          <Route element={<RoleRoute allowedRoles={["STUDENT"]} />}>
            <Route path="/student" element={<StudentDashboardPage />} />
            <Route element={<RoleRoute allowedRoles={["STUDENT"]} />}>
                <Route path="/student" element={<StudentDashboardPage />} />
                  <Route path="/student/profile" element={<StudentProfilePage />} />
                  <Route path="/student/live" element={<LivePage />} />
                </Route>
          </Route>

          <Route element={<RoleRoute allowedRoles={["COORDINATOR"]} />}>
            <Route path="/coordinator" element={<CoordinatorLayout />}>
              <Route index element={<CoordinatorOverviewPage />} />
              <Route path="matches" element={<CoordinatorMatchesPage />} />
              <Route path="create-match" element={<CoordinatorCreateMatchPage />} />
              <Route path="live-scoring" element={<CoordinatorLiveScoringPage />} />
              <Route path="teams" element={<CoordinatorTeamsPage />} />
              <Route path="profile" element={<CoordinatorProfilePage />} />
            </Route>
          </Route>

          <Route element={<RoleRoute allowedRoles={["ADMIN"]} />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="tournaments" element={<AdminTournamentsPage />} />
              <Route path="coordinators" element={<AdminCoordinatorsPage />} />
              <Route path="control-panel" element={<AdminControlPanelPage />} />
            </Route>
          </Route>

          <Route element={<RoleRoute allowedRoles={["SUPER_ADMIN"]} />}>
            <Route
              path="/super-admin"
              element={<WorkspacePlaceholderPage role="SUPER_ADMIN" />}
            />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      {!isDashboard && <Footer />}
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}