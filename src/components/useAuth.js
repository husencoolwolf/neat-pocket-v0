import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchUser } from '@/store/slices/authSlice';
import { usePathname } from 'next/navigation';
import { publicPaths } from '@/components/AuthGuard';

const useAuth = () => {
  const dispatch = useDispatch();
  const { isAuthenticated, loading, user, authChecked, sessionExpired } = useSelector((state) => state.auth);
  const pathname = usePathname();

  useEffect(() => {
    const isPublicPath = publicPaths.includes(pathname);

    // Only fetch user if:
    // 1. Not authenticated
    // 2. Not currently loading
    // 3. Auth has NOT been checked yet (prevents infinite loop after 401)
    // 4. Session has NOT expired (prevents re-fetching after token expiry)
    // 5. Not on a public path
    if (!isAuthenticated && !loading && !authChecked && !sessionExpired && !isPublicPath) {
      dispatch(fetchUser());
    }
  }, [isAuthenticated, loading, authChecked, sessionExpired, dispatch, pathname]);

  return { isAuthenticated, loading, user, authChecked, sessionExpired };
};

export default useAuth;