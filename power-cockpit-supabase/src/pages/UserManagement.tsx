import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  UserPlus,
  Edit2,
  Trash2,
  Search,
  X,
  Check,
  Shield,
  User,
  Package,
  Key,
} from 'lucide-react';
import { UserProfile } from '../lib/supabase';
import {
  getAllUsers,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
} from '../lib/mockDatabase';

const ROLE_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  admin: { label: '管理员', color: 'text-indigo-600', bg: 'bg-indigo-100' },
  auditor: { label: '审核员', color: 'text-blue-600', bg: 'bg-blue-100' },
  meter_reader: { label: '抄表员', color: 'text-green-600', bg: 'bg-green-100' },
  production_entry: { label: '产量录入', color: 'text-purple-600', bg: 'bg-purple-100' },
  user: { label: '普通用户', color: 'text-gray-600', bg: 'bg-gray-100' },
};

export default function UserManagement() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [showResetPwdModal, setShowResetPwdModal] = useState(false);
  const [resetPwdUser, setResetPwdUser] = useState<UserProfile | null>(null);

  // 表单状态
  const [formData, setFormData] = useState({
    user_id: '',
    username: '',
    password: '',
    role: 'meter_reader' as UserProfile['role'],
  });

  // 当前登录用户（从 localStorage 读取）
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    // 检查登录状态
    const savedUser = localStorage.getItem('power_cockpit_user');
    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setCurrentUser(user);
      } catch (e) {
        console.error('恢复登录状态失败:', e);
      }
    }
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await getAllUsers();
      setUsers(data);
    } catch (err) {
      console.error('加载用户失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(
    (user) =>
      user.username.includes(searchTerm) ||
      user.user_id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openCreateModal = () => {
    setEditingUser(null);
    setFormData({
      user_id: '',
      username: '',
      password: '',
      role: 'meter_reader',
    });
    setShowModal(true);
  };

  const openEditModal = (user: UserProfile) => {
    setEditingUser(user);
    setFormData({
      user_id: user.user_id,
      username: user.username,
      password: '', // 不显示密码
      role: user.role,
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (editingUser) {
        // 更新用户
        const updates: Partial<UserProfile> = {
          username: formData.username,
          role: formData.role,
        };
        if (formData.password) {
          (updates as any).password = formData.password;
        }
        await updateUser(editingUser.user_id, updates);
      } else {
        // 创建用户
        await createUser({
          user_id: formData.user_id,
          username: formData.username,
          password: formData.password || '123456',
          role: formData.role,
        });
      }

      setShowModal(false);
      loadUsers();
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  const handleDelete = async (user: UserProfile) => {
    if (user.user_id === currentUser?.user_id) {
      alert('不能删除自己！');
      return;
    }

    if (confirm(`确定要删除用户 "${user.username}" (${user.user_id}) 吗？`)) {
      try {
        await deleteUser(user.user_id);
        loadUsers();
      } catch (err: any) {
        alert(err.message || '删除失败');
      }
    }
  };

  const handleResetPassword = async () => {
    if (!resetPwdUser || !formData.password) return;

    try {
      await resetUserPassword(resetPwdUser.user_id, formData.password);
      setShowResetPwdModal(false);
      setResetPwdUser(null);
      setFormData({ ...formData, password: '' });
      alert('密码重置成功！');
    } catch (err: any) {
      alert(err.message || '重置失败');
    }
  };

  const openResetPwdModal = (user: UserProfile) => {
    setResetPwdUser(user);
    setFormData({ ...formData, password: '' });
    setShowResetPwdModal(true);
  };

  // 非管理员无法访问此页面
  if (currentUser && currentUser.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800 mb-4">权限不足</h2>
          <p className="text-gray-500 mb-6">只有管理员才能访问用户管理页面</p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-3 bg-blue-600 text-white rounded-xl"
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* 顶部导航 */}
      <div className="bg-white shadow-sm sticky top-0 z-10">
        <div className="flex items-center px-4 py-3">
          <button onClick={() => navigate(-1)} className="p-2 -ml-2">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <h1 className="flex-1 text-center font-bold text-lg">用户管理</h1>
          <button
            onClick={openCreateModal}
            className="p-2 -mr-2 text-blue-600"
          >
            <UserPlus className="w-6 h-6" />
          </button>
        </div>

        {/* 搜索框 */}
        <div className="px-4 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="搜索用户名或账号..."
              className="w-full pl-10 pr-4 py-2 bg-gray-100 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {/* 用户列表 */}
      <div className="p-4 space-y-3">
        {loading ? (
          <div className="text-center py-8 text-gray-500">加载中...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-8 text-gray-500">暂无用户</div>
        ) : (
          filteredUsers.map((user) => {
            const roleInfo = ROLE_LABELS[user.role] || ROLE_LABELS.user;
            const isCurrentUser = user.user_id === currentUser?.user_id;

            return (
              <div
                key={user.id}
                className="bg-white rounded-xl p-4 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  {/* 头像 */}
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${roleInfo.bg}`}>
                    {user.role === 'admin' || user.role === 'auditor' ? (
                      <Shield className={`w-6 h-6 ${roleInfo.color}`} />
                    ) : user.role === 'production_entry' ? (
                      <Package className={`w-6 h-6 ${roleInfo.color}`} />
                    ) : (
                      <User className={`w-6 h-6 ${roleInfo.color}`} />
                    )}
                  </div>

                  {/* 用户信息 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-800">{user.username}</span>
                      {isCurrentUser && (
                        <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-600 rounded">当前</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500">{user.user_id}</p>
                    <span className={`inline-block mt-1 px-2 py-0.5 text-xs rounded ${roleInfo.bg} ${roleInfo.color}`}>
                      {roleInfo.label}
                    </span>
                  </div>

                  {/* 操作按钮 */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => openResetPwdModal(user)}
                      className="p-2 text-yellow-600 hover:bg-yellow-50 rounded-lg"
                      title="重置密码"
                    >
                      <Key className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => openEditModal(user)}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                      title="编辑"
                    >
                      <Edit2 className="w-5 h-5" />
                    </button>
                    {!isCurrentUser && (
                      <button
                        onClick={() => handleDelete(user)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                        title="删除"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 创建/编辑用户弹窗 */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-bold text-lg">
                {editingUser ? '编辑用户' : '新建用户'}
              </h3>
              <button onClick={() => setShowModal(false)}>
                <X className="w-6 h-6 text-gray-400" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  用户账号 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.user_id}
                  onChange={(e) => setFormData({ ...formData, user_id: e.target.value })}
                  disabled={!!editingUser}
                  className="w-full px-4 py-2 border rounded-lg disabled:bg-gray-100"
                  placeholder="如：CB005"
                  required
                />
                {!editingUser && (
                  <p className="mt-1 text-xs text-gray-500">账号创建后不可修改</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  用户姓名 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg"
                  placeholder="请输入姓名"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  密码 {!editingUser && <span className="text-red-500">*</span>}
                  {editingUser && <span className="text-gray-400 font-normal">（留空则不修改）</span>}
                </label>
                <input
                  type="text"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg"
                  placeholder={editingUser ? '留空保持原密码' : '默认密码：123456'}
                  required={!editingUser}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  用户角色 <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as UserProfile['role'] })}
                  className="w-full px-4 py-2 border rounded-lg"
                >
                  <option value="meter_reader">抄表员</option>
                  <option value="production_entry">产量录入</option>
                  <option value="auditor">审核员</option>
                  <option value="admin">管理员</option>
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2 border rounded-lg text-gray-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-blue-600 text-white rounded-lg"
                >
                  <Check className="w-5 h-5 mx-auto" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 重置密码弹窗 */}
      {showResetPwdModal && resetPwdUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-bold text-lg">重置密码</h3>
              <button onClick={() => setShowResetPwdModal(false)}>
                <X className="w-6 h-6 text-gray-400" />
              </button>
            </div>

            <div className="p-4">
              <p className="text-gray-600 mb-4">
                为用户 <strong>{resetPwdUser.username}</strong> 设置新密码：
              </p>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  新密码 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg"
                  placeholder="请输入新密码"
                  required
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowResetPwdModal(false)}
                  className="flex-1 py-2 border rounded-lg text-gray-600"
                >
                  取消
                </button>
                <button
                  onClick={handleResetPassword}
                  className="flex-1 py-2 bg-yellow-500 text-white rounded-lg"
                >
                  重置密码
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
