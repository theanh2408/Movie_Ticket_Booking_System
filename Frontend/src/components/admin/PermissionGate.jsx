import { useAdminAuth } from '../../context/adminAuthContextValue';

export const PermissionGate = ({ allowedRoles = [], children, fallback = null }) => {
  const { role } = useAdminAuth();

  if (!role || (allowedRoles.length > 0 && !allowedRoles.includes(role))) {
    return fallback;
  }

  return children;
};
