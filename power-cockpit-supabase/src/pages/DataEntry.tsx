import { useState, useEffect, useRef } from 'react';
import { getDevices, addMeterReading, batchAddMeterReadings, getLatestReading, updateProduction, getProductionData } from '../lib/mockDatabase';
import { Device, MeterReading } from '../lib/supabase';
import { getUserDevices, canUserOperateDevice } from '../lib/mockData';
import { format } from 'date-fns';
import {
  ClipboardList,
  Plus,
  Calendar,
  ChevronDown,
  Check,
  AlertCircle,
  Upload,
  Package,
  ScanLine,
  X,
  Shield,
  Lock,
} from 'lucide-react';

// 获取设备的显示名称（区分主设备和子计量表）
function getMeterDisplayName(device: Device, allDevices: Device[]): string {
  if (device.parent_device_id) {
    // 子计量表，显示 "设备名 - 电表编号"
    const parent = allDevices.find(d => d.device_id === device.parent_device_id);
    return `${parent?.device_name || '未知设备'} - ${device.meter_number}`;
  }
  // 主设备，检查是否有子计量表
  const subMeters = allDevices.filter(d => d.parent_device_id === device.device_id);
  if (subMeters.length > 0) {
    return `${device.device_name} (含${subMeters.length}个计量表)`;
  }
  return `${device.device_name} (${device.meter_number})`;
}

interface DataEntryProps {
  userRole: string;
  userId?: string;
}

export default function DataEntry({ userRole, userId }: DataEntryProps) {
  const [mode, setMode] = useState<'single' | 'batch' | 'production'>('single');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [allDevices, setAllDevices] = useState<Device[]>([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [readingDate, setReadingDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [currentReading, setCurrentReading] = useState('');
  const [remarks, setRemarks] = useState('');
  const [lastReading, setLastReading] = useState<MeterReading | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 批量录入状态
  const [batchReadings, setBatchReadings] = useState<{ [deviceId: string]: string }>({});
  const [batchDate, setBatchDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // 产量录入状态
  const [productionDate, setProductionDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [productionQuantity, setProductionQuantity] = useState(0);
  const [productionRecorder, setProductionRecorder] = useState('');
  const [productionHistory, setProductionHistory] = useState<{ date: string; quantity: number; recorder: string }[]>([]);

  // 扫码录入状态
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanDeviceId, setScanDeviceId] = useState('');
  const [scanDeviceName, setScanDeviceName] = useState('');
  const [scanDeviceMeter, setScanDeviceMeter] = useState('');

  // 获取用户可操作的设备列表
  const userDevices = userId ? getUserDevices(userId, userRole) : [];
  const isAdminOrAuditor = userRole === 'admin' || userRole === 'auditor';

  // 权限检查 - 确保用户角色有效
  // 抄表权限：admin, auditor, meter_reader
  // 产量录入权限：admin, production_entry
  const hasMeterEntryPermission = userRole === 'admin' || userRole === 'auditor' || userRole === 'meter_reader';
  const hasProductionEntryPermission = userRole === 'admin' || userRole === 'production_entry';

  // 调试日志
  console.log('DataEntry props:', { userRole, userId });
  console.log('hasMeterEntryPermission:', hasMeterEntryPermission);
  console.log('hasProductionEntryPermission:', hasProductionEntryPermission);

  // 根据用户权限设置初始模式
  useEffect(() => {
    // 如果只有产量录入权限，设置默认模式为产量录入
    if (!hasMeterEntryPermission && hasProductionEntryPermission) {
      setMode('production');
    }
  }, [hasMeterEntryPermission, hasProductionEntryPermission]);

  useEffect(() => {
    loadDevices();
  }, [userId, userRole]);

  // 检查设备权限
  const checkDevicePermission = (deviceId: string): boolean => {
    if (isAdminOrAuditor) return true;
    return canUserOperateDevice(userId || '', userRole, deviceId);
  };

  useEffect(() => {
    if (selectedDevice) {
      loadLastReading(selectedDevice);
    }
  }, [selectedDevice]);

  // 加载产量历史记录
  const loadProductionHistory = async () => {
    try {
      const startDate = format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd');
      const endDate = format(new Date(), 'yyyy-MM-dd');
      const data = await getProductionData(startDate, endDate);
      setProductionHistory(data);
    } catch (err) {
      console.error('加载产量历史失败:', err);
    }
  };

  useEffect(() => {
    if (mode === 'production') {
      loadProductionHistory();
    }
  }, [mode]);

  // 提交产量记录
  const handleProductionSubmit = async () => {
    if (productionQuantity < 0) {
      setError('入库数量不能为负数');
      return;
    }
    if (!productionRecorder.trim()) {
      setError('请输入录入人姓名');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await updateProduction(productionDate, productionQuantity, productionRecorder);
      setSuccess('产量记录保存成功！');
      setProductionQuantity(0);
      await loadProductionHistory();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || '保存失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const loadDevices = async () => {
    setLoading(true);
    try {
      const data = await getDevices();
      setAllDevices(data);

      // 过滤掉多计量表设备的主设备条目（只保留子计量表）
      // 主设备是那些没有 parent_device_id 但有子设备的设备
      const filteredData = data.filter(device => {
        // 如果有 parent_device_id，则是子计量表，保留
        if (device.parent_device_id) return true;
        // 如果没有 parent_device_id，检查是否有子设备
        const hasSubDevices = data.some(d => d.parent_device_id === device.device_id);
        // 如果有子设备，则是主设备，不保留
        if (hasSubDevices) return false;
        // 否则保留（独立设备）
        return true;
      });

      // 根据用户权限过滤设备
      if (isAdminOrAuditor) {
        // 管理员/审核员可以看到所有设备（已过滤主设备）
        setDevices(filteredData);
        if (filteredData.length > 0) {
          setSelectedDevice(filteredData[0].device_id);
        }
      } else if (userId) {
        // 抄表员只能看到分配给他的设备
        const userDeviceIds = userDevices;
        const filteredDevices = filteredData.filter(d => userDeviceIds.includes(d.device_id));
        setDevices(filteredDevices);
        if (filteredDevices.length > 0) {
          setSelectedDevice(filteredDevices[0].device_id);
        }
      } else {
        setDevices([]);
      }
    } catch (err) {
      console.error('加载设备失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadLastReading = async (deviceId: string) => {
    try {
      const reading = await getLatestReading(deviceId);
      setLastReading(reading);
    } catch (err) {
      console.error('加载上次读数失败:', err);
    }
  };

  const validateReading = () => {
    if (!selectedDevice) {
      setError('请选择设备');
      return false;
    }
    // 检查设备权限
    if (!checkDevicePermission(selectedDevice)) {
      setError('您没有权限录入该设备的数据');
      return false;
    }
    if (!readingDate) {
      setError('请选择抄表日期');
      return false;
    }
    if (!currentReading || parseFloat(currentReading) <= 0) {
      setError('请输入有效的读数');
      return false;
    }
    if (lastReading && parseFloat(currentReading) < lastReading.current_reading) {
      setError('本次读数不能小于上次读数');
      return false;
    }
    return true;
  };

  const handleSingleSubmit = async () => {
    if (!validateReading()) return;

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await addMeterReading({
        device_id: selectedDevice,
        reading_date: readingDate,
        current_reading: parseFloat(currentReading),
        meter_reader: userId || '未知用户',
        remarks: remarks || undefined,
      });

      setSuccess('抄表记录保存成功！');
      setCurrentReading('');
      setRemarks('');
      loadLastReading(selectedDevice);

      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || '保存失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchSubmit = async () => {
    if (Object.keys(batchReadings).length === 0) {
      setError('请至少录入一条数据');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const readings = Object.entries(batchReadings)
        .filter(([deviceId, value]) => {
          // 检查设备权限
          if (!checkDevicePermission(deviceId)) {
            return false;
          }
          return value && parseFloat(value) > 0;
        })
        .map(([deviceId, reading]) => ({
          device_id: deviceId,
          reading_date: batchDate,
          current_reading: parseFloat(reading),
          meter_reader: userId || '未知用户',
        }));

      if (readings.length === 0) {
        setError('请输入有效的读数或您没有权限录入部分设备');
        setSubmitting(false);
        return;
      }

      await batchAddMeterReadings(readings);
      setSuccess(`成功保存 ${readings.length} 条抄表记录！`);
      setBatchReadings({});

      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || '保存失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  // 计算预估用电量
  const calculateEstimatedUsage = () => {
    if (!lastReading || !currentReading) return 0;
    const device = devices.find((d) => d.device_id === selectedDevice);
    const multiplier = device?.multiplier || 1;
    return (parseFloat(currentReading) - lastReading.current_reading) * multiplier;
  };

  // 处理扫码输入
  const handleScanInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // 检测是否为URL格式的二维码数据（如 https://xxx/#/scan/SB001）
    if (value.includes('/scan/')) {
      try {
        const match = value.match(/\/scan\/([^/?#]+)/);
        if (match && match[1]) {
          const deviceId = decodeURIComponent(match[1]);
          const matchedDevice = devices.find(d => d.device_id === deviceId);
          if (matchedDevice) {
            setScanDeviceId(matchedDevice.device_id);
            setScanDeviceName(matchedDevice.device_name);
            setScanDeviceMeter(matchedDevice.meter_number);
            setScanModalOpen(true);
            setSelectedDevice(matchedDevice.device_id);
            // 清空输入
            e.target.value = '';
            return;
          }
        }
      } catch (err) {
        console.error('解析二维码数据失败:', err);
      }
    }
    // 检测是否为JSON格式的二维码数据（兼容旧格式）
    if (value.startsWith('{"type":"meter"')) {
      try {
        const data = JSON.parse(value);
        if (data.type === 'meter' && data.deviceId) {
          setScanDeviceId(data.deviceId);
          setScanDeviceName(data.deviceName || '');
          setScanDeviceMeter(data.meterNumber || '');
          setScanModalOpen(true);
          setSelectedDevice(data.deviceId);
          // 清空输入
          e.target.value = '';
          return;
        }
      } catch (err) {
        console.error('解析二维码数据失败:', err);
      }
    }
    // 尝试直接匹配设备ID
    const matchedDevice = devices.find(d => d.device_id === value || d.device_name.includes(value));
    if (matchedDevice) {
      setScanDeviceId(matchedDevice.device_id);
      setScanDeviceName(matchedDevice.device_name);
      setScanDeviceMeter(matchedDevice.meter_number);
      setScanModalOpen(true);
      setSelectedDevice(matchedDevice.device_id);
      e.target.value = '';
    }
  };

  // 扫码录入提交
  const handleScanSubmit = async () => {
    if (!scanDeviceId || !currentReading) {
      setError('请输入电表读数');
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
        device_id: scanDeviceId,
        reading_date: readingDate,
        current_reading: parseFloat(currentReading),
        meter_reader: '抄表员',
        remarks: remarks || '扫码录入',
      });

      setSuccess('扫码录入成功！');
      setCurrentReading('');
      setRemarks('');
      setScanModalOpen(false);
      setScanDeviceId('');
      setScanDeviceName('');
      setScanDeviceMeter('');
      loadLastReading(scanDeviceId);

      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || '保存失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  // 关闭扫码弹窗并重置
  const closeScanModal = () => {
    setScanModalOpen(false);
    setScanDeviceId('');
    setScanDeviceName('');
    setScanDeviceMeter('');
    setCurrentReading('');
    setRemarks('');
    setError('');
  };

  // 如果没有任何数据录入权限
  if (!hasMeterEntryPermission && !hasProductionEntryPermission) {
    return (
      <div className="p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
          <AlertCircle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-yellow-800 mb-2">权限不足</h2>
          <p className="text-yellow-700">您的账号暂无数据录入权限，请联系管理员</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6">
      {/* 页面标题 */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          {hasProductionEntryPermission && !hasMeterEntryPermission ? '产量录入' : '数据录入'}
        </h1>
        <p className="text-gray-500 mt-1">
          {hasProductionEntryPermission && !hasMeterEntryPermission
            ? '录入每日入库产量'
            : '录入电表抄表数据'}
        </p>
      </div>

      {/* 模式切换 */}
      <div className="flex flex-wrap gap-2 mb-6 bg-white rounded-xl p-1 shadow-sm">
        {/* 抄表录入功能 - 仅 meter_reader, admin, auditor 可用 */}
        {hasMeterEntryPermission && (
          <>
            <button
              onClick={() => setMode('single')}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg transition ${
                mode === 'single' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Plus className="w-5 h-5" />
              <span className="font-medium">单条录入</span>
            </button>
            <button
              onClick={() => setMode('batch')}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg transition ${
                mode === 'batch' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Upload className="w-5 h-5" />
              <span className="font-medium">批量录入</span>
            </button>
            <button
              onClick={() => setScanModalOpen(true)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-green-600 text-white hover:bg-green-700 transition"
            >
              <ScanLine className="w-5 h-5" />
              <span className="font-medium">扫码录入</span>
            </button>
          </>
        )}
        {/* 产量录入功能 - 仅 production_entry, admin 可用 */}
        {hasProductionEntryPermission && (
          <button
            onClick={() => setMode('production')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg transition ${
              mode === 'production' ? 'bg-purple-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <Package className="w-5 h-5" />
            <span className="font-medium">产量录入</span>
          </button>
        )}
      </div>

      {/* 消息提示 */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl text-green-600 flex items-center gap-2">
          <Check className="w-5 h-5 flex-shrink-0" />
          {success}
        </div>
      )}

      {/* 单条录入表单 */}
      {mode === 'single' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 设备选择 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">选择设备</label>
              <div className="relative">
                <select
                  value={selectedDevice}
                  onChange={(e) => setSelectedDevice(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 appearance-none bg-white"
                >
                  {devices.map((device) => (
                    <option key={device.device_id} value={device.device_id}>
                      {getMeterDisplayName(device, allDevices)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* 抄表日期 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">抄表日期</label>
              <div className="relative">
                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="date"
                  value={readingDate}
                  onChange={(e) => setReadingDate(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* 上次读数 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">上次读数</label>
              <div className="px-4 py-3 bg-gray-50 rounded-xl text-gray-600">
                {lastReading ? lastReading.current_reading.toFixed(2) : '暂无记录'} kWh
              </div>
            </div>

            {/* 本次读数 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                本次读数 <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={currentReading}
                onChange={(e) => setCurrentReading(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                placeholder="请输入电表读数"
              />
            </div>

            {/* 备注 */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">备注</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                placeholder="可选：添加备注信息"
              />
            </div>
          </div>

          {/* 预估用电量 */}
          {currentReading && lastReading && (
            <div className="mt-6 p-4 bg-blue-50 rounded-xl">
              <div className="flex items-center justify-between">
                <span className="text-blue-700">预估用电量</span>
                <span className="text-2xl font-bold text-blue-800">
                  {calculateEstimatedUsage().toFixed(2)} kWh
                </span>
              </div>
            </div>
          )}

          {/* 提交按钮 */}
          <button
            onClick={handleSingleSubmit}
            disabled={submitting}
            className="w-full mt-6 py-4 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition disabled:opacity-50"
          >
            {submitting ? '保存中...' : '保存抄表记录'}
          </button>
        </div>
      )}

      {/* 批量录入表单 */}
      {mode === 'batch' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          {/* 日期选择 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">抄表日期</label>
            <div className="relative">
              <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="date"
                value={batchDate}
                onChange={(e) => setBatchDate(e.target.value)}
                className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* 设备列表 */}
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4 text-sm font-medium text-gray-600 border-b pb-2">
              <div>设备名称</div>
              <div>电表编号</div>
              <div>本次读数</div>
            </div>

            {devices.map((device) => (
              <div key={device.device_id} className="grid grid-cols-3 gap-4 items-center py-2 border-b border-gray-50">
                <div className="text-gray-800">
                  {getMeterDisplayName(device, allDevices)}
                </div>
                <div className="text-gray-500 text-sm">{device.device_id}</div>
                <input
                  type="number"
                  step="0.01"
                  value={batchReadings[device.device_id] || ''}
                  onChange={(e) =>
                    setBatchReadings((prev) => ({
                      ...prev,
                      [device.device_id]: e.target.value,
                    }))
                  }
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="输入读数"
                />
              </div>
            ))}
          </div>

          {/* 提交按钮 */}
          <button
            onClick={handleBatchSubmit}
            disabled={submitting}
            className="w-full mt-6 py-4 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition disabled:opacity-50"
          >
            {submitting ? '保存中...' : '批量保存'}
          </button>
        </div>
      )}

      {/* 产量录入表单 */}
      {mode === 'production' && (
        <div className="space-y-6">
          {/* 产量录入表单 */}
          <div className="bg-white rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-800 mb-4">录入每日入库产量</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">日期</label>
                <div className="relative">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    value={productionDate}
                    onChange={(e) => setProductionDate(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">入库数量 (台)</label>
                <input
                  type="number"
                  min="0"
                  value={productionQuantity}
                  onChange={(e) => setProductionQuantity(parseInt(e.target.value) || 0)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500"
                  placeholder="请输入入库数量"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">录入人</label>
                <input
                  type="text"
                  value={productionRecorder}
                  onChange={(e) => setProductionRecorder(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500"
                  placeholder="请输入录入人姓名"
                />
              </div>
            </div>
            <button
              onClick={handleProductionSubmit}
              disabled={submitting}
              className="w-full mt-6 py-4 bg-purple-600 text-white font-semibold rounded-xl hover:bg-purple-700 transition disabled:opacity-50"
            >
              {submitting ? '保存中...' : '保存产量记录'}
            </button>
          </div>

          {/* 当月产量历史 */}
          <div className="bg-white rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-800 mb-4">当月产量记录</h2>
            {productionHistory.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-100">
                      <th className="py-3 px-4 text-left text-sm font-medium text-gray-600">日期</th>
                      <th className="py-3 px-4 text-right text-sm font-medium text-gray-600">入库数量 (台)</th>
                      <th className="py-3 px-4 text-left text-sm font-medium text-gray-600">录入人</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productionHistory.map((record, index) => (
                      <tr key={index} className="border-b border-gray-50">
                        <td className="py-3 px-4 text-gray-800">{record.date}</td>
                        <td className="py-3 px-4 text-right font-semibold text-purple-600">{record.quantity}</td>
                        <td className="py-3 px-4 text-gray-500">{record.recorder || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-400">暂无产量记录</div>
            )}
            <div className="mt-4 p-4 bg-purple-50 rounded-xl">
              <div className="flex items-center justify-between">
                <span className="text-purple-700 font-medium">当月累计产量</span>
                <span className="text-2xl font-bold text-purple-800">
                  {productionHistory.reduce((sum, r) => sum + r.quantity, 0)} 台
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 提示信息 */}
      <div className="mt-6 p-4 bg-gray-50 rounded-xl">
        <h3 className="font-medium text-gray-700 mb-2">录入说明</h3>
        <ul className="text-sm text-gray-600 space-y-1">
          <li>• 单条录入：适合每日例行抄表</li>
          <li>• 批量录入：适合一次性录入多台设备数据</li>
          <li>• 扫码录入：扫描电表二维码快速录入（避免选错设备）</li>
          <li>• 本次读数必须大于或等于上次读数</li>
          <li>• 如需补录历史数据，请选择对应日期</li>
        </ul>
      </div>

      {/* 扫码录入弹窗 */}
      {scanModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                  <ScanLine className="w-5 h-5 text-green-600" />
                </div>
                <h3 className="text-lg font-bold text-gray-800">扫码录入</h3>
              </div>
              <button
                onClick={closeScanModal}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* 扫码输入框 */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                扫描或输入设备编号
              </label>
              <input
                type="text"
                onChange={handleScanInput}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 text-lg"
                placeholder="扫描二维码或输入设备编号..."
                autoFocus
              />
              <p className="text-xs text-gray-400 mt-2">
                支持扫码枪扫描电表二维码，或手动输入设备编号
              </p>
            </div>

            {/* 已选择的设备 */}
            {scanDeviceId && (
              <div className="bg-green-50 rounded-xl p-4 mb-6">
                <div className="flex items-center gap-3 mb-3">
                  <Check className="w-5 h-5 text-green-600" />
                  <span className="font-medium text-green-800">已识别设备</span>
                </div>
                <div className="text-gray-800 font-semibold">{scanDeviceName}</div>
                <div className="text-sm text-gray-500">{scanDeviceId} | {scanDeviceMeter}</div>

                {/* 上次读数 */}
                {lastReading && (
                  <div className="mt-3 pt-3 border-t border-green-200">
                    <div className="text-sm text-gray-600">
                      上次读数：<span className="font-semibold text-gray-800">{lastReading.current_reading.toFixed(2)} kWh</span>
                      <span className="mx-2">|</span>
                      日期：<span className="text-gray-800">{lastReading.reading_date}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 录入表单 */}
            <div className="space-y-4">
              {/* 抄表日期 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">抄表日期</label>
                <div className="relative">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    value={readingDate}
                    onChange={(e) => setReadingDate(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500"
                  />
                </div>
              </div>

              {/* 本次读数 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  本次读数 <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={currentReading}
                  onChange={(e) => setCurrentReading(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 text-lg text-center font-semibold"
                  placeholder="0.00"
                />
              </div>

              {/* 备注 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">备注</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500"
                  placeholder="可选：添加备注"
                />
              </div>

              {/* 预估用电量 */}
              {currentReading && lastReading && parseFloat(currentReading) >= 0 && (
                <div className="p-3 bg-blue-50 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-blue-700 text-sm">预估用电量</span>
                    <span className="text-xl font-bold text-blue-800">
                      {calculateEstimatedUsage().toFixed(2)} kWh
                    </span>
                  </div>
                </div>
              )}

              {/* 错误提示 */}
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                  {error}
                </div>
              )}

              {/* 提交按钮 */}
              <button
                onClick={handleScanSubmit}
                disabled={submitting || !scanDeviceId}
                className="w-full py-4 bg-green-600 text-white font-semibold rounded-xl hover:bg-green-700 transition disabled:opacity-50"
              >
                {submitting ? '保存中...' : '确认录入'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
