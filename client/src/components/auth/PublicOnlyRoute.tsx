import { Navigate, Outlet } from "react-router-dom";
import { getPostAuthRedirect } from "../../lib/roles";
import { useAppSelector } from "../../store/hooks";
import AuthLoadingScreen from "./AuthLoadingScreen";

export default function PublicOnlyRoute() {
  const { isAuthenticated, isInitializing, user, activeRole } = useAppSelector(
    (state) => state.auth,
  );

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated && user) {
    const destination = getPostAuthRedirect(user, activeRole);
    if (destination) {
      return <Navigate to={destination} replace />;
    }
  }

  return <Outlet />;
}
