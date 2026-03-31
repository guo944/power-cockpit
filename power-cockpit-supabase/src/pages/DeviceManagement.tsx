import { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { getDevices, addDevice, updateDevice, deleteDevice } from '../lib/mockDatabase';
import { Device } from '../lib/supabase';
import {
  Settings,
  Plus,
  Edit2,
  Trash2,
  Upload,
  X,
  Check,
  AlertCircle,
  Download,
  Search,
  QrCode,
} from 'lucide-react';

// 获取当前域名
const BASE_URL = window.location.origin;

// 合并后的设备类型（将子计量表合并到主设备）
interface MergedDevice {
  device_id: string;
  device_name: string;
  meter_numbers: string[]; // 多个电表编号
  multiplier: number;
  rated_power: number;
  area?: string;
  sub_devices: Device[]; // 子设备列表
  original_device: Device;
}

// 辅助函数：将多个子计量表设备合并为单个设备
function mergeSubDevices(devices: Device[]): MergedDevice[] {
  const result: MergedDevice[] = [];
  const subDevicesMap = new Map<string, Device[]>();

  // 将子设备按父设备ID分组
  devices.forEach(device => {
    if (device.parent_device_id) {
      const existing = subDevicesMap.get(device.parent_device_id) || [];
      existing.push(device);
      subDevicesMap.set(device.parent_device_id, existing);
    }
  });

  // 遍历所有设备
  devices.forEach(device => {
    if (!device.parent_device_id) {
      // 主设备
      const subDevices = subDevicesMap.get(device.device_id) || [];
      const meterNumbers = [device.meter_number, ...subDevices.map(d => d.meter_number)];

      result.push({
        device_id: device.device_id,
        device_name: device.device_name,
        meter_numbers: meterNumbers,
        multiplier: device.multiplier,
        rated_power: device.rated_power,
        area: device.area,
        sub_devices: subDevices,
        original_device: device,
      });
    }
  });

  return result;
}

export default function DeviceManagement() {
  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<Device[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 合并后的设备列表
  const mergedDevices = useMemo(() => mergeSubDevices(devices), [devices]);

  // 过滤后的合并设备列表
  const filteredMergedDevices = useMemo(() => {
    if (!searchQuery.trim()) return mergedDevices;
    const query = searchQuery.toLowerCase();
    return mergedDevices.filter(d =>
      d.device_name.toLowerCase().includes(query) ||
      d.device_id.toLowerCase().includes(query) ||
      d.meter_numbers.some(m => m.toLowerCase().includes(query))
    );
  }, [mergedDevices, searchQuery]);

  // 二维码相关状态
  const [showQRModal, setShowQRModal] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState('');

  // 表单状态
  const [formData, setFormData] = useState({
    device_id: '',
    device_name: '',
    meter_number: '',
    multiplier: '1',
    rated_power: '0',
    area: '',
  });

  useEffect(() => {
    loadDevices();
  }, []);

  const loadDevices = async () => {
    setLoading(true);
    try {
      const data = await getDevices();
      setDevices(data);
    } catch (err) {
      console.error('加载设备失败:', err);
      setError('加载设备列表失败');
    } finally {
      setLoading(false);
    }
  };

  // 导出Excel时使用原始设备列表
  const handleExportExcel = () => {
    const exportData = devices.map((d) => ({
      设备编号: d.device_id,
      设备名称: d.device_name,
      电表编号: d.meter_number,
      倍率: d.multiplier,
      额定功率: d.rated_power,
      所属区域: d.area || '',
      父设备: d.parent_device_id || '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '设备清单');
    XLSX.writeFile(workbook, '设备清单.xlsx');
  };

  const resetForm = () => {
    setFormData({
      device_id: '',
      device_name: '',
      meter_number: '',
      multiplier: '1',
      rated_power: '0',
      area: '',
    });
    setEditingDevice(null);
    setError('');
  };

  const openAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (device: Device) => {
    setEditingDevice(device);
    setFormData({
      device_id: device.device_id,
      device_name: device.device_name,
      meter_number: device.meter_number,
      multiplier: String(device.multiplier),
      rated_power: String(device.rated_power),
      area: device.area || '',
    });
    setShowModal(true);
  };

  // 打开设备二维码弹窗
  const openQRModal = async (device: Device) => {
    setSelectedDevice(device);
    setShowQRModal(true);

    // 生成二维码 - 使用 hash 路由格式，支持微信扫码
    const scanUrl = `${BASE_URL}/#/scan/${encodeURIComponent(device.device_id)}`;
    try {
      const url = await QRCode.toDataURL(scanUrl, {
        width: 256,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      });
      setQrCodeUrl(url);
    } catch (err) {
      console.error('生成二维码失败:', err);
      setQrCodeUrl('');
    }
  };

  const validateForm = () => {
    if (!formData.device_id.trim()) {
      setError('请输入设备编号');
      return false;
    }
    if (!formData.device_name.trim()) {
      setError('请输入设备名称');
      return false;
    }
    if (!formData.meter_number.trim()) {
      setError('请输入电表编号');
      return false;
    }
    if (parseFloat(formData.multiplier) <= 0) {
      setError('倍率必须大于0');
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    try {
      const deviceData = {
        device_id: formData.device_id.trim(),
        device_name: formData.device_name.trim(),
        meter_number: formData.meter_number.trim(),
        multiplier: parseFloat(formData.multiplier),
        rated_power: parseFloat(formData.rated_power) || 0,
        area: formData.area.trim() || undefined,
      };

      if (editingDevice) {
        await updateDevice(editingDevice.device_id, deviceData);
        setSuccess('设备更新成功');
      } else {
        await addDevice(deviceData);
        setSuccess('设备添加成功');
      }

      setShowModal(false);
      resetForm();
      loadDevices();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || '操作失败，请重试');
    }
  };

  const handleImportExcel = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);

        let importedCount = 0;
        for (const row of jsonData) {
          const rowData = row as any;
          if (rowData.device_id && rowData.device_name && rowData.meter_number) {
            try {
              await addDevice({
                device_id: String(rowData.device_id),
                device_name: String(rowData.device_name),
                meter_number: String(rowData.meter_number),
                multiplier: parseFloat(rowData.multiplier) || 1,
                rated_power: parseFloat(rowData.rated_power) || 0,
                area: rowData.area ? String(rowData.area) : undefined,
              });
              importedCount++;
            } catch (err) {
              // 忽略重复插入错误
            }
          }
        }

        setSuccess(`成功导入 ${importedCount} 台设备`);
        loadDevices();
        setTimeout(() => setSuccess(''), 3000);
      } catch (err) {
        setError('导入失败，请检查文件格式');
      }
    };
    reader.readAsBinaryString(file);
    event.target.value = '';
  };

  return (
    <div className="p-4 lg:p-6">
      {/* 页面标题 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">设备管理</h1>
          <p className="text-gray-500 mt-1">管理工厂设备清单</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition"
          >
            <Download className="w-4 h-4" />
            <span>导出</span>
          </button>
          <label className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>导入</span>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={handleImportExcel}
              className="hidden"
            />
          </label>
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            <Plus className="w-4 h-4" />
            <span>添加设备</span>
          </button>
        </div>
      </div>

      {/* 消息提示 */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
          <button onClick={() => setError('')} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl text-green-600 flex items-center gap-2">
          <Check className="w-5 h-5 flex-shrink-0" />
          {success}
        </div>
      )}

      {/* 搜索框 */}
      <div className="mb-6 bg-white rounded-xl p-4 shadow-sm">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
            placeholder="搜索设备名称、编号或电表编号..."
          />
        </div>
      </div>

      {/* 设备列表 */}
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">设备编号</th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">设备名称</th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">电表编号</th>
                <th className="text-right py-4 px-6 text-sm font-semibold text-gray-600">倍率</th>
                <th className="text-right py-4 px-6 text-sm font-semibold text-gray-600">额定功率(kW)</th>
                <th className="text-left py-4 px-6 text-sm font-semibold text-gray-600">区域</th>
                <th className="text-center py-4 px-6 text-sm font-semibold text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-gray-500">
                    加载中...
                  </td>
                </tr>
              ) : filteredMergedDevices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-gray-500">
                    暂无设备
                  </td>
                </tr>
              ) : (
                filteredMergedDevices.map((device) => (
                  <tr key={device.device_id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="py-4 px-6">
                      <span className="font-mono text-sm bg-gray-100 px-2 py-1 rounded">
                        {device.device_id}
                      </span>
                    </td>
                    <td className="py-4 px-6 font-medium text-gray-800">
                      {device.device_name}
                      {device.sub_devices.length > 0 && (
                        <span className="ml-2 text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                          含{device.sub_devices.length}个电表
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex flex-wrap gap-1">
                        {device.sub_devices.length > 0 ? (
                          // 多计量表设备：为每个子设备显示可点击的二维码按钮
                          device.sub_devices.map((subDev, idx) => (
                            <button
                              key={idx}
                              onClick={() => openQRModal(subDev)}
                              className="inline-flex items-center gap-1 bg-gray-50 text-gray-600 px-2 py-1 rounded text-xs font-mono hover:bg-green-50 hover:text-green-600 transition"
                              title={`${subDev.device_name} - ${subDev.meter_number}`}
                            >
                              <QrCode className="w-3 h-3" />
                              {subDev.meter_number}
                            </button>
                          ))
                        ) : (
                          // 单设备：显示电表编号和二维码按钮
                          <>
                            <span className="inline-block bg-gray-50 text-gray-600 px-2 py-1 rounded text-xs font-mono">
                              {device.meter_numbers[0]}
                            </span>
                            <button
                              onClick={() => openQRModal(device.original_device)}
                              className="p-1 text-green-600 hover:bg-green-50 rounded transition"
                              title="查看二维码"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-6 text-right text-gray-600">{device.multiplier}</td>
                    <td className="py-4 px-6 text-right text-gray-600">{device.rated_power}</td>
                    <td className="py-4 px-6 text-gray-600">{device.area || '-'}</td>
                    <td className="py-4 px-6">
                      <div className="flex items-center justify-center gap-2">
                        {/* 多计量表设备的二维码已在电表编号列显示，此处不再重复显示 */}
                        {device.sub_devices.length === 0 && (
                          <button
                            onClick={() => openQRModal(device.original_device)}
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition"
                            title="查看二维码"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => openEditModal(device.original_device)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                          title="编辑"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setShowDeleteConfirm(device.device_id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="删除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 添加/编辑设备弹窗 */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-xl font-bold text-gray-800">
                {editingDevice ? '编辑设备' : '添加设备'}
              </h2>
              <button
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  设备编号 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.device_id}
                  onChange={(e) => setFormData({ ...formData, device_id: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  placeholder="例如：DEV001"
                  disabled={!!editingDevice}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  设备名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.device_name}
                  onChange={(e) => setFormData({ ...formData, device_name: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  placeholder="例如：冲压机A线"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  电表编号 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.meter_number}
                  onChange={(e) => setFormData({ ...formData, meter_number: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  placeholder="例如：MTR-001"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">倍率</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.multiplier}
                    onChange={(e) => setFormData({ ...formData, multiplier: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">额定功率(kW)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.rated_power}
                    onChange={(e) => setFormData({ ...formData, rated_power: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">所属区域</label>
                <input
                  type="text"
                  value={formData.area}
                  onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  placeholder="例如：一车间"
                />
              </div>
            </div>

            <div className="flex gap-3 p-6 border-t">
              <button
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
                className="flex-1 py-3 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50 transition"
              >
                取消
              </button>
              <button
                onClick={handleSubmit}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition"
              >
                {editingDevice ? '保存修改' : '添加设备'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 二维码弹窗 */}
      {showQRModal && selectedDevice && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
            {/* 顶部标题栏 */}
            <div className="bg-green-500 text-white px-4 py-4">
              <div className="flex items-center justify-between">
                <div className="w-10"></div>
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5" />
                  <span className="font-bold">设备二维码</span>
                </div>
                <button
                  onClick={() => setShowQRModal(false)}
                  className="p-1 hover:bg-green-600 rounded"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* 二维码内容 */}
            <div className="p-6 text-center">
              {/* 设备信息 */}
              <div className="mb-4">
                <h3 className="text-xl font-bold text-gray-800">{selectedDevice.device_name}</h3>
                <p className="text-gray-500 mt-1">{selectedDevice.device_id}</p>
              </div>

              {/* 二维码图片 */}
              <div className="bg-white p-4 rounded-2xl border-2 border-gray-100 inline-block mb-4">
                {qrCodeUrl ? (
                  <img src={qrCodeUrl} alt="设备二维码" className="w-48 h-48" />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-gray-400">
                    生成中...
                  </div>
                )}
              </div>

              {/* 说明 */}
              <div className="text-sm text-gray-500 space-y-1">
                <p>手机微信扫码可直接录入数据</p>
                <p>扫码后需登录对应账号</p>
              </div>

              {/* 扫码地址 */}
              <div className="mt-4 p-3 bg-gray-50 rounded-xl">
                <p className="text-xs text-gray-400 mb-1">扫码链接</p>
                <p className="text-sm text-gray-600 font-mono break-all">
                  {BASE_URL}/scan/{selectedDevice.device_id}
                </p>
              </div>
            </div>

            {/* 底部关闭按钮 */}
            <div className="p-4 border-t">
              <button
                onClick={() => setShowQRModal(false)}
                className="w-full py-3 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除确认弹窗 */}
      {showDeleteConfirm && (() => {
        const deviceToDelete = mergedDevices.find(d => d.device_id === showDeleteConfirm);
        return (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6">
              <div className="text-center mb-4">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <AlertCircle className="w-6 h-6 text-red-600" />
                </div>
                <h3 className="text-lg font-bold text-gray-800 mb-2">确认删除</h3>
                <p className="text-gray-600 mb-2">确定要删除设备「{deviceToDelete?.device_name}」吗？</p>
                {deviceToDelete?.sub_devices && deviceToDelete.sub_devices.length > 0 && (
                  <p className="text-sm text-red-500">注意：此设备包含 {deviceToDelete.sub_devices.length} 个电表，也将被删除</p>
                )}
                <p className="text-sm text-gray-500 mt-2">此操作不可撤销。</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(null)}
                  className="flex-1 py-3 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50 transition"
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    // 删除主设备及其所有子设备
                    if (deviceToDelete) {
                      // 先删除所有子设备
                      for (const subDev of deviceToDelete.sub_devices) {
                        try {
                          await deleteDevice(subDev.device_id);
                        } catch (e) {}
                      }
                      // 再删除主设备
                      try {
                        await deleteDevice(deviceToDelete.device_id);
                      } catch (e) {}
                    }
                    setShowDeleteConfirm(null);
                    setSuccess('设备删除成功');
                    loadDevices();
                    setTimeout(() => setSuccess(''), 3000);
                  }}
                  className="flex-1 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 transition"
                >
                  删除
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 导入说明 */}
      <div className="mt-6 p-4 bg-gray-50 rounded-xl">
        <h3 className="font-medium text-gray-700 mb-2">导入说明</h3>
        <p className="text-sm text-gray-600">
          Excel 文件需包含以下列：device_id（设备编号）、device_name（设备名称）、meter_number（电表编号）、
          multiplier（倍率）、rated_power（额定功率）、area（所属区域）
        </p>
      </div>
    </div>
  );
}
