import { supabase, Device, MeterReading } from './supabase';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { realDevices, historicalData2026, realUserProfiles } from './mockData';

// 初始化数据库表结构
export async function initializeDatabase(): Promise<boolean> {
  try {
    // 检查设备表是否存在数据
    const { data: deviceData } = await supabase.from('devices').select('*');

    if (!deviceData || deviceData.length === 0) {
      // 插入真实设备数据
      await insertRealDevices();
      // 插入真实抄表记录
      await insertRealReadings();
      // 插入用户数据
      await insertUserProfiles();
    }

    return true;
  } catch (error) {
    console.error('初始化数据库失败:', error);
    // 即使出错也继续，因为表可能已存在
    return true;
  }
}

// 插入真实设备数据（来自 Excel）
async function insertRealDevices(): Promise<void> {
  console.log('正在插入真实设备数据...');

  for (const device of realDevices) {
    const { error } = await supabase.from('devices').upsert(device, { onConflict: 'device_id' });
    if (error) {
      console.error(`插入设备 ${device.device_id} 失败:`, error);
    }
  }

  console.log('设备数据插入完成');
}

// 插入用户数据
async function insertUserProfiles(): Promise<void> {
  console.log('正在插入用户数据...');

  for (const user of realUserProfiles) {
    // 创建 Supabase Auth 用户
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: `${user.user_id}@powercockpit.local`,
      password: user.password || '123456',
      email_confirm: true
    });

    if (authError) {
      console.warn(`创建用户 ${user.user_id} Auth 账号失败（可能已存在）:`, authError.message);
    }

    // 插入用户资料
    const { error: profileError } = await supabase.from('profiles').upsert({
      user_id: authUser?.user?.id || user.user_id,
      username: user.username,
      role: user.role
    }, { onConflict: 'user_id' });

    if (profileError) {
      console.warn(`插入用户 ${user.user_id} 资料失败:`, profileError.message);
    }
  }

  console.log('用户数据插入完成');
}

// 插入真实抄表记录（来自 Excel 累积读数）
async function insertRealReadings(): Promise<void> {
  console.log('正在插入真实抄表记录...');

  const readers = ['张子龙', '颉力伟', '刘胜宇', '额尔敦朝鲁'];

  // 获取所有日期并排序
  const allDates = new Set<string>();
  Object.values(historicalData2026).forEach(deviceData => {
    Object.keys(deviceData).forEach(date => allDates.add(date));
  });
  const historicalDates = Array.from(allDates).sort();
  const startDate = historicalDates[0]; // "2026-03-09"

  // 为每个设备计算每日用电量
  const dailyUsageData: { [deviceId: string]: { [date: string]: number } } = {};

  for (const deviceId of Object.keys(historicalData2026)) {
    const deviceData = historicalData2026[deviceId];
    const sortedDates = Object.keys(deviceData).sort();
    dailyUsageData[deviceId] = {};

    for (let i = 0; i < sortedDates.length; i++) {
      const date = sortedDates[i];
      const cumulative = deviceData[date];

      if (date === startDate) {
        // 起始日期（3月9日）：用电量设为0
        dailyUsageData[deviceId][date] = 0;
      } else {
        // 后续日期：计算与上一天的差值
        const prevDate = sortedDates[i - 1];
        const prevCumulative = deviceData[prevDate];
        dailyUsageData[deviceId][date] = cumulative - prevCumulative;
      }
    }
  }

  // 生成抄表记录
  for (const device of realDevices) {
    const deviceHistory = historicalData2026[device.device_id];
    const deviceDailyUsage = dailyUsageData[device.device_id];

    if (!deviceHistory) continue;

    for (const date of historicalDates) {
      if (deviceHistory[date] === undefined) continue;

      const dailyUsage = deviceDailyUsage?.[date] || 0;
      const reading: Partial<MeterReading> = {
        device_id: device.device_id,
        reading_date: date,
        current_reading: deviceHistory[date],
        meter_reader: readers[Math.floor(Math.random() * readers.length)],
        remarks: date === startDate ? '起始读数' : '历史数据导入',
        daily_usage: Math.round(dailyUsage * 100) / 100,
      };

      const { error } = await supabase.from('meter_readings').insert(reading);
      if (error) {
        console.error(`插入记录 ${device.device_id}-${date} 失败:`, error);
      }
    }
  }

  console.log('抄表记录插入完成');
}

// 获取设备列表
export async function getDevices(): Promise<Device[]> {
  const { data, error } = await supabase
    .from('devices')
    .select('*')
    .order('device_id');

  if (error) throw error;
  return data || [];
}

// 添加设备
export async function addDevice(device: Partial<Device>): Promise<boolean> {
  const { error } = await supabase.from('devices').insert(device);
  if (error) throw error;
  return true;
}

// 更新设备
export async function updateDevice(deviceId: string, updates: Partial<Device>): Promise<boolean> {
  const { error } = await supabase
    .from('devices')
    .update(updates)
    .eq('device_id', deviceId);
  if (error) throw error;
  return true;
}

// 删除设备
export async function deleteDevice(deviceId: string): Promise<boolean> {
  const { error } = await supabase.from('devices').delete().eq('device_id', deviceId);
  if (error) throw error;
  return true;
}

// 获取抄表记录（支持日期范围筛选）
export async function getMeterReadings(
  startDate?: string,
  endDate?: string,
  deviceId?: string
): Promise<MeterReading[]> {
  let query = supabase
    .from('meter_readings')
    .select('*')
    .order('reading_date', { ascending: false });

  if (startDate) {
    query = query.gte('reading_date', startDate);
  }
  if (endDate) {
    query = query.lte('reading_date', endDate);
  }
  if (deviceId) {
    query = query.eq('device_id', deviceId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// 获取设备最新读数
export async function getLatestReading(deviceId: string): Promise<MeterReading | null> {
  const { data, error } = await supabase
    .from('meter_readings')
    .select('*')
    .eq('device_id', deviceId)
    .order('reading_date', { ascending: false })
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') throw error;
  return data;
}

// 添加抄表记录
export async function addMeterReading(reading: Partial<MeterReading>): Promise<boolean> {
  // 计算日用电量
  const latestReading = await getLatestReading(reading.device_id!);
  let dailyUsage = 0;

  if (latestReading) {
    const { data: device } = await supabase
      .from('devices')
      .select('multiplier')
      .eq('device_id', reading.device_id)
      .single();

    const multiplier = device?.multiplier || 1;
    dailyUsage = (reading.current_reading! - latestReading.current_reading) * multiplier;
  }

  const { error } = await supabase.from('meter_readings').insert({
    ...reading,
    daily_usage: dailyUsage
  });

  if (error) throw error;
  return true;
}

// 批量添加抄表记录
export async function batchAddMeterReadings(readings: Partial<MeterReading>[]): Promise<boolean> {
  const processedReadings = await Promise.all(
    readings.map(async (reading) => {
      const latestReading = await getLatestReading(reading.device_id!);
      let dailyUsage = 0;

      if (latestReading && latestReading.reading_date < reading.reading_date) {
        const { data: device } = await supabase
          .from('devices')
          .select('multiplier')
          .eq('device_id', reading.device_id)
          .single();

        const multiplier = device?.multiplier || 1;
        dailyUsage = (reading.current_reading! - latestReading.current_reading) * multiplier;
      }

      return { ...reading, daily_usage: dailyUsage };
    })
  );

  const { error } = await supabase.from('meter_readings').insert(processedReadings);
  if (error) throw error;
  return true;
}

// 计算当月总用电量
export async function getMonthlyUsage(): Promise<{ current: number; previous: number; changePercent: number }> {
  const today = new Date();
  const currentMonthStart = format(startOfMonth(today), 'yyyy-MM-dd');
  const currentMonthEnd = format(today, 'yyyy-MM-dd');

  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonthStart = format(startOfMonth(prevMonthDate), 'yyyy-MM-dd');
  const prevMonthEnd = format(endOfMonth(prevMonthDate), 'yyyy-MM-dd');

  // 获取当月数据
  const { data: currentData } = await supabase
    .from('meter_readings')
    .select('*')
    .gte('reading_date', currentMonthStart)
    .lte('reading_date', currentMonthEnd);

  // 获取上月数据
  const { data: prevData } = await supabase
    .from('meter_readings')
    .select('*')
    .gte('reading_date', prevMonthStart)
    .lte('reading_date', prevMonthEnd);

  const currentUsage = currentData?.reduce((sum, r) => sum + (r.daily_usage || 0), 0) || 0;
  const prevUsage = prevData?.reduce((sum, r) => sum + (r.daily_usage || 0), 0) || 0;

  const changePercent = prevUsage > 0 ? ((currentUsage - prevUsage) / prevUsage) * 100 : 0;

  return { current: currentUsage, previous: prevUsage, changePercent };
}

// 获取每日用电量趋势
export async function getDailyUsageTrend(startDate: string, endDate: string): Promise<{ date: string; usage: number }[]> {
  const { data: readings } = await supabase
    .from('meter_readings')
    .select('*')
    .gte('reading_date', startDate)
    .lte('reading_date', endDate)
    .order('reading_date');

  if (!readings) return [];

  // 按日期分组汇总
  const dailyMap = new Map<string, number>();
  readings.forEach(r => {
    const existing = dailyMap.get(r.reading_date) || 0;
    dailyMap.set(r.reading_date, existing + (r.daily_usage || 0));
  });

  return Array.from(dailyMap.entries())
    .map(([date, usage]) => ({ date, usage: Math.round(usage * 100) / 100 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// 获取设备用电占比
export async function getDeviceUsageRatio(startDate: string, endDate: string): Promise<{ deviceName: string; usage: number }[]> {
  const { data: readings } = await supabase
    .from('meter_readings')
    .select('*, devices(device_name)')
    .gte('reading_date', startDate)
    .lte('reading_date', endDate);

  if (!readings) return [];

  // 按设备分组汇总
  const deviceMap = new Map<string, number>();
  readings.forEach(r => {
    const name = r.devices?.device_name || r.device_id;
    const existing = deviceMap.get(name) || 0;
    deviceMap.set(name, existing + (r.daily_usage || 0));
  });

  return Array.from(deviceMap.entries())
    .map(([deviceName, usage]) => ({ deviceName, usage: Math.round(usage * 100) / 100 }))
    .sort((a, b) => b.usage - a.usage);
}

// 获取设备日用电量对比
export async function getDeviceDailyComparison(startDate: string, endDate: string): Promise<{ deviceName: string; date: string; usage: number }[]> {
  const { data: readings } = await supabase
    .from('meter_readings')
    .select('*, devices(device_name)')
    .gte('reading_date', startDate)
    .lte('reading_date', endDate)
    .order('reading_date');

  if (!readings) return [];

  return readings.map(r => ({
    deviceName: r.devices?.device_name || r.device_id,
    date: r.reading_date,
    usage: r.daily_usage || 0
  }));
}

// 获取用电排行榜
export async function getUsageRanking(startDate: string, endDate: string): Promise<any[]> {
  const { data: readings } = await supabase
    .from('meter_readings')
    .select('*, devices(device_name)')
    .gte('reading_date', startDate)
    .lte('reading_date', endDate);

  if (!readings) return [];

  // 按设备分组汇总
  const deviceMap = new Map<string, { usage: number; name: string }>();
  readings.forEach(r => {
    const id = r.device_id;
    const existing = deviceMap.get(id) || { usage: 0, name: r.devices?.device_name || id };
    deviceMap.set(id, {
      ...existing,
      usage: existing.usage + (r.daily_usage || 0)
    });
  });

  const totalUsage = Array.from(deviceMap.values()).reduce((sum, d) => sum + d.usage, 0);

  return Array.from(deviceMap.entries())
    .map(([deviceId, data]) => ({
      deviceId,
      deviceName: data.name,
      usage: Math.round(data.usage * 100) / 100,
      ratio: totalUsage > 0 ? Math.round((data.usage / totalUsage) * 10000) / 100 : 0
    }))
    .sort((a, b) => b.usage - a.usage);
}
