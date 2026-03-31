import { useState, useEffect, lazy, Suspense } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { initializeDatabase } from './lib/database';
import { UserProfile, USE_SUPABASE } from './lib/supabase';
import Layout from './components/Layout';
import Login from './pages/Login';
import ScanEntry from './pages/ScanEntry';

// 懒加载页面组件
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DataEntry = lazy(() => import('./pages/DataEntry'));
const DataExport = lazy(() => import('./pages/DataExport'));
const DeviceManagement = lazy(() => import('./pages/DeviceManagement'));
const UserManagement = lazy(() => import('./pages/UserManagement'));

// 检查是否为演示模式
const IS_DEMO_MODE = !USE_SUPABASE;

// 存储键名
const STORAGE_KEYS = {
  USER: 'power_cockpit_user',
};

// 加载指示器组件
function PageLoader() {
  const [dots, setDots] = useState(1);

  useEffect(() => {
    const interval = setInterval(() => {
      setDots(d => d >= 3 ? 1 : d + 1);
    }, 300);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900">
      <div className="text-center text-white">
        <div className="w-10 h-10 border-3 border-white/30 border-t-white rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-lg font-medium">加载中{'.'.repeat(dots)}</p>
        <p className="text-sm text-white/60 mt-1">请稍候...</p>
      </div>
    </div>
  );
}

// 初始加载指示器
function InitialLoader() {
  const [dots, setDots] = useState(1);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // 模拟进度
    const progressInterval = setInterval(() => {
      setProgress(p => {
        if (p >= 90) {
          clearInterval(progressInterval);
          return p;
        }
        return p + Math.random() * 15;
      });
    }, 200);

    // 点动画
    const dotsInterval = setInterval(() => {
      setDots(d => d >= 3 ? 1 : d + 1);
    }, 300);

    return () => {
      clearInterval(progressInterval);
      clearInterval(dotsInterval);
    };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900">
      <div className="text-center text-white max-w-xs">
        <div className="w-16 h-16 border-4 border-white/30 border-t-white rounded-full animate-spin mx-auto mb-6"></div>
        <h2 className="text-xl font-bold mb-2">电能驾驶舱</h2>
        <p className="text-white/80 mb-4">{IS_DEMO_MODE ? '正在加载演示数据...' : '正在初始化...'}</p>
        <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-400 to-cyan-400 transition-all duration-300"
            style={{ width: `${Math.min(progress, 95)}%` }}
          ></div>
        </div>
        <p className="text-sm text-white/60 mt-2">{Math.round(progress)}%</p>
      </div>
    </div>
  );
}

function App() {
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<string>('guest');

  useEffect(() => {
    // 初始化数据库（使用 requestIdleCallback 优化）
    const init = async () => {
      try {
        await initializeDatabase();
        console.log(IS_DEMO_MODE ? '演示模式初始化完成' : '数据库初始化完成');

        // 从localStorage恢复登录状态
        const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
        if (savedUser) {
          try {
            const user = JSON.parse(savedUser);
            setCurrentUser(user);
            const validRole = ['admin', 'auditor', 'meter_reader', 'production_entry'].includes(user.role) ? user.role : 'guest';
            setUserRole(validRole);
          } catch (e) {
            console.error('恢复登录状态失败:', e);
          }
        }
      } finally {
        // 立即切换到 Dashboard，让骨架屏接管加载状态
        setLoading(false);
      }
    };

    init();
  }, []);

  // 登录处理
  const handleLogin = (user: UserProfile) => {
    setCurrentUser(user);
    const validRole = ['admin', 'auditor', 'meter_reader', 'production_entry'].includes(user.role) ? user.role : 'meter_reader';
    setUserRole(validRole);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  };

  // 登出处理
  const handleLogout = () => {
    setCurrentUser(null);
    setUserRole('guest');
    localStorage.removeItem(STORAGE_KEYS.USER);
  };

  // 需要登录的页面包装器
  const requireAuth = (children: React.ReactNode) => {
    if (!currentUser && !IS_DEMO_MODE) {
      return <Navigate to="/login" replace />;
    }
    return <>{children}</>;
  };

  // 初始加载状态
  if (loading) {
    return <InitialLoader />;
  }

  return (
    <HashRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* 扫码录入页面（独立页面，游客可访问但只能看不能录入） */}
          <Route path="/scan/:deviceId" element={<ScanEntry />} />

          {/* 登录页面 */}
          {!currentUser && (
            <Route path="/login" element={<Login onLogin={handleLogin} />} />
          )}

          {/* 主页路由 */}
          <Route path="/" element={<Layout userRole={userRole} user={currentUser} onLogout={handleLogout} />}>
            {/* 首页 - 游客可访问 */}
            <Route index element={<Dashboard />} />

            {/* 数据录入 - 需要登录 */}
            <Route path="data-entry" element={
              requireAuth(<DataEntry userRole={userRole} userId={currentUser?.user_id} />)
            } />

            {/* 数据导出 - 需要登录 */}
            <Route path="data-export" element={
              requireAuth(<DataExport userRole={userRole} />)
            } />

            {/* 设备管理 - 仅管理员/审核员可访问 */}
            <Route path="devices" element={
              (userRole === 'admin' || userRole === 'auditor') ? <DeviceManagement /> : <Navigate to="/" />
            } />

            {/* 用户管理 - 仅管理员可访问 */}
            <Route path="user-management" element={
              userRole === 'admin' ? <UserManagement /> : <Navigate to="/" />
            } />
          </Route>

          {/* 其他未匹配路由跳转首页 */}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}

export default App;
