import { useState, useEffect } from 'react';
import { Eye, EyeOff, Zap } from 'lucide-react';
import { UserProfile, supabase, USE_SUPABASE } from '../lib/supabase';
import { login as dbLogin } from '../lib/mockDatabase';
import { getUserProfile } from '../lib/mockData';

interface LoginProps {
  onLogin: (user: UserProfile) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // 如果是 Supabase 模式，尝试自动登录
    if (USE_SUPABASE) {
      checkSupabaseAuth();
    }
  }, []);

  const checkSupabaseAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      // 从 profiles 表获取用户信息
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', session.user.id)
        .single();

      if (profile) {
        onLogin({
          id: profile.id,
          user_id: profile.user_id,
          username: profile.username,
          role: profile.role,
          created_at: profile.created_at
        });
      }
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      let user: UserProfile | null = null;

      if (USE_SUPABASE) {
        // Supabase 云端认证模式
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: `${username}@powercockpit.local`,
          password: password
        });

        if (authError) {
          // 如果云端认证失败，尝试本地数据库
          user = await dbLogin(username, password);
          if (!user) {
            setError('账号或密码错误');
            return;
          }
        } else if (data.user) {
          // 从 profiles 表获取用户信息
          const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('*')
            .eq('user_id', data.user.id)
            .single();

          if (profileError || !profile) {
            // 如果 profiles 表没有记录，尝试从本地数据获取
            const localProfile = getUserProfile(username);
            if (localProfile) {
              user = localProfile;
            } else {
              setError('用户信息不存在，请联系管理员');
              return;
            }
          } else {
            user = {
              id: profile.id,
              user_id: profile.user_id,
              username: profile.username,
              role: profile.role,
              created_at: profile.created_at
            };
          }
        }
      } else {
        // 本地演示模式
        user = await dbLogin(username, password);
        if (!user) {
          setError('账号或密码错误');
          return;
        }
      }

      // 登录成功
      onLogin(user!);
    } catch (err: any) {
      setError(err.message || '登录失败，请检查账号和密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900 p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-500 rounded-2xl mb-4 shadow-lg">
            <Zap className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">电能驾驶舱</h1>
          <p className="text-blue-200">包头中车戚墅堰所风电传动有限公司</p>
        </div>

        {/* 登录表单 */}
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 text-center">用户登录</h2>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">用户账号</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                placeholder="请输入账号"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition pr-12"
                  placeholder="请输入密码"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '登录中...' : '登录'}
            </button>
          </form>
        </div>

        {/* 账号说明 */}
        <div className="mt-4 p-4 bg-white/10 rounded-xl text-white text-sm">
          <p className="font-medium mb-2">测试账号（密码统一：123456）：</p>
          <ul className="space-y-1 text-blue-200">
            <li>CB001 - 抄表员（张子龙）</li>
            <li>CB002 - 抄表员（颉力伟）</li>
            <li>CB003 - 抄表员（刘胜宇）</li>
            <li>CB004 - 抄表员（额尔敦朝鲁）</li>
            <li>SH001 - 管理员（董浩）</li>
            <li>CL001 - 产量录入员（李子源）</li>
          </ul>
        </div>

        {/* 底部信息 */}
        <p className="text-center text-blue-200 text-sm mt-6">
          © 2024 电能驾驶舱 · 工厂电力数据管理专家
        </p>
      </div>
    </div>
  );
}
