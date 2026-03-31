// 使用本地模拟数据的数据库操作（演示模式）
import { mockDB, initializeMockData, getUserProfile } from './mockData';
import { Device, MeterReading, UserProfile } from './supabase';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';

// 辅助函数：将计量表ID映射到主设备ID
function getMainDeviceId(deviceId: string, devices: Device[]): string {
  const device = devices.find(d => d.device_id === deviceId);
  if (device?.parent_device_id) {
    return device.parent_device_id;
  }
  return deviceId;
}

// 辅助函数：按主设备聚合用电量
function aggregateByMainDevice(
  readings: { device_id: string; daily_usage?: number }[],
  devices: Device[]
): Map<string, number> {
  const aggregated = new Map<string, number>();
  readings.forEach(r => {
    const mainDeviceId = getMainDeviceId(r.device_id, devices);
    const existing = aggregated.get(mainDeviceId) || 0;
    aggregated.set(mainDeviceId, existing + (r.daily_usage || 0));
  });
  return aggregated;
}

// 检查是否使用模拟模式（强制使用本地模式以提高速度和稳定性）
// 设置 VITE_USE_MOCK=true 可以强制使用本地模式
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true' ||
                  !import.meta.env.VITE_SUPABASE_URL ||
                  import.meta.env.VITE_SUPABASE_URL === 'https://xxxxx.supabase.co' ||
                  import.meta.env.VITE_SUPABASE_URL.includes('dwuxmdlmurahxhxmjqas');

// 初始化数据库
export async function initializeDatabase(): Promise<boolean> {
  if (USE_MOCK) {
    initializeMockData();
    return true;
  }
  // 真实 Supabase 逻辑在 database.ts
  return true;
}

// 获取设备列表
export async function getDevices(): Promise<Device[]> {
  if (USE_MOCK) {
    return mockDB.getDevices();
  }
  const { supabase } = await import('./supabase');
  const { data, error } = await supabase.from('devices').select('*').order('device_id');
  if (error) throw error;
  return data || [];
}

// 添加设备
export async function addDevice(device: Partial<Device>): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.addDevice(device);
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('devices').insert(device);
  if (error) throw error;
  return true;
}

// 更新设备
export async function updateDevice(deviceId: string, updates: Partial<Device>): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.updateDevice(deviceId, updates);
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('devices').update(updates).eq('device_id', deviceId);
  if (error) throw error;
  return true;
}

// 删除设备
export async function deleteDevice(deviceId: string): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.deleteDevice(deviceId);
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('devices').delete().eq('device_id', deviceId);
  if (error) throw error;
  return true;
}

// 获取抄表记录
export async function getMeterReadings(
  startDate?: string,
  endDate?: string,
  deviceId?: string
): Promise<MeterReading[]> {
  if (USE_MOCK) {
    return mockDB.getMeterReadings(startDate, endDate, deviceId);
  }
  const { supabase } = await import('./supabase');
  let query = supabase.from('meter_readings').select('*').order('reading_date', { ascending: false });
  if (startDate) query = query.gte('reading_date', startDate);
  if (endDate) query = query.lte('reading_date', endDate);
  if (deviceId) query = query.eq('device_id', deviceId);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// 获取设备最新读数
export async function getLatestReading(deviceId: string): Promise<MeterReading | null> {
  if (USE_MOCK) {
    return mockDB.getLatestReading(deviceId);
  }
  const { supabase } = await import('./supabase');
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
  if (USE_MOCK) {
    return mockDB.addMeterReading(reading);
  }
  const latestReading = await getLatestReading(reading.device_id!);
  const { supabase } = await import('./supabase');
  const { data: device } = await supabase.from('devices').select('multiplier').eq('device_id', reading.device_id).single();
  const multiplier = device?.multiplier || 1;
  const dailyUsage = latestReading
    ? (reading.current_reading! - latestReading.current_reading) * multiplier
    : 0;
  const { error } = await supabase.from('meter_readings').insert({ ...reading, daily_usage: dailyUsage });
  if (error) throw error;
  return true;
}

// 批量添加抄表记录
export async function batchAddMeterReadings(readings: Partial<MeterReading>[]): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.batchAddMeterReadings(readings);
  }
  const processedReadings = await Promise.all(readings.map(async (reading) => {
    const latestReading = await getLatestReading(reading.device_id!);
    const { supabase } = await import('./supabase');
    const { data: device } = await supabase.from('devices').select('multiplier').eq('device_id', reading.device_id).single();
    const multiplier = device?.multiplier || 1;
    const dailyUsage = latestReading && latestReading.reading_date < reading.reading_date
      ? (reading.current_reading! - latestReading.current_reading) * multiplier
      : 0;
    return { ...reading, daily_usage: dailyUsage };
  }));
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('meter_readings').insert(processedReadings);
  if (error) throw error;
  return true;
}

// 计算当月总用电量（按主设备聚合）
export async function getMonthlyUsage(): Promise<{ current: number; previous: number; changePercent: number }> {
  if (USE_MOCK) {
    return mockDB.getMonthlyUsage();
  }
  const today = new Date();
  const currentMonthStart = format(startOfMonth(today), 'yyyy-MM-dd');
  const currentMonthEnd = format(today, 'yyyy-MM-dd');
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonthStart = format(startOfMonth(prevMonthDate), 'yyyy-MM-dd');
  const prevMonthEnd = format(endOfMonth(prevMonthDate), 'yyyy-MM-dd');

  const { supabase } = await import('./supabase');
  const devices = await getDevices();

  const { data: currentData } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', currentMonthStart).lte('reading_date', currentMonthEnd);
  const { data: prevData } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', prevMonthStart).lte('reading_date', prevMonthEnd);

  // 按主设备聚合
  const currentAggregated = aggregateByMainDevice(currentData || [], devices);
  const prevAggregated = aggregateByMainDevice(prevData || [], devices);

  const currentUsage = Array.from(currentAggregated.values()).reduce((sum, v) => sum + v, 0);
  const prevUsage = Array.from(prevAggregated.values()).reduce((sum, v) => sum + v, 0);
  const changePercent = prevUsage > 0 ? ((currentUsage - prevUsage) / prevUsage) * 100 : 0;

  return { current: currentUsage, previous: prevUsage, changePercent };
}

// 获取每日用电量趋势（按主设备聚合）
export async function getDailyUsageTrend(startDate: string, endDate: string): Promise<{ date: string; usage: number }[]> {
  if (USE_MOCK) {
    return mockDB.getDailyUsageTrend(startDate, endDate);
  }
  const { supabase } = await import('./supabase');
  const devices = await getDevices();

  const { data: readings } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', startDate).lte('reading_date', endDate).order('reading_date');
  if (!readings) return [];

  // 按主设备聚合后，再按日期汇总
  const dailyMap = new Map<string, number>();
  readings.forEach(r => {
    const mainDeviceId = getMainDeviceId(r.device_id, devices);
    const existing = dailyMap.get(r.reading_date) || 0;
    dailyMap.set(r.reading_date, existing + (r.daily_usage || 0));
  });

  return Array.from(dailyMap.entries())
    .map(([date, usage]) => ({ date, usage: Math.round(usage * 100) / 100 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// 获取设备用电占比（按主设备聚合）
export async function getDeviceUsageRatio(startDate: string, endDate: string): Promise<{ deviceName: string; usage: number }[]> {
  if (USE_MOCK) {
    return mockDB.getDeviceUsageRatio(startDate, endDate);
  }
  const { supabase } = await import('./supabase');
  const devices = await getDevices();

  const { data: readings } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', startDate).lte('reading_date', endDate);
  if (!readings) return [];

  // 按主设备聚合用电量
  const deviceUsageMap = aggregateByMainDevice(readings, devices);

  // 转换为设备名
  const result: { deviceName: string; usage: number }[] = [];
  deviceUsageMap.forEach((usage, deviceId) => {
    const device = devices.find(d => d.device_id === deviceId);
    result.push({
      deviceName: device?.device_name || deviceId,
      usage: Math.round(usage * 100) / 100
    });
  });

  return result.sort((a, b) => b.usage - a.usage);
}

// 获取设备日用电量对比（按主设备聚合）
export async function getDeviceDailyComparison(startDate: string, endDate: string): Promise<{ deviceName: string; date: string; usage: number }[]> {
  if (USE_MOCK) {
    return mockDB.getDeviceDailyComparison(startDate, endDate);
  }
  const { supabase } = await import('./supabase');
  const devices = await getDevices();

  const { data: readings } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', startDate).lte('reading_date', endDate).order('reading_date');
  if (!readings) return [];

  // 按主设备和日期聚合
  const resultMap = new Map<string, number>();
  readings.forEach(r => {
    const mainDeviceId = getMainDeviceId(r.device_id, devices);
    const key = `${mainDeviceId}__${r.reading_date}`;
    const existing = resultMap.get(key) || 0;
    resultMap.set(key, existing + (r.daily_usage || 0));
  });

  // 转换为结果数组
  const result: { deviceName: string; date: string; usage: number }[] = [];
  resultMap.forEach((usage, key) => {
    const [deviceId, date] = key.split('__');
    const device = devices.find(d => d.device_id === deviceId);
    result.push({
      deviceName: device?.device_name || deviceId,
      date,
      usage: Math.round(usage * 100) / 100
    });
  });

  return result;
}

// 获取用电排行榜（按主设备聚合）
export async function getUsageRanking(startDate: string, endDate: string): Promise<any[]> {
  if (USE_MOCK) {
    return mockDB.getUsageRanking(startDate, endDate);
  }
  const { supabase } = await import('./supabase');
  const devices = await getDevices();

  const { data: readings } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', startDate).lte('reading_date', endDate);
  if (!readings) return [];

  // 按主设备聚合
  const deviceUsageMap = aggregateByMainDevice(readings, devices);

  const totalUsage = Array.from(deviceUsageMap.values()).reduce((sum, v) => sum + v, 0);

  const result: any[] = [];
  deviceUsageMap.forEach((usage, deviceId) => {
    const device = devices.find(d => d.device_id === deviceId);
    result.push({
      deviceId,
      deviceName: device?.device_name || deviceId,
      usage: Math.round(usage * 100) / 100,
      ratio: totalUsage > 0 ? Math.round((usage / totalUsage) * 10000) / 100 : 0
    });
  });

  return result.sort((a, b) => b.usage - a.usage);
}

// 获取产量数据
export async function getProductionData(startDate?: string, endDate?: string): Promise<{ date: string; quantity: number; recorder: string }[]> {
  if (USE_MOCK) {
    return mockDB.getProductionData(startDate, endDate);
  }
  const { supabase } = await import('./supabase');
  let query = supabase.from('production_records').select('*').order('date', { ascending: false });
  if (startDate) query = query.gte('date', startDate);
  if (endDate) query = query.lte('date', endDate);
  const { data, error } = await query;
  if (error) throw error;
  return data?.map(r => ({
    date: r.date,
    quantity: r.quantity,
    recorder: r.recorder || ''
  })) || [];
}

// 获取当月总产量
export async function getMonthlyProduction(): Promise<number> {
  if (USE_MOCK) {
    return mockDB.getMonthlyProduction();
  }
  const today = new Date();
  const monthStart = format(startOfMonth(today), 'yyyy-MM-dd');
  const monthEnd = format(today, 'yyyy-MM-dd');
  const { supabase } = await import('./supabase');
  const { data, error } = await supabase.from('production_records').select('quantity')
    .gte('date', monthStart).lte('date', monthEnd);
  if (error) throw error;
  return data?.reduce((sum, r) => sum + (r.quantity || 0), 0) || 0;
}

// 更新每日产量
export async function updateProduction(date: string, quantity: number, recorder: string): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.updateProduction(date, quantity, recorder);
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('production_records').upsert({
    date,
    quantity,
    recorder,
    updated_at: new Date().toISOString()
  }, { onConflict: 'date' });
  if (error) throw error;
  return true;
}

// 获取班组用电占比（按班组维度统计，考虑设备共用比例）
export async function getTeamUsageRatio(startDate: string, endDate: string): Promise<{ teamName: string; usage: number }[]> {
  if (USE_MOCK) {
    return mockDB.getTeamUsageRatio(startDate, endDate);
  }
  // 真实 Supabase 逻辑需要设备-班组关联表
  // 这里简化处理，按设备汇总后平均分配
  const { supabase } = await import('./supabase');
  const { data: readings } = await supabase.from('meter_readings').select('*, devices(device_name)')
    .gte('reading_date', startDate).lte('reading_date', endDate);
  if (!readings) return [];

  const teamMap = new Map<string, number>();
  readings.forEach(r => {
    // 简化：按设备名称关联班组（实际需要关联表）
    const teamName = r.device_id; // 需要根据设备-班组关联表转换
    const existing = teamMap.get(teamName) || 0;
    teamMap.set(teamName, existing + (r.daily_usage || 0));
  });

  return Array.from(teamMap.entries())
    .map(([teamName, usage]) => ({ teamName, usage: Math.round(usage * 100) / 100 }))
    .sort((a, b) => b.usage - a.usage);
}

// 获取班组日用电量对比
export async function getTeamDailyComparison(startDate: string, endDate: string): Promise<{ teamName: string; date: string; usage: number }[]> {
  if (USE_MOCK) {
    return mockDB.getTeamDailyComparison(startDate, endDate);
  }
  // 简化实现
  const { supabase } = await import('./supabase');
  const { data: readings } = await supabase.from('meter_readings').select('*')
    .gte('reading_date', startDate).lte('reading_date', endDate).order('reading_date');
  if (!readings) return [];

  const dateMap = new Map<string, Map<string, number>>();
  readings.forEach(r => {
    if (!dateMap.has(r.reading_date)) {
      dateMap.set(r.reading_date, new Map());
    }
    const teamMap = dateMap.get(r.reading_date)!;
    const teamName = r.device_id; // 需要根据设备-班组关联表转换
    const existing = teamMap.get(teamName) || 0;
    teamMap.set(teamName, existing + (r.daily_usage || 0));
  });

  const result: { teamName: string; date: string; usage: number }[] = [];
  dateMap.forEach((teamMap, date) => {
    teamMap.forEach((usage, teamName) => {
      result.push({ teamName, date, usage: Math.round(usage * 100) / 100 });
    });
  });

  return result.sort((a, b) => a.date.localeCompare(b.date));
}

// 获取班组用电排行榜
export async function getTeamUsageRanking(startDate: string, endDate: string): Promise<any[]> {
  if (USE_MOCK) {
    return mockDB.getTeamUsageRanking(startDate, endDate);
  }
  const teamData = await getTeamUsageRatio(startDate, endDate);
  const totalUsage = teamData.reduce((sum, t) => sum + t.usage, 0);

  return teamData.map(t => ({
    teamName: t.teamName,
    usage: t.usage,
    ratio: totalUsage > 0 ? Math.round((t.usage / totalUsage) * 10000) / 100 : 0,
  })).sort((a, b) => b.usage - a.usage);
}

// =============================================
// 用户认证与管理功能
// =============================================

// 简单的MD5加密函数（用于客户端密码验证）
async function md5Hash(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  // 简化：取前32字符作为"MD5"（实际应该用真正的MD5）
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 32);
}

// 登录验证
export async function login(userId: string, password: string): Promise<UserProfile | null> {
  if (USE_MOCK) {
    const profile = getUserProfile(userId);
    if (profile && profile.password === password) {
      return profile;
    }
    return null;
  }
  const { supabase } = await import('./supabase');
  const { data, error } = await supabase.from('user_profiles').select('*').eq('user_id', userId).single();
  if (error || !data) return null;
  // 密码比对（本地模式使用明文，云端使用MD5哈希）
  const hashedPassword = await md5Hash(password);
  if (data.password === hashedPassword || data.password === password) {
    const { password: _, ...userWithoutPassword } = data;
    return userWithoutPassword as UserProfile;
  }
  return null;
}

// 获取所有用户（管理员专用）
export async function getAllUsers(): Promise<UserProfile[]> {
  if (USE_MOCK) {
    return mockDB.getAllUsers ? mockDB.getAllUsers() : [];
  }
  const { supabase } = await import('./supabase');
  const { data, error } = await supabase.from('user_profiles').select('*').order('user_id');
  if (error) throw error;
  return (data || []).map(({ password: _, ...user }) => user as UserProfile);
}

// 创建新用户（管理员专用）
export async function createUser(user: { user_id: string; username: string; password: string; role: string }): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.createUser ? mockDB.createUser(user) : false;
  }
  const { supabase } = await import('./supabase');
  const hashedPassword = await md5Hash(user.password);
  const { error } = await supabase.from('user_profiles').insert({
    user_id: user.user_id,
    username: user.username,
    password: hashedPassword,
    role: user.role,
  });
  if (error) throw error;
  return true;
}

// 更新用户信息（管理员专用）
export async function updateUser(userId: string, updates: Partial<UserProfile>): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.updateUser ? mockDB.updateUser(userId, updates) : false;
  }
  const { supabase } = await import('./supabase');
  const updateData: any = { ...updates };
  if (updates.password) {
    updateData.password = await md5Hash(updates.password);
  }
  const { error } = await supabase.from('user_profiles').update(updateData).eq('user_id', userId);
  if (error) throw error;
  return true;
}

// 删除用户（管理员专用）
export async function deleteUser(userId: string): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.deleteUser ? mockDB.deleteUser(userId) : false;
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('user_profiles').delete().eq('user_id', userId);
  if (error) throw error;
  return true;
}

// 获取用户设备分配
export async function getUserDeviceAssignments(userId?: string): Promise<{ user_id: string; device_id: string }[]> {
  if (USE_MOCK) {
    return mockDB.getUserDeviceAssignments ? mockDB.getUserDeviceAssignments(userId) : [];
  }
  const { supabase } = await import('./supabase');
  let query = supabase.from('user_device_assignments').select('*');
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(d => ({ user_id: d.user_id, device_id: d.device_id }));
}

// 分配设备给用户
export async function assignDeviceToUser(userId: string, deviceId: string): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.assignDeviceToUser ? mockDB.assignDeviceToUser(userId, deviceId) : false;
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('user_device_assignments').insert({ user_id: userId, device_id: deviceId });
  if (error && error.code !== '23505') throw error; // 忽略唯一约束冲突
  return true;
}

// 取消用户设备分配
export async function unassignDeviceFromUser(userId: string, deviceId: string): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.unassignDeviceFromUser ? mockDB.unassignDeviceFromUser(userId, deviceId) : false;
  }
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('user_device_assignments').delete()
    .eq('user_id', userId).eq('device_id', deviceId);
  if (error) throw error;
  return true;
}

// 重置用户密码（管理员专用）
export async function resetUserPassword(userId: string, newPassword: string): Promise<boolean> {
  if (USE_MOCK) {
    return mockDB.resetUserPassword ? mockDB.resetUserPassword(userId, newPassword) : false;
  }
  const hashedPassword = await md5Hash(newPassword);
  const { supabase } = await import('./supabase');
  const { error } = await supabase.from('user_profiles').update({ password: hashedPassword }).eq('user_id', userId);
  if (error) throw error;
  return true;
}
