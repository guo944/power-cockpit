import { useState, useEffect } from 'react';
import { getDevices, getMeterReadings, getTeamUsageRatio } from '../lib/mockDatabase';
import { deviceTeamAssignments } from '../lib/mockData';
import { Device, MeterReading } from '../lib/supabase';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import * as QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import {
  Download,
  QrCode,
  Printer,
  Calendar,
  Users,
  X,
  Monitor,
  ChevronDown,
} from 'lucide-react';

interface DataExportProps {
  userRole: string;
}

// 获取当前部署的URL前缀
const getAppUrl = () => {
  return window.location.origin;
};

export default function DataExport({ userRole }: DataExportProps) {
  const [loading, setLoading] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [exportMode, setExportMode] = useState<'device' | 'team'>('device');
  const [dateRange, setDateRange] = useState<'thisMonth' | 'lastMonth' | 'custom'>('thisMonth');
  const [customStartDate, setCustomStartDate] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [customEndDate, setCustomEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [qrModalDevice, setQrModalDevice] = useState<Device | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');

  useEffect(() => {
    loadData();
  }, [dateRange, customStartDate, customEndDate]);

  const loadData = async () => {
    setLoading(true);
    try {
      const devicesData = await getDevices();
      setDevices(devicesData);

      // 计算日期范围
      let startDate: string;
      let endDate: string = format(new Date(), 'yyyy-MM-dd');

      switch (dateRange) {
        case 'thisMonth':
          startDate = format(startOfMonth(new Date()), 'yyyy-MM-dd');
          break;
        case 'lastMonth':
          const lastMonthDate = subMonths(new Date(), 1);
          startDate = format(startOfMonth(lastMonthDate), 'yyyy-MM-dd');
          endDate = format(endOfMonth(lastMonthDate), 'yyyy-MM-dd');
          break;
        case 'custom':
          startDate = customStartDate;
          endDate = customEndDate;
          break;
      }

      const readingsData = await getMeterReadings(startDate, endDate);
      setReadings(readingsData);
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      setLoading(false);
    }
  };

  // 获取当前日期范围
  const getCurrentDateRange = () => {
    let startDate: string;
    let endDate: string = format(new Date(), 'yyyy-MM-dd');

    switch (dateRange) {
      case 'thisMonth':
        startDate = format(startOfMonth(new Date()), 'yyyy-MM-dd');
        break;
      case 'lastMonth':
        const lastMonthDate = subMonths(new Date(), 1);
        startDate = format(startOfMonth(lastMonthDate), 'yyyy-MM-dd');
        endDate = format(endOfMonth(lastMonthDate), 'yyyy-MM-dd');
        break;
      case 'custom':
        startDate = customStartDate;
        endDate = customEndDate;
        break;
    }

    return { startDate, endDate };
  };

  // 生成设备维度数据（按天细化，包含日期、单日数据、合计数据）
  const getDeviceExportData = () => {
    const { startDate, endDate } = getCurrentDateRange();

    // 按设备分组，每天的用电量
    const deviceMap = new Map<string, {
      name: string;
      meter: string;
      daily: { [date: string]: number };
      total: number;
      readings: number;
    }>();

    devices.forEach(d => {
      deviceMap.set(d.device_id, {
        name: d.device_name,
        meter: d.meter_number,
        daily: {},
        total: 0,
        readings: 0,
      });
    });

    readings.forEach(r => {
      const device = deviceMap.get(r.device_id);
      if (device) {
        const usage = r.daily_usage || 0;
        device.daily[r.reading_date] = (device.daily[r.reading_date] || 0) + usage;
        device.total += usage;
        device.readings++;
      }
    });

    const totalUsage = Array.from(deviceMap.values()).reduce((sum, d) => sum + d.total, 0);
    const grandTotal = totalUsage;

    // 生成数据行：包含日期、单日数据、合计数据
    const rows: any[] = [];
    const dates = [...new Set(readings.map(r => r.reading_date))].sort();

    // 日期小计：每天所有设备的合计
    const dailyTotalMap: { [date: string]: number } = {};
    dates.forEach(date => {
      let dayTotal = 0;
      deviceMap.forEach(data => {
        dayTotal += data.daily[date] || 0;
      });
      dailyTotalMap[date] = dayTotal;
    });

    // 按日期分组输出
    dates.forEach(date => {
      // 先输出当天每个设备的明细
      let dayCumulative = 0;
      Array.from(deviceMap.entries()).forEach(([id, data], index) => {
        const usage = data.daily[date] || 0;
        dayCumulative += usage;
        rows.push({
          日期: date,
          设备编号: id,
          设备名称: data.name,
          电表编号: data.meter,
          当日用电量_kWh: Math.round(usage * 100) / 100,
          期间合计_kWh: Math.round(data.total * 100) / 100,
          占比_percent: totalUsage > 0 ? Math.round((data.total / totalUsage) * 10000) / 100 : 0,
        });
      });

      // 当天小计行
      rows.push({
        日期: date,
        设备编号: '---',
        设备名称: '【当日小计】',
        电表编号: '-',
        当日用电量_kWh: Math.round(dailyTotalMap[date] * 100) / 100,
        期间合计_kWh: '-',
        占比_percent: '-',
      });
    });

    // 最后添加总计行
    rows.push({
      日期: '合计',
      设备编号: '-',
      设备名称: '【总合计】',
      电表编号: '-',
      当日用电量_kWh: Math.round(grandTotal * 100) / 100,
      期间合计_kWh: Math.round(grandTotal * 100) / 100,
      占比_percent: '100.00',
    });

    return rows;
  };

  // 生成班组维度数据（按天细化，包含日期、单日数据、合计数据）
  const getTeamExportData = async () => {
    const { startDate, endDate } = getCurrentDateRange();
    const teamRatioData = await getTeamUsageRatio(startDate, endDate);
    const totalUsage = teamRatioData.reduce((sum, t) => sum + t.usage, 0);
    const grandTotal = totalUsage;

    // 按班组分组每天的用电量
    const teamDailyMap = new Map<string, { [date: string]: number }>();
    allTeams.forEach(team => {
      teamDailyMap.set(team, {});
    });

    readings.forEach(r => {
      const assignments = deviceTeamAssignments[r.device_id] || [];
      assignments.forEach(a => {
        if (a.teamName !== '/') {
          const daily = teamDailyMap.get(a.teamName) || {};
          daily[r.reading_date] = (daily[r.reading_date] || 0) + (r.daily_usage || 0) * a.ratio;
          teamDailyMap.set(a.teamName, daily);
        }
      });
    });

    // 生成数据行：包含日期、单日数据、合计数据
    const rows: any[] = [];
    const dates = [...new Set(readings.map(r => r.reading_date))].sort();

    // 日期小计：每天所有班组的合计
    const dailyTotalMap: { [date: string]: number } = {};
    dates.forEach(date => {
      let dayTotal = 0;
      teamDailyMap.forEach(daily => {
        dayTotal += daily[date] || 0;
      });
      dailyTotalMap[date] = dayTotal;
    });

    // 按日期分组输出
    dates.forEach(date => {
      // 先输出当天每个班组的明细
      teamRatioData.forEach(team => {
        const daily = teamDailyMap.get(team.teamName) || {};
        const usage = daily[date] || 0;
        rows.push({
          日期: date,
          班组名称: team.teamName,
          当日用电量_kWh: Math.round(usage * 100) / 100,
          期间合计_kWh: Math.round(team.usage * 100) / 100,
          占比_percent: totalUsage > 0 ? Math.round((team.usage / totalUsage) * 10000) / 100 : 0,
          负责设备: getTeamDevices(team.teamName),
        });
      });

      // 当天小计行
      rows.push({
        日期: date,
        班组名称: '---',
        当日用电量_kWh: Math.round(dailyTotalMap[date] * 100) / 100,
        期间合计_kWh: '-',
        占比_percent: '-',
        负责设备: '-',
      });
    });

    // 最后添加总计行
    rows.push({
      日期: '合计',
      班组名称: '【总合计】',
      当日用电量_kWh: Math.round(grandTotal * 100) / 100,
      期间合计_kWh: Math.round(grandTotal * 100) / 100,
      占比_percent: '100.00',
      负责设备: '-',
    });

    return rows;
  };

  // 获取班组负责的设备
  const getTeamDevices = (teamName: string) => {
    const teamDevices: string[] = [];
    Object.entries(deviceTeamAssignments).forEach(([deviceId, assignments]) => {
      const device = devices.find(d => d.device_id === deviceId);
      assignments.forEach(a => {
        if (a.teamName === teamName && a.ratio > 0) {
          teamDevices.push(`${device?.device_name || deviceId}(${Math.round(a.ratio * 100)}%)`);
        }
      });
    });
    return teamDevices.join(', ') || '-';
  };

  // 导出为Excel（单个表格，包含日期、单日数据、合计数据）
  const exportToExcel = async () => {
    let exportData: any[];
    let filename: string;

    if (exportMode === 'device') {
      exportData = getDeviceExportData();
      filename = '设备维度统计';
    } else {
      exportData = await getTeamExportData();
      filename = '班组维度统计';
    }

    if (exportData.length === 0) return;

    // 创建工作簿
    const wb = XLSX.utils.book_new();

    // 单个工作表：包含明细、每日小计和总合计
    const ws = XLSX.utils.json_to_sheet(exportData);

    // 设置列宽
    const colWidths = Object.keys(exportData[0]).map((key) => {
      // 日期列加宽
      if (key === '日期') return { wch: 12 };
      // 名称列加宽
      if (key.includes('名称')) return { wch: 20 };
      // 设备编号适中
      if (key.includes('编号')) return { wch: 15 };
      // 设备列最宽
      if (key.includes('设备')) return { wch: 35 };
      // 数字列紧凑
      return { wch: 15 };
    });
    ws['!cols'] = colWidths;

    // 添加工作表
    XLSX.utils.book_append_sheet(wb, ws, '用电统计');

    // 生成并下载文件
    XLSX.writeFile(wb, `${filename}_${format(new Date(), 'yyyyMMdd')}.xlsx`);
  };

  // 生成二维码
  const generateQRCode = async (device: Device) => {
    setQrModalDevice(device);
    try {
      const appUrl = getAppUrl();
      const scanUrl = `${appUrl}/#/scan/${encodeURIComponent(device.device_id)}`;

      const canvas = document.createElement('canvas');
      await QRCode.toCanvas(canvas, scanUrl, {
        width: 280,
        margin: 2,
        color: {
          dark: '#1e293b',
          light: '#ffffff',
        },
      });

      setQrCodeUrl(canvas.toDataURL('image/png'));
    } catch (err) {
      console.error('生成二维码失败:', err);
    }
  };

  // 生成批量打印二维码
  const generateBatchQRCodeUrl = async (device: Device): Promise<string> => {
    const appUrl = getAppUrl();
    const scanUrl = `${appUrl}/#/scan/${encodeURIComponent(device.device_id)}`;

    const canvas = document.createElement('canvas');
    await QRCode.toCanvas(canvas, scanUrl, {
      width: 120,
      margin: 1,
      color: {
        dark: '#1e293b',
        light: '#ffffff',
      },
    });

    return canvas.toDataURL('image/png');
  };

  // 打印二维码
  const printQRCode = () => {
    if (!qrCodeUrl) return;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>打印电表二维码 - ${qrModalDevice?.device_name}</title>
            <style>
              body { font-family: Arial, sans-serif; text-align: center; padding: 20px; }
              .qr-container { margin: 20px auto; }
              .device-info { margin-top: 15px; font-size: 14px; }
              .scan-hint { font-size: 12px; color: #666; margin-top: 10px; }
              @media print { body { margin: 0; } }
            </style>
          </head>
          <body>
            <div class="qr-container">
              <img src="${qrCodeUrl}" width="200" />
              <div class="device-info">
                <strong>${qrModalDevice?.device_name}</strong><br/>
                ${qrModalDevice?.device_id} | ${qrModalDevice?.meter_number}
              </div>
              <div class="scan-hint">扫码直接录入电表读数</div>
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 250);
    }
  };

  // 打印所有二维码
  const printAllQRCodes = async () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    let html = `
      <html>
        <head>
          <title>打印所有电表二维码</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            .qr-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; }
            .qr-item { border: 1px solid #ddd; padding: 10px; text-align: center; page-break-inside: avoid; }
            .qr-item img { width: 100px; height: 100px; }
            .qr-item .name { font-size: 12px; font-weight: bold; margin-top: 5px; }
            .qr-item .info { font-size: 10px; color: #666; }
            .qr-item .hint { font-size: 9px; color: #999; margin-top: 3px; }
            @media print {
              body { padding: 0; }
              .qr-item { border: 1px solid #000; }
            }
          </style>
        </head>
        <body>
          <h2 style="text-align:center;">电表二维码标签（扫码直接录入）</h2>
          <div class="qr-grid">
    `;

    for (const device of devices) {
      const qrDataUrl = await generateBatchQRCodeUrl(device);
      html += `
        <div class="qr-item">
          <img src="${qrDataUrl}" />
          <div class="name">${device.device_name}</div>
          <div class="info">${device.device_id}</div>
          <div class="hint">扫码录入</div>
        </div>
      `;
    }

    html += '</div></body></html>';
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 500);
  };

  const getDateRangeLabel = () => {
    switch (dateRange) {
      case 'thisMonth':
        return '本月';
      case 'lastMonth':
        return '上月';
      case 'custom':
        return `${customStartDate} 至 ${customEndDate}`;
    }
  };

  const getPreviewData = () => {
    if (exportMode === 'device') {
      return getDeviceExportData().slice(0, 25);
    }
    return [];
  };

  if (userRole !== 'admin' && userRole !== 'meter_reader') {
    return (
      <div className="p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
          <h2 className="text-xl font-bold text-yellow-800 mb-2">权限不足</h2>
          <p className="text-yellow-700">您的账号暂无数据导出权限，请联系管理员</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6">
      {/* 页面标题 */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">数据导出</h1>
        <p className="text-gray-500 mt-1">导出设备和班组维度统计数据（按日细化）</p>
      </div>

      {/* 导出模式切换 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <button
          onClick={() => setExportMode('device')}
          className={`p-6 rounded-xl border-2 transition ${
            exportMode === 'device'
              ? 'border-blue-500 bg-blue-50 text-blue-700'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
          }`}
        >
          <Monitor className="w-8 h-8 mx-auto mb-3" />
          <div className="font-semibold text-lg">设备维度</div>
          <div className="text-sm opacity-75 mt-1">按电表设备统计，包含每日明细和汇总</div>
        </button>

        <button
          onClick={() => setExportMode('team')}
          className={`p-6 rounded-xl border-2 transition ${
            exportMode === 'team'
              ? 'border-green-500 bg-green-50 text-green-700'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
          }`}
        >
          <Users className="w-8 h-8 mx-auto mb-3" />
          <div className="font-semibold text-lg">班组维度</div>
          <div className="text-sm opacity-75 mt-1">按班组分组统计，包含每日明细和汇总</div>
        </button>
      </div>

      {/* 日期范围选择 */}
      <div className="bg-white rounded-xl p-4 shadow-sm mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-gray-400" />
            <span className="font-medium text-gray-700">日期范围：</span>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setDateRange('thisMonth')}
              className={`px-4 py-2 rounded-lg transition ${
                dateRange === 'thisMonth'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              本月
            </button>
            <button
              onClick={() => setDateRange('lastMonth')}
              className={`px-4 py-2 rounded-lg transition ${
                dateRange === 'lastMonth'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              上月
            </button>
            <button
              onClick={() => setDateRange('custom')}
              className={`px-4 py-2 rounded-lg transition ${
                dateRange === 'custom'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              自定义
            </button>
          </div>

          {dateRange === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg"
              />
              <span className="text-gray-400">至</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
          )}
        </div>
      </div>

      {/* 导出按钮 */}
      <div className="bg-white rounded-xl p-6 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">
              {exportMode === 'device' ? '设备维度统计' : '班组维度统计'}
            </h2>
            <p className="text-sm text-gray-500">
              {getDateRangeLabel()} | Excel包含日期、单日数据、期间合计、小计与总合计
            </p>
          </div>
          <button
            onClick={exportToExcel}
            disabled={loading || readings.length === 0}
            className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition disabled:opacity-50 font-medium"
          >
            <Download className="w-5 h-5" />
            导出Excel
          </button>
        </div>

        {/* 数据预览 */}
        {loading ? (
          <div className="text-center py-8 text-gray-400">加载中...</div>
        ) : getPreviewData().length > 0 ? (
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50">
                <tr>
                  {exportMode === 'device' && (
                    <>
                      <th className="py-3 px-4 text-left font-medium text-gray-600">日期</th>
                      <th className="py-3 px-4 text-left font-medium text-gray-600">设备编号</th>
                      <th className="py-3 px-4 text-left font-medium text-gray-600">设备名称</th>
                      <th className="py-3 px-4 text-right font-medium text-gray-600">当日用电量(kWh)</th>
                      <th className="py-3 px-4 text-right font-medium text-gray-600">期间合计(kWh)</th>
                      <th className="py-3 px-4 text-right font-medium text-gray-600">占比(%)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {getPreviewData().map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-gray-50 hover:bg-gray-50 ${
                      row.设备名称?.includes('小计') || row.设备名称?.includes('总合计')
                        ? 'bg-blue-50 font-semibold'
                        : ''
                    }`}
                  >
                    {exportMode === 'device' && (
                      <>
                        <td className="py-3 px-4 text-gray-800">{row.日期}</td>
                        <td className="py-3 px-4 text-gray-500">{row.设备编号}</td>
                        <td className="py-3 px-4 text-gray-800">{row.设备名称}</td>
                        <td className="py-3 px-4 text-right font-semibold text-blue-600">
                          {row.当日用电量_kWh}
                        </td>
                        <td className="py-3 px-4 text-right text-gray-600">
                          {row.期间合计_kWh}
                        </td>
                        <td className="py-3 px-4 text-right text-gray-500">
                          {row.占比_percent}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {getPreviewData().length >= 25 && (
              <div className="text-center py-2 text-sm text-gray-400 bg-gray-50">
                ... 共 {getPreviewData().length}+ 条记录，导出Excel查看全部（含每日小计和总合计）
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8 text-gray-400">
            {readings.length === 0 ? '暂无数据' : '暂无预览数据'}
          </div>
        )}
      </div>

      {/* 电表二维码管理 */}
      <div className="bg-white rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">电表二维码</h2>
            <p className="text-sm text-gray-500">打印电表二维码贴纸，扫码快速录入</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={printAllQRCodes}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition"
            >
              <Printer className="w-4 h-4" />
              打印全部
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {devices.map((device) => (
            <button
              key={device.device_id}
              onClick={() => generateQRCode(device)}
              className="p-4 border border-gray-200 rounded-xl hover:border-blue-400 hover:bg-blue-50 transition text-center"
            >
              <QrCode className="w-8 h-8 mx-auto mb-2 text-blue-600" />
              <div className="font-medium text-gray-800 truncate">{device.device_name}</div>
              <div className="text-xs text-gray-500">{device.device_id}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 二维码弹窗 */}
      {qrModalDevice && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-800">电表二维码</h3>
              <button
                onClick={() => setQrModalDevice(null)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="text-center">
              {qrCodeUrl && (
                <img src={qrCodeUrl} alt="QR Code" className="mx-auto mb-4 rounded-xl" />
              )}
              <div className="font-bold text-gray-800">{qrModalDevice.device_name}</div>
              <div className="text-sm text-gray-500 mt-1">
                {qrModalDevice.device_id} | {qrModalDevice.meter_number}
              </div>
              <div className="text-xs text-green-600 mt-2 font-medium">
                扫码后直接打开录入界面
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={printQRCode}
                className="flex-1 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                打印
              </button>
              <button
                onClick={() => {
                  const link = document.createElement('a');
                  link.download = `${qrModalDevice.device_id}_${qrModalDevice.device_name}.png`;
                  link.href = qrCodeUrl;
                  link.click();
                }}
                className="flex-1 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                下载
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 需要引入 allTeams
const allTeams = [
  '试验班',
  '总成合箱班',
  '仓储物流班',
  '轴系部装班',
  '公辅设施',
  '运营保障班',
  '后组装班',
  '质检班',
];
