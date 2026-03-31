import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getDevices, addMeterReading, getLatestReading } from '../lib/mockDatabase';
import { canUserOperateDevice } from '../lib/mockData';
import { Device, MeterReading, UserProfile } from '../lib/supabase';
import { format } from 'date-fns';
import {
  ScanLine,
  Calendar,
  Check,
  AlertCircle,
  ArrowLeft,
  Lock,
  User,
  Zap,
  Clock,
} from 'lucide-react';

// 存储键名
const STORAGE_KEYS = {
  USER: 'power_cockpit_user',
};

export default function ScanEntry() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [device, setDevice] = useState<Device | null>(null);
  const [lastReading, setLastReading] = useState<MeterReading | null>(null);
  const [readingDate, setReadingDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [currentReading, setCurrentReading] = useState('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 用户登录状态
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<string>('guest');
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(false);

  useEffect(() => {
    // 检查登录状态
    const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setCurrentUser(user);
        // 确保角色有效
        const validRole = ['admin', 'auditor', 'meter_reader'].includes(user.role) ? user.role : 'guest';
        setUserRole(validRole);
      } catch (e) {
        console.error('恢复登录状态失败:', e);
      }
    }
  }, []);

  useEffect(() => {
    // 加载设备信息
    loadDevice();
  }, [deviceId, userRole]);

  const loadDevice = async () => {
    if (!deviceId) {
      setError('无效的设备编号');
      setLoading(false);
      setPermissionChecked(true);
      return;
    }

    setLoading(true);
    try {
      // 解码设备ID
      const decodedDeviceId = decodeURIComponent(deviceId);
      const devices = await getDevices();
      const foundDevice = devices.find(d => d.device_id === decodedDeviceId);

      if (!foundDevice) {
        setError(`未找到设备: ${decodedDeviceId}`);
        setLoading(false);
        setPermissionChecked(true);
        return;
      }

      setDevice(foundDevice);

      // 检查权限 - 管理员和审核员总是有权限
      if (userRole === 'admin' || userRole === 'auditor') {
        setHasPermission(true);
      } else if (userRole === 'meter_reader' && currentUser) {
        const canOperate = canUserOperateDevice(currentUser.user_id, userRole, foundDevice.device_id);
        setHasPermission(canOperate);
      } else {
        setHasPermission(false);
      }

      setPermissionChecked(true);

      // 加载上次读数
      const last = await getLatestReading(foundDevice.device_id);
      setLastReading(last);
    } catch (err) {
      console.error('加载设备失败:', err);
      setError('加载设备失败');
      setPermissionChecked(true);
    } finally {
      setLoading(false);
    }
  };

  const calculateEstimatedUsage = () => {
    if (!lastReading || !currentReading) return 0;
    const multiplier = device?.multiplier || 1;
    return (parseFloat(currentReading) - lastReading.current_reading) * multiplier;
  };

  const handleSubmit = async () => {
    if (!currentUser) {
      setError('请先登录');
      return;
    }

    if (!hasPermission) {
      setError('您没有权限录入该设备的数据');
      return;
    }

    if (!currentReading || parseFloat(currentReading) <= 0) {
      setError('请输入有效的读数');
      return;
    }

    if (lastReading && parseFloat(currentReading) < lastReading.current_reading) {
      setError('本次读数不能小于上次读数');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await addMeterReading({
        device_id: device!.device_id,
        reading_date: readingDate,
        current_reading: parseFloat(currentReading),
        meter_reader: currentUser.username,
        remarks: remarks || '扫码录入',
      });

      setSuccess('录入成功！');
      setCurrentReading('');
      setRemarks('');

      // 重新加载上次读数
      const last = await getLatestReading(device!.device_id);
      setLastReading(last);

      // 2秒后返回
      setTimeout(() => {
        navigate('/');
      }, 2000);
    } catch (err: any) {
      setError(err.message || '保存失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = () => {
    navigate('/');
  };

  // 加载中状态 - 仅当设备未加载且权限未检查时显示
  if (loading && !permissionChecked) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4 animate-pulse">
          <ScanLine className="w-8 h-8 text-green-600" />
        </div>
        <p className="text-gray-500">正在加载...</p>
      </div>
    );
  }

  // 设备未找到
  if (error && !device) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-red-500 text-white px-4 py-3 flex items-center gap-3">
          <button onClick={handleBack} className="p-1">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <span className="font-medium">设备未找到</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-4">
            <AlertCircle className="w-10 h-10 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">{error}</h2>
          <p className="text-gray-500 mb-6">请检查设备编号是否正确</p>
          <button
            onClick={handleBack}
            className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl"
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  // 未登录状态 - 显示简洁登录卡片
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        {/* 顶部状态栏 */}
        <div className="bg-green-500 text-white px-4 py-4">
          <div className="flex items-center justify-between">
            <button onClick={handleBack} className="p-1">
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div className="flex items-center gap-2">
              <ScanLine className="w-5 h-5" />
              <span className="font-medium">扫码录入</span>
            </div>
            <div className="w-10"></div>
          </div>
        </div>

        {/* 设备信息 */}
        {device && (
          <div className="px-4 py-3 bg-gray-50 border-b">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                <Zap className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h2 className="font-bold text-gray-800">{device.device_name}</h2>
                <p className="text-sm text-gray-500">{device.device_id}</p>
              </div>
            </div>
          </div>
        )}

        {/* 登录卡片 */}
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mb-6">
            <Lock className="w-10 h-10 text-blue-600" />
          </div>

          <h2 className="text-2xl font-bold text-gray-800 mb-2">需要登录</h2>
          <p className="text-gray-500 text-center mb-8">
            登录后即可录入 <span className="font-medium text-gray-700">{device?.device_name}</span> 的数据
          </p>

          <button
            onClick={() => navigate('/login')}
            className="w-full max-w-xs py-4 bg-green-500 text-white font-bold rounded-2xl shadow-lg flex items-center justify-center gap-2 mb-3"
          >
            <User className="w-5 h-5" />
            登录账号
          </button>

          <button
            onClick={handleBack}
            className="text-gray-400 py-3"
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  // 无权限状态
  if (!hasPermission) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-yellow-500 text-white px-4 py-4">
          <div className="flex items-center justify-between">
            <button onClick={handleBack} className="p-1">
              <ArrowLeft className="w-6 h-6" />
            </button>
            <span className="font-medium">权限不足</span>
            <div className="w-10"></div>
          </div>
        </div>

        {device && (
          <div className="px-4 py-3 bg-gray-50 border-b">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                <Zap className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h2 className="font-bold text-gray-800">{device.device_name}</h2>
                <p className="text-sm text-gray-500">{device.device_id}</p>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-20 h-20 bg-yellow-100 rounded-full flex items-center justify-center mb-6">
            <AlertCircle className="w-10 h-10 text-yellow-600" />
          </div>

          <h2 className="text-xl font-bold text-gray-800 mb-2">权限不足</h2>
          <p className="text-gray-500 text-center mb-2">
            您没有权限录入该设备数据
          </p>
          <p className="text-sm text-gray-400 mb-6">
            当前账号：{currentUser.username}
          </p>

          <button
            onClick={handleBack}
            className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl"
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  // 正常录入界面 - 小程序风格
  return (
    <div className="min-h-screen bg-white flex flex-col" style={{ maxWidth: '480px', margin: '0 auto' }}>
      {/* 顶部状态栏 - 绿色主题 */}
      <div className="bg-green-500 text-white px-4 py-4 shadow-md">
        <div className="flex items-center justify-between">
          <button onClick={handleBack} className="p-1 hover:bg-green-600 rounded-lg">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
              <ScanLine className="w-4 h-4" />
            </div>
            <span className="font-bold">扫码录入</span>
          </div>
          <div className="flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full">
            <User className="w-4 h-4" />
            <span className="text-sm">{currentUser.username}</span>
          </div>
        </div>
      </div>

      {/* 设备信息卡片 */}
      <div className="px-4 py-4 bg-gradient-to-r from-green-50 to-blue-50">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center">
            <Zap className="w-8 h-8 text-green-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-gray-800">{device?.device_name}</h2>
            <p className="text-sm text-gray-500">{device?.meter_number}</p>
            {device?.area && (
              <p className="text-xs text-gray-400 mt-1">位置：{device.area}</p>
            )}
          </div>
        </div>
      </div>

      {/* 上次读数提示 */}
      {lastReading && (
        <div className="px-4 py-3 bg-blue-50 border-y border-blue-100 flex items-center justify-between">
          <div className="flex items-center gap-2 text-blue-700">
            <Clock className="w-4 h-4" />
            <span className="text-sm">上次读数</span>
          </div>
          <div className="text-blue-800 font-semibold">
            {lastReading.current_reading.toFixed(2)} kWh
            <span className="text-blue-400 text-sm ml-2">({lastReading.reading_date})</span>
          </div>
        </div>
      )}

      {/* 表单区域 */}
      <div className="flex-1 p-4">
        {/* 消息提示 */}
        {success && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-2xl text-green-600 flex items-center gap-3">
            <Check className="w-6 h-6 flex-shrink-0" />
            <span className="font-medium">{success}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-2xl text-red-600 flex items-center gap-3">
            <AlertCircle className="w-6 h-6 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 录入表单卡片 */}
        <div className="bg-gray-50 rounded-3xl p-5">
          <h3 className="text-lg font-bold text-gray-800 mb-4">录入本次读数</h3>

          <div className="space-y-4">
            {/* 抄表日期 */}
            <div>
              <label className="block text-sm text-gray-500 mb-2">抄表日期</label>
              <div className="relative">
                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="date"
                  value={readingDate}
                  onChange={(e) => setReadingDate(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-green-500 focus:border-transparent text-lg"
                />
              </div>
            </div>

            {/* 本次读数 - 大输入框 */}
            <div>
              <label className="block text-sm text-gray-500 mb-2">
                本次读数 <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  value={currentReading}
                  onChange={(e) => setCurrentReading(e.target.value)}
                  className="w-full px-4 py-5 bg-white border-2 border-green-200 rounded-2xl focus:ring-2 focus:ring-green-500 focus:border-green-500 text-3xl text-center font-bold"
                  placeholder="0.00"
                  autoFocus
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium">kWh</span>
              </div>
            </div>

            {/* 预估用电量 */}
            {currentReading && lastReading && parseFloat(currentReading) >= 0 && (
              <div className="p-4 bg-green-50 rounded-2xl border border-green-100">
                <div className="flex items-center justify-between">
                  <span className="text-green-700">预估用电量</span>
                  <span className="text-2xl font-bold text-green-600">
                    {calculateEstimatedUsage().toFixed(2)} <span className="text-sm font-normal">kWh</span>
                  </span>
                </div>
              </div>
            )}

            {/* 备注 */}
            <div>
              <label className="block text-sm text-gray-500 mb-2">备注（可选）</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="添加备注..."
              />
            </div>

            {/* 提交按钮 */}
            <button
              onClick={handleSubmit}
              disabled={submitting || !device}
              className="w-full py-5 bg-green-500 text-white font-bold rounded-2xl shadow-lg hover:bg-green-600 active:bg-green-700 transition disabled:opacity-50 text-lg mt-2"
            >
              {submitting ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  保存中...
                </span>
              ) : (
                '确认录入'
              )}
            </button>
          </div>
        </div>

        {/* 底部提示 */}
        <p className="text-center text-xs text-gray-400 mt-4">
          本次读数必须大于或等于上次读数
        </p>
      </div>

      {/* 底部安全区 */}
      <div className="h-6 bg-white"></div>
    </div>
  );
}
