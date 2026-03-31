import { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Settings,
  Menu,
  X,
  Zap,
  Info,
  Download,
  LogOut,
  User,
  Home,
  QrCode,
  Users,
} from 'lucide-react';
import { mockDB } from '../lib/mockData';
import { UserProfile } from '../lib/supabase';

// 检查是否为演示模式
const IS_DEMO_MODE = !import.meta.env.VITE_SUPABASE_URL ||
                      import.meta.env.VITE_SUPABASE_URL === 'https://xxxxx.supabase.co';

interface LayoutProps {
  userRole: string;
  user?: UserProfile | null;
  onLogout?: () => void;
}

export default function Layout({ userRole, user, onLogout }: LayoutProps) {
  const [showDemoBanner, setShowDemoBanner] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleResetData = () => {
    if (confirm('确定要重置所有演示数据吗？')) {
      mockDB.clearAll();
      window.location.reload();
    }
  };

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
    navigate('/');
  };

  const getRoleName = (role: string) => {
    switch (role) {
      case 'admin': return '管理员';
      case 'auditor': return '审核员';
      case 'meter_reader': return '抄表员';
      case 'production_entry': return '生产录入';
      default: return '访客';
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin': return '管';
      case 'auditor': return '审';
      case 'meter_reader': return '抄';
      case 'production_entry': return '产';
      default: return '游';
    }
  };

  // 桌面端导航项
  const desktopNav = [
    { name: '驾驶舱', href: '/', icon: LayoutDashboard, show: true },
    { name: '数据录入', href: '/data-entry', icon: ClipboardList, show: user !== null },
    { name: '数据导出', href: '/data-export', icon: Download, show: user !== null },
    { name: '设备管理', href: '/devices', icon: Settings, show: userRole === 'admin' || userRole === 'auditor' },
    { name: '用户管理', href: '/user-management', icon: Users, show: userRole === 'admin' },
  ].filter(item => item.show);

  // 移动端底部标签栏
  const mobileTabs = [
    { name: '首页', href: '/', icon: Home, show: true },
    { name: '录入', href: '/data-entry', icon: ClipboardList, show: user !== null },
    { name: '导出', href: '/data-export', icon: Download, show: user !== null },
    { name: '我的', href: user ? '#' : '/login', icon: User, show: true, isUser: true },
  ].filter(item => item.show);

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-gray-100 pb-16 lg:pb-0">
      {/* 演示模式提示条 - 移动端优化 */}
      {IS_DEMO_MODE && showDemoBanner && (
        <div className="bg-blue-600 text-white px-3 py-2 flex items-center justify-between text-xs sm:text-sm">
          <div className="flex items-center gap-1 sm:gap-2">
            <Info className="w-3 h-3 sm:w-4 sm:h-4" />
            <span className="hidden xs:inline">
              <strong>演示模式</strong> - 数据存储在本地
            </span>
            <span className="xs:hidden">
              <strong>演示</strong>
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={handleResetData}
              className="text-xs bg-blue-700 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded hover:bg-blue-800 transition"
            >
              重置
            </button>
            <button
              onClick={() => setShowDemoBanner(false)}
              className="p-0.5 sm:p-1 hover:bg-blue-700 rounded"
            >
              <X className="w-3 h-3 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 桌面端侧边栏 */}
      <div className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r">
        <div className="p-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg">
              <Zap className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-800">包头中车戚墅堰所</h1>
              <h2 className="text-sm font-bold text-gray-800">能耗驾驶舱</h2>
              <p className="text-xs text-gray-500">{IS_DEMO_MODE ? '演示模式' : '生产模式'}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition ${
                  isActive(item.href)
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* 用户信息 */}
        <div className="p-4 border-t">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 rounded-xl">
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-blue-600 font-semibold">
                    {getRoleBadge(user.role)}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-gray-800">{user.username}</p>
                  <p className="text-xs text-gray-500">{getRoleName(user.role)} | {user.user_id}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
              >
                <LogOut className="w-4 h-4" />
                退出登录
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <Link
                to="/login"
                className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition"
              >
                <User className="w-4 h-4" />
                登录系统
              </Link>
              <p className="text-xs text-gray-500 text-center">
                登录后使用完整功能
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 移动端顶部栏 - 优化 */}
      <div className="lg:hidden bg-white shadow-sm sticky top-0 z-40">
        <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-gray-800 text-sm sm:text-base truncate">能耗驾驶舱</span>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            {!user ? (
              <Link
                to="/login"
                className="flex items-center gap-1 px-2 sm:px-3 py-1.5 bg-blue-600 text-white text-xs sm:text-sm rounded-lg"
              >
                <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden xs:inline">登录</span>
              </Link>
            ) : (
              <>
                <div className="flex items-center gap-1 sm:gap-2">
                  <div className="w-6 h-6 sm:w-8 sm:h-8 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 font-bold text-xs sm:text-sm">
                      {getRoleBadge(user.role)}
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm text-gray-600 hidden xs:inline">{user.username}</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-gray-500 hover:bg-gray-100 rounded"
                >
                  <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </>
            )}
            {user && (userRole === 'admin' || userRole === 'auditor') && (
              <Link
                to="/devices"
                className="p-1.5 sm:p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="lg:pl-64">
        <main className="min-h-screen">
          <Outlet />
        </main>
      </div>

      {/* 移动端底部标签栏 - 优化 */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg z-50 safe-area-bottom">
        <div className="flex items-center justify-around py-1.5 sm:py-2">
          {mobileTabs.map((item) => {
            if (item.isUser) {
              return user ? (
                <div key={item.name} className="flex flex-col items-center px-2 py-0.5">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 font-bold text-xs sm:text-sm">
                      {getRoleBadge(user.role)}
                    </span>
                  </div>
                  <span className="text-xs text-blue-600 mt-0.5 font-medium">{user.username}</span>
                </div>
              ) : (
                <Link
                  key={item.name}
                  to={item.href || '/login'}
                  className="flex flex-col items-center px-2 py-0.5 text-gray-500"
                >
                  <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                  <span className="text-xs mt-0.5">{item.name}</span>
                </Link>
              );
            }

            const active = isActive(item.href);
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`flex flex-col items-center px-2 py-0.5 transition ${
                  active
                    ? 'text-blue-600'
                    : 'text-gray-500'
                }`}
              >
                <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                <span className="text-xs mt-0.5 font-medium">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
