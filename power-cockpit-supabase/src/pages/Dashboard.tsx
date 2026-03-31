import { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Area,
  AreaChart,
} from 'recharts';
import {
  getMonthlyUsage,
  getDailyUsageTrend,
  getDeviceUsageRatio,
  getDeviceDailyComparison,
  getUsageRanking,
  getMonthlyProduction,
  getTeamUsageRatio,
  getTeamDailyComparison,
  getTeamUsageRanking,
} from '../lib/mockDatabase';
import { format, startOfMonth } from 'date-fns';
import {
  Zap,
  TrendingUp,
  TrendingDown,
  Calendar,
  Package,
  Users,
} from 'lucide-react';

type DateRange = 'month' | 'year' | 'custom';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
const TEAM_COLORS = ['#6366f1', '#ec4899', '#14b8a6', '#f97316', '#8b5cf6', '#06b6d4', '#84cc16', '#f43f5e'];

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>('month');
  const [customStart, setCustomStart] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [customEnd, setCustomEnd] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [monthlyUsage, setMonthlyUsage] = useState({ current: 0, previous: 0, changePercent: 0 });
  const [dailyTrendData, setDailyTrendData] = useState<{ date: string; usage: number }[]>([]);
  const [deviceRatioData, setDeviceRatioData] = useState<{ deviceName: string; usage: number }[]>([]);
  const [deviceComparisonData, setDeviceComparisonData] = useState<{ deviceName: string; date: string; usage: number }[]>([]);
  const [rankingData, setRankingData] = useState<any[]>([]);
  const [monthlyProduction, setMonthlyProduction] = useState(0);
  const [singleDeviceUsage, setSingleDeviceUsage] = useState(0);

  // 班组统计数据
  const [teamRatioData, setTeamRatioData] = useState<{ teamName: string; usage: number }[]>([]);
  const [teamComparisonData, setTeamComparisonData] = useState<{ teamName: string; date: string; usage: number }[]>([]);
  const [teamRankingData, setTeamRankingData] = useState<any[]>([]);

  // 检测是否为移动端
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    loadData();
  }, [dateRange, customStart, customEnd]);

  // 获取日期范围（滞后一天：截止到昨天）
  // 注意：由于用电量归属前一天，今天的数据要到明天才能完整显示
  const getDateRange = () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    switch (dateRange) {
      case 'month':
        return {
          start: format(startOfMonth(today), 'yyyy-MM-dd'),
          end: format(yesterday, 'yyyy-MM-dd'), // 截止到昨天
        };
      case 'year':
        return {
          start: format(new Date(today.getFullYear(), 0, 1), 'yyyy-MM-dd'),
          end: format(yesterday, 'yyyy-MM-dd'), // 截止到昨天
        };
      case 'custom':
        return { start: customStart, end: customEnd };
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();

      const [usage, trend, ratio, comparison, ranking, production, teamRatio, teamComparison, teamRanking] = await Promise.all([
        getMonthlyUsage(),
        getDailyUsageTrend(start, end),
        getDeviceUsageRatio(start, end),
        getDeviceDailyComparison(start, end),
        getUsageRanking(start, end),
        getMonthlyProduction(),
        getTeamUsageRatio(start, end),
        getTeamDailyComparison(start, end),
        getTeamUsageRanking(start, end),
      ]);

      setMonthlyUsage(usage);
      setDailyTrendData(trend);
      setDeviceRatioData(ratio);
      setDeviceComparisonData(comparison);
      setRankingData(ranking);
      setMonthlyProduction(production);
      setTeamRatioData(teamRatio);
      setTeamComparisonData(teamComparison);
      setTeamRankingData(teamRanking);
      // 计算单台耗电量 = 总用电量 / 产量
      const single = production > 0 ? usage.current / production : 0;
      setSingleDeviceUsage(single);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 获取用电量前5的设备名称
  const top5Devices = deviceRatioData.slice(0, 5).map((d) => d.deviceName);

  // 准备班组饼图数据
  const teamPieData = teamRatioData.map((d, i) => ({
    name: d.teamName,
    value: d.usage,
    fill: TEAM_COLORS[i % TEAM_COLORS.length],
  }));

  // 准备班组折线图数据
  const teamComparisonChartData = () => {
    const dates = [...new Set(teamComparisonData.map((d) => d.date))].sort();
    const teamNames = [...new Set(teamComparisonData.map((d) => d.teamName))];

    return dates.map((date) => {
      const item: Record<string, any> = { date: date.slice(5) };
      teamNames.forEach((team) => {
        const record = teamComparisonData.find(
          (d) => d.teamName === team && d.date === date
        );
        item[team] = record ? Math.round(record.usage * 100) / 100 : 0;
      });
      return item;
    });
  };

  // 准备饼图数据（只显示前5设备）
  const pieData = deviceRatioData.slice(0, 5).map((d, i) => ({
    name: d.deviceName,
    value: d.usage,
    fill: COLORS[i % COLORS.length],
  }));

  // 准备折线图数据（只显示前5设备）
  const comparisonChartData = () => {
    const dates = [...new Set(deviceComparisonData.map((d) => d.date))].sort();

    // 只保留前5设备的对比数据
    const filteredComparisonData = deviceComparisonData.filter((d) =>
      top5Devices.includes(d.deviceName)
    );

    return dates.map((date) => {
      const item: Record<string, any> = { date: date.slice(5) };
      top5Devices.forEach((device) => {
        const record = filteredComparisonData.find(
          (d) => d.deviceName === device && d.date === date
        );
        item[device] = record ? Math.round(record.usage * 100) / 100 : 0;
      });
      return item;
    });
  };

  // 移动端饼图配置
  const getPieRadius = () => {
    if (isMobile) {
      return { innerRadius: 40, outerRadius: 70 };
    }
    return { innerRadius: 60, outerRadius: 100 };
  };

  // 移动端图表高度
  const getChartHeight = (baseHeight: number) => {
    return isMobile ? baseHeight * 0.75 : baseHeight;
  };

  return (
    <div className="p-3 sm:p-4 lg:p-6">
      {/* 页面标题和筛选 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 sm:mb-6">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-800 truncate">
            {isMobile ? '能耗驾驶舱' : '包头中车戚墅堰所风电传动有限公司能耗驾驶舱'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5 sm:mt-1">实时监控工厂电力消耗</p>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 bg-white rounded-xl p-1 shadow-sm">
          <button
            onClick={() => setDateRange('month')}
            className={`px-2 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition ${
              dateRange === 'month' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            本月
          </button>
          <button
            onClick={() => setDateRange('year')}
            className={`px-2 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition ${
              dateRange === 'year' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            本年
          </button>
          <button
            onClick={() => setDateRange('custom')}
            className={`px-2 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition ${
              dateRange === 'custom' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            自定义
          </button>
        </div>
      </div>

      {/* 自定义日期选择 */}
      {dateRange === 'custom' && (
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-4 sm:mb-6 bg-white rounded-xl p-3 sm:p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-400 hidden sm:block" />
            <span className="text-xs sm:text-sm text-gray-600 whitespace-nowrap">开始:</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2 sm:px-3 py-1.5 sm:py-2 border border-gray-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 flex-1"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-gray-600 whitespace-nowrap">结束:</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2 sm:px-3 py-1.5 sm:py-2 border border-gray-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 flex-1"
            />
          </div>
        </div>
      )}

      {/* 加载状态 - 优化加载体验 */}
      {loading && (
        <div className="space-y-4">
          {/* 骨架屏 - 关键指标卡片 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 mb-4 sm:mb-6">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="bg-white rounded-xl p-3 sm:p-4 lg:p-6 shadow-sm animate-pulse">
                <div className="flex items-center justify-between mb-2 sm:mb-4">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-gray-200 rounded-lg sm:rounded-xl"></div>
                  <div className="w-12 h-4 bg-gray-200 rounded"></div>
                </div>
                <div className="w-24 h-8 bg-gray-200 rounded mb-2"></div>
                <div className="w-20 h-4 bg-gray-200 rounded"></div>
              </div>
            ))}
          </div>

          {/* 骨架屏 - 图表区域 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-4 sm:mb-6">
            <div className="bg-white rounded-xl p-3 sm:p-4 lg:p-6 shadow-sm animate-pulse">
              <div className="w-32 h-5 bg-gray-200 rounded mb-4"></div>
              <div className="w-full h-48 bg-gray-100 rounded"></div>
            </div>
            <div className="bg-white rounded-xl p-3 sm:p-4 lg:p-6 shadow-sm animate-pulse">
              <div className="w-32 h-5 bg-gray-200 rounded mb-4"></div>
              <div className="w-full h-48 bg-gray-100 rounded"></div>
            </div>
          </div>

          {/* 加载提示 */}
          <div className="flex items-center justify-center gap-2 text-gray-500 text-sm">
            <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            <span>正在计算用电数据...</span>
          </div>
        </div>
      )}

      {!loading && (
        <>
          {/* 关键指标卡片 - 移动端2列网格 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 mb-4 sm:mb-6">
            {/* 当月总用电量 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-2 sm:mb-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-blue-100 rounded-lg sm:rounded-xl flex items-center justify-center">
                  <Zap className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-blue-600" />
                </div>
                <span
                  className={`flex items-center text-xs sm:text-sm font-medium ${
                    monthlyUsage.changePercent >= 0 ? 'text-red-500' : 'text-green-500'
                  }`}
                >
                  {monthlyUsage.changePercent >= 0 ? (
                    <TrendingUp className="w-3 h-3 sm:w-4 sm:h-4 mr-0.5 sm:mr-1" />
                  ) : (
                    <TrendingDown className="w-3 h-3 sm:w-4 sm:h-4 mr-0.5 sm:mr-1" />
                  )}
                  {Math.abs(monthlyUsage.changePercent).toFixed(1)}%
                </span>
              </div>
              <h3 className="text-lg sm:text-2xl lg:text-3xl font-bold text-gray-800 mb-0.5 sm:mb-1">
                {monthlyUsage.current.toLocaleString()}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 hidden sm:block">当月总用电量 (kWh)</p>
              <p className="text-xs text-gray-500 sm:hidden">用电量 (kWh)</p>
            </div>

            {/* 日均用电量 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-2 sm:mb-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-green-100 rounded-lg sm:rounded-xl flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-green-600" />
                </div>
              </div>
              <h3 className="text-lg sm:text-2xl lg:text-3xl font-bold text-gray-800 mb-0.5 sm:mb-1">
                {dailyTrendData.length > 0
                  ? (monthlyUsage.current / dailyTrendData.length).toFixed(0)
                  : 0}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 hidden sm:block">日均用电量 (kWh)</p>
              <p className="text-xs text-gray-500 sm:hidden">日均 (kWh)</p>
            </div>

            {/* 单台耗电量 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-2 sm:mb-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-orange-100 rounded-lg sm:rounded-xl flex items-center justify-center">
                  <Package className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-orange-600" />
                </div>
              </div>
              <h3 className="text-lg sm:text-2xl lg:text-3xl font-bold text-gray-800 mb-0.5 sm:mb-1">
                {singleDeviceUsage > 0 ? singleDeviceUsage.toFixed(0) : '--'}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 hidden sm:block">单台耗电量 (kWh/台)</p>
              <p className="text-xs text-gray-500 sm:hidden">单台 (kWh)</p>
            </div>

            {/* 当月入库产量 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between mb-2 sm:mb-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-purple-100 rounded-lg sm:rounded-xl flex items-center justify-center">
                  <Package className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-purple-600" />
                </div>
              </div>
              <h3 className="text-lg sm:text-2xl lg:text-3xl font-bold text-gray-800 mb-0.5 sm:mb-1">
                {monthlyProduction}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 hidden sm:block">当月入库产量 (台)</p>
              <p className="text-xs text-gray-500 sm:hidden">产量 (台)</p>
            </div>
          </div>

          {/* 图表区域 - 移动端单列 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-4 sm:mb-6">
            {/* 日用电量趋势 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
              <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800 mb-2 sm:mb-4">日用电量趋势</h3>
              <div style={{ height: getChartHeight(200) }}>
                {dailyTrendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyTrendData}>
                      <defs>
                        <linearGradient id="colorUsage" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => v.slice(5)}
                        stroke="#666"
                        tick={{ fontSize: isMobile ? 10 : 12 }}
                        interval={isMobile ? Math.floor(dailyTrendData.length / 4) : 'auto'}
                      />
                      <YAxis stroke="#666" tick={{ fontSize: isMobile ? 10 : 12 }} />
                      <Tooltip
                        formatter={(value: number) => [`${value.toFixed(2)} kWh`, '用电量']}
                        labelFormatter={(label) => `日期: ${label}`}
                        contentStyle={{ fontSize: isMobile ? 12 : 14 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="usage"
                        stroke="#3b82f6"
                        strokeWidth={isMobile ? 2 : 3}
                        fill="url(#colorUsage)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                    暂无数据
                  </div>
                )}
              </div>
            </div>

            {/* 设备用电占比 - 移动端优化饼图 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-2 sm:mb-4">
                <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800">设备耗能占比</h3>
                {!isMobile && (
                  <span className="text-xs sm:text-sm text-blue-600 bg-blue-50 px-2 sm:px-3 py-0.5 sm:py-1 rounded-full">
                    Top 5 设备
                  </span>
                )}
              </div>
              <div style={{ height: getChartHeight(200) }}>
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx={isMobile ? "50%" : "40%"}
                        cy="50%"
                        innerRadius={getPieRadius().innerRadius}
                        outerRadius={getPieRadius().outerRadius}
                        paddingAngle={2}
                        dataKey="value"
                        label={isMobile ? undefined : ({ name, percent }) =>
                          `${name} ${(percent * 100).toFixed(1)}%`
                        }
                        labelLine={!isMobile}
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => [`${value.toFixed(2)} kWh`, '用电量']}
                        contentStyle={{ fontSize: isMobile ? 12 : 14 }}
                      />
                      {!isMobile && (
                        <Legend
                          layout="vertical"
                          align="right"
                          verticalAlign="middle"
                          wrapperStyle={{ fontSize: 12 }}
                        />
                      )}
                      {isMobile && (
                        <Legend
                          layout="horizontal"
                          align="center"
                          verticalAlign="bottom"
                          wrapperStyle={{ fontSize: 10 }}
                        />
                      )}
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                    暂无数据
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 设备能耗日对比 */}
          <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm mb-3 sm:mb-6">
            <div className="flex items-center justify-between mb-2 sm:mb-4">
              <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800">设备能耗日对比</h3>
              {!isMobile && (
                <span className="text-xs sm:text-sm text-blue-600 bg-blue-50 px-2 sm:px-3 py-0.5 sm:py-1 rounded-full">
                  Top 5 设备
                </span>
              )}
            </div>
            <div style={{ height: getChartHeight(220) }}>
              {top5Devices.length > 0 && comparisonChartData().length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={comparisonChartData()}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v) => v.slice(5)}
                      stroke="#666"
                      tick={{ fontSize: isMobile ? 10 : 12 }}
                      interval={isMobile ? Math.floor(comparisonChartData().length / 4) : 'auto'}
                    />
                    <YAxis stroke="#666" tick={{ fontSize: isMobile ? 10 : 12 }} />
                    <Tooltip
                      formatter={(value: number, name: string) => [
                        `${value.toFixed(2)} kWh`,
                        name,
                      ]}
                      contentStyle={{ fontSize: isMobile ? 12 : 14 }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: isMobile ? 10 : 12 }}
                    />
                    {top5Devices.map(
                      (device, i) => (
                        <Line
                          key={device}
                          type="monotone"
                          dataKey={device}
                          stroke={COLORS[i % COLORS.length]}
                          strokeWidth={isMobile ? 1.5 : 2}
                          dot={{ r: isMobile ? 2 : 4 }}
                        />
                      )
                    )}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                  暂无数据
                </div>
              )}
            </div>
          </div>

          {/* 用电排行榜 - 移动端优化 */}
          <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm mb-3 sm:mb-6">
            <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800 mb-3 sm:mb-4">用电排行榜</h3>
            <div className="overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0">
              <table className="w-full min-w-[400px] sm:min-w-0">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600">
                      排名
                    </th>
                    <th className="text-left py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600">
                      设备名称
                    </th>
                    <th className="text-right py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600">
                      用电量
                    </th>
                    <th className="text-right py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600 hidden sm:table-cell">
                      占比
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rankingData.slice(0, 8).map((item, index) => (
                    <tr
                      key={item.deviceId}
                      className="border-b border-gray-50 hover:bg-gray-50"
                    >
                      <td className="py-2 px-2 sm:py-3 sm:px-4">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full text-xs sm:text-sm font-bold ${
                            index === 0
                              ? 'bg-yellow-100 text-yellow-700'
                              : index === 1
                              ? 'bg-gray-100 text-gray-700'
                              : index === 2
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-gray-50 text-gray-500'
                          }`}
                        >
                          {index + 1}
                        </span>
                      </td>
                      <td className="py-2 px-2 sm:py-3 sm:px-4 font-medium text-gray-800 text-xs sm:text-sm">
                        {item.deviceName}
                      </td>
                      <td className="py-2 px-2 sm:py-3 sm:px-4 text-right font-semibold text-gray-800 text-xs sm:text-sm">
                        {item.usage.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 sm:py-3 sm:px-4 text-right hidden sm:table-cell">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 sm:w-20 h-1.5 sm:h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded-full"
                              style={{ width: `${item.ratio}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-600">{item.ratio}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rankingData.length === 0 && (
                <div className="text-center py-6 sm:py-8 text-gray-400 text-sm">暂无数据</div>
              )}
            </div>
          </div>

          {/* 班组统计区域 */}
          <div className="mt-4 sm:mt-6">
            <div className="flex items-center gap-2 mb-3 sm:mb-4">
              <Users className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-indigo-600" />
              <h2 className="text-sm sm:text-base lg:text-xl font-bold text-gray-800">班组用电统计</h2>
            </div>

            {/* 班组图表区域 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-3 sm:mb-6">
              {/* 班组用电占比 */}
              <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
                <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800 mb-2 sm:mb-4">班组用电量占比</h3>
                <div style={{ height: getChartHeight(200) }}>
                  {teamPieData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={teamPieData}
                          cx={isMobile ? "50%" : "40%"}
                          cy="50%"
                          innerRadius={getPieRadius().innerRadius}
                          outerRadius={getPieRadius().outerRadius}
                          paddingAngle={2}
                          dataKey="value"
                          label={isMobile ? undefined : ({ name, percent }) =>
                            `${name} ${(percent * 100).toFixed(1)}%`
                          }
                          labelLine={!isMobile}
                        >
                          {teamPieData.map((entry, index) => (
                            <Cell key={`team-cell-${index}`} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: number) => [`${value.toFixed(2)} kWh`, '用电量']}
                          contentStyle={{ fontSize: isMobile ? 12 : 14 }}
                        />
                        {!isMobile && (
                          <Legend
                            layout="vertical"
                            align="right"
                            verticalAlign="middle"
                            wrapperStyle={{ fontSize: 12 }}
                          />
                        )}
                        {isMobile && (
                          <Legend
                            layout="horizontal"
                            align="center"
                            verticalAlign="bottom"
                            wrapperStyle={{ fontSize: 10 }}
                          />
                        )}
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                      暂无数据
                    </div>
                  )}
                </div>
              </div>

              {/* 班组用电排行榜 */}
              <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
                <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800 mb-3 sm:mb-4">班组用电排行榜</h3>
                <div className="overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0">
                  <table className="w-full min-w-[350px] sm:min-w-0">
                    <thead>
                      <tr className="border-b border-gray-100">
                        <th className="text-left py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600">
                          排名
                        </th>
                        <th className="text-left py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600">
                          班组名称
                        </th>
                        <th className="text-right py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600">
                          用电量
                        </th>
                        <th className="text-right py-2 px-2 sm:py-3 sm:px-4 text-xs sm:text-sm font-semibold text-gray-600 hidden sm:table-cell">
                          占比
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {teamRankingData.slice(0, 6).map((item, index) => (
                        <tr
                          key={item.teamName}
                          className="border-b border-gray-50 hover:bg-gray-50"
                        >
                          <td className="py-2 px-2 sm:py-3 sm:px-4">
                            <span
                              className={`inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full text-xs sm:text-sm font-bold ${
                                index === 0
                                  ? 'bg-indigo-100 text-indigo-700'
                                  : index === 1
                                  ? 'bg-purple-100 text-purple-700'
                                  : index === 2
                                  ? 'bg-pink-100 text-pink-700'
                                  : 'bg-gray-50 text-gray-500'
                              }`}
                            >
                              {index + 1}
                            </span>
                          </td>
                          <td className="py-2 px-2 sm:py-3 sm:px-4 font-medium text-gray-800 text-xs sm:text-sm">
                            {item.teamName}
                          </td>
                          <td className="py-2 px-2 sm:py-3 sm:px-4 text-right font-semibold text-gray-800 text-xs sm:text-sm">
                            {item.usage.toLocaleString()}
                          </td>
                          <td className="py-2 px-2 sm:py-3 sm:px-4 text-right hidden sm:table-cell">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-12 sm:w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${item.ratio}%`,
                                    backgroundColor: TEAM_COLORS[index % TEAM_COLORS.length]
                                  }}
                                />
                              </div>
                              <span className="text-xs text-gray-600">{item.ratio}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {teamRankingData.length === 0 && (
                    <div className="text-center py-6 sm:py-8 text-gray-400 text-sm">暂无数据</div>
                  )}
                </div>
              </div>
            </div>

            {/* 班组能耗日对比 */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 shadow-sm">
              <h3 className="text-sm sm:text-base lg:text-lg font-bold text-gray-800 mb-2 sm:mb-4">班组能耗日对比</h3>
              <div style={{ height: getChartHeight(220) }}>
                {teamComparisonData.length > 0 && teamComparisonChartData().length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={teamComparisonChartData()}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => v.slice(5)}
                        stroke="#666"
                        tick={{ fontSize: isMobile ? 10 : 12 }}
                        interval={isMobile ? Math.floor(teamComparisonChartData().length / 4) : 'auto'}
                      />
                      <YAxis stroke="#666" tick={{ fontSize: isMobile ? 10 : 12 }} />
                      <Tooltip
                        formatter={(value: number, name: string) => [
                          `${value.toFixed(2)} kWh`,
                          name,
                        ]}
                        contentStyle={{ fontSize: isMobile ? 12 : 14 }}
                      />
                      <Legend wrapperStyle={{ fontSize: isMobile ? 10 : 12 }} />
                      {[...new Set(teamComparisonData.map((d) => d.teamName))].map(
                        (team, i) => (
                          <Line
                            key={team}
                            type="monotone"
                            dataKey={team}
                            stroke={TEAM_COLORS[i % TEAM_COLORS.length]}
                            strokeWidth={isMobile ? 1.5 : 2}
                            dot={{ r: isMobile ? 2 : 3 }}
                          />
                        )
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                    暂无数据
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
