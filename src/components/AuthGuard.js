'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { logoutUser } from '@/store/slices/authSlice';
import useAuth from './useAuth';

export const publicPaths = ['/login', '/register', '/forgot-password'];

const AuthGuard = ({ children }) => {
  const router = useRouter();
  const dispatch = useDispatch();
  const pathname = usePathname();
  const { isAuthenticated, loading: authLoading, authChecked, sessionExpired } = useAuth();

  useEffect(() => {
    // Wait until the initial auth check is complete
    if (!authChecked) return;

    const isPublicPath = publicPaths.includes(pathname);

    if (sessionExpired && !isPublicPath) {
      // Token expired — call logout to clear server cookie, then redirect
      dispatch(logoutUser()).finally(() => {
        router.replace('/login');
      });
      return;
    }

    if (!isAuthenticated && !isPublicPath) {
      // Not authenticated and not on public path — redirect to login
      router.replace('/login');
    } else if (isAuthenticated && isPublicPath) {
      // Already authenticated and on a login/register page — redirect to dashboard
      router.replace('/dashboard');
    }
  }, [router, pathname, isAuthenticated, authChecked, sessionExpired, dispatch]);

  // Show loading while the first auth check is in progress
  if (!authChecked && authLoading) {
    return <div style={{ padding: '24px', textAlign: 'center' }}>Loading...</div>;
  }

  return <>{children}</>;
};

export default AuthGuard;
