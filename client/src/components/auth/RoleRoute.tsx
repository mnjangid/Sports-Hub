import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getValidRoles } from "../../lib/roles";
import { useAppSelector } from "../../store/hooks";
import type { UserRoleName } from "../../types/auth";
import UnauthorizedPage from "../../pages/UnauthorizedPage";
import AuthLoadingScreen from "./AuthLoadingScreen";

interface RoleRouteProps {
  allowedRoles: UserRoleName[];
}

export default function RoleRoute({ allowedRoles }: RoleRouteProps) {
  const location = useLocation();
  const { isAuthenticated, isInitializing, user } = useAppSelector(
    (state) => state.auth,
  );

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const userRoles = getValidRoles(user.roles);
  const hasPermission = allowedRoles.some((role) => userRoles.includes(role));

  if (!hasPermission) {
    return <UnauthorizedPage />;
  }

  return <Outlet />;
}
