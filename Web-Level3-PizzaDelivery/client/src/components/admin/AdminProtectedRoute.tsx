import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import type { Permission } from '../../types/api';
import { HttpErrorView } from '../common/HttpErrorView';
import { PageSkeleton } from '../common/StatusStates';

interface AdminProtectedRouteProps {
  children: React.ReactNode;
  requiredPermission?: Permission;
}

export function AdminProtectedRoute({
  children,
  requiredPermission,
}: AdminProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background p-gutter-xl max-w-[1280px] mx-auto">
        <PageSkeleton />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }

  const hasPermission =
    user.role === 'admin' &&
    (!requiredPermission || user.permissions.includes(requiredPermission));

  if (!hasPermission) {
    return (
      <HttpErrorView
        statusCode={403}
        icon="lock"
        title="Administrator Access Required"
        description={`Your current account (${user.email}) does not have administrator permissions to view this portal.`}
        primaryLabel="Return to Storefront"
        primaryTo="/"
        secondaryLabel="Admin Sign In"
        secondaryTo="/admin/login"
        withLayout={false}
      />
    );
  }

  return <>{children}</>;
}
