import { Navigate } from "react-router-dom";
import { getPrimaryRole, ROLE_ROUTES } from "../lib/roles";
import { useAppSelector } from "../store/hooks";

// No select-role screen anymore: send the user straight to their
// highest-priority workspace. Kept so old links/bookmarks still work.
export default function SelectRolePage() {
  const user = useAppSelector((state) => state.auth.user);
  const primaryRole = getPrimaryRole(user?.roles);
  return <Navigate to={primaryRole ? ROLE_ROUTES[primaryRole] : "/login"} replace />;
}