'use client';

import "./globals.css";
import { App, ConfigProvider, Layout, Menu, theme, Badge, Grid } from 'antd';
import Link from 'next/link';
import { ReduxProvider } from '@/components/ReduxProvider';
import AuthGuard from '@/components/AuthGuard';
import AntdRegistry from '@/components/AntdRegistry';
import { usePathname } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { useEffect } from 'react';
import { fetchNotifications } from '@/store/slices/budgetSlice';
import {
  DashboardOutlined,
  SwapOutlined,
  PieChartOutlined,
  WalletOutlined,
  SettingOutlined,
} from '@ant-design/icons';

const { Header, Content, Sider } = Layout;
const { useBreakpoint } = Grid;

const NAV_ITEMS = [
  { key: '1', href: '/dashboard',    icon: <DashboardOutlined />, label: 'Dashboard' },
  { key: '2', href: '/transactions', icon: <SwapOutlined />,      label: 'Transactions' },
  { key: '3', href: '/budgets',      icon: <PieChartOutlined />,  label: 'Budgets' },
  { key: '4', href: '/savings',      icon: <WalletOutlined />,    label: 'Savings' },
  { key: '5', href: '/settings',     icon: <SettingOutlined />,   label: 'Settings' },
];

function AppLayout({ children }) {
  const pathname = usePathname();
  const dispatch = useDispatch();
  const screens = useBreakpoint();
  const isMobile = screens.xs || (screens.sm && !screens.md);
  const { notifications } = useSelector(s => s.budgets);
  const notificationCount = notifications?.length || 0;

  useEffect(() => { dispatch(fetchNotifications()); }, [dispatch]);

  // ── Auth pages: no navbar ─────────────────────────────────────────────────
  const AUTH_PATHS = ['/login', '/register'];
  if (AUTH_PATHS.includes(pathname)) {
    return <>{children}</>;
  }

  let selectedKey = '1';
  if (pathname) {
    if (pathname.startsWith('/transactions')) selectedKey = '2';
    else if (pathname.startsWith('/budgets'))      selectedKey = '3';
    else if (pathname.startsWith('/savings'))      selectedKey = '4';
    else if (pathname.startsWith('/settings'))     selectedKey = '5';
  }

  // Desktop sidebar menu items
  const menuItems = NAV_ITEMS.map(item => ({
    key: item.key,
    icon: item.icon,
    label: item.key === '3' ? (
      <Link href={item.href} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {item.label}
        {notificationCount > 0 && <Badge count={notificationCount} size="small" />}
      </Link>
    ) : (
      <Link href={item.href}>{item.label}</Link>
    ),
  }));

  // ── Mobile bottom nav ────────────────────────────────────────────────────────
  if (isMobile) {
    return (
      <Layout style={{ minHeight: '100vh', background: '#f5f5f5' }}>
        <Content style={{ padding: '16px 12px', paddingBottom: 80 }}>
          <AuthGuard>{children}</AuthGuard>
        </Content>

        {/* Fixed bottom tab bar */}
        <nav style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: 64,
          background: '#141414',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          zIndex: 1000,
          borderTop: '1px solid #2a2a2a',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}>
          {NAV_ITEMS.map(item => {
            const isActive = selectedKey === item.key;
            const hasNotif = item.key === '3' && notificationCount > 0;
            return (
              <Link
                key={item.key}
                href={item.href}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                  padding: '8px 12px',
                  borderRadius: 12,
                  background: isActive ? 'rgba(22, 119, 255, 0.15)' : 'transparent',
                  transition: 'background 0.2s',
                  textDecoration: 'none',
                  minWidth: 56,
                  position: 'relative',
                }}
              >
                <Badge count={hasNotif ? notificationCount : 0} size="small" offset={[4, -2]}>
                  <span style={{
                    fontSize: 22,
                    color: isActive ? '#1677ff' : '#8c8c8c',
                    display: 'flex',
                    transition: 'color 0.2s',
                  }}>
                    {item.icon}
                  </span>
                </Badge>
                <span style={{
                  fontSize: 10,
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? '#1677ff' : '#8c8c8c',
                  transition: 'color 0.2s',
                }}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </Layout>
    );
  }

  // ── Desktop sidebar layout ────────────────────────────────────────────────────
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible breakpoint="lg">
        <div style={{ height: '32px', margin: '16px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: 6 }} />
        <Menu
          theme="dark"
          selectedKeys={[selectedKey]}
          mode="inline"
          items={menuItems}
        />
      </Sider>
      <Layout>
        <Header style={{ display: 'flex', alignItems: 'center', background: '#fff', padding: '0 24px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ color: '#000', fontSize: '20px', fontWeight: 700 }}>Personal Finance</div>
        </Header>
        <Content style={{ padding: '24px' }}>
          <div style={{ background: '#fff', minHeight: 280, padding: 24, borderRadius: 8 }}>
            <AuthGuard>{children}</AuthGuard>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ReduxProvider>
          <AntdRegistry>
            <App>
              <ConfigProvider theme={{ algorithm: theme.defaultAlgorithm }}>
                <AppLayout>{children}</AppLayout>
              </ConfigProvider>
            </App>
          </AntdRegistry>
        </ReduxProvider>
      </body>
    </html>
  );
}
