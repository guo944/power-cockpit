import { createClient } from '@supabase/supabase-js';

// Supabase 配置 - 使用环境变量
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// 创建 Supabase 客户端
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// 检查是否使用 Supabase 模式
export const USE_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

console.log('Supabase 模式:', USE_SUPABASE ? '已启用（云端数据库）' : '未启用（使用本地演示模式）');

// 设备表类型 - 支持多计量表设备
export interface Device {
  device_id: string;
  device_name: string;
  meter_number: string;
  multiplier: number;
  rated_power: number;
  area?: string;
  parent_device_id?: string; // 父设备ID（用于多计量表设备，如涂装线的6个电表）
  created_at?: string;
  updated_at?: string;
}

// 判断是否为多计量表设备的主设备
export function isParentDevice(device: Device): boolean {
  return !device.parent_device_id;
}

// 判断是否为多计量表设备的子计量表
export function isSubMeter(device: Device): boolean {
  return !!device.parent_device_id;
}

// 获取设备的所有计量表（包括自身和子计量表）
export function getAllMetersForDevice(devices: Device[], parentId: string): Device[] {
  return devices.filter(d => d.device_id === parentId || d.parent_device_id === parentId);
}

// 获取设备显示名称（用于UI显示）
export function getDeviceDisplayName(device: Device, devices: Device[]): string {
  if (device.parent_device_id) {
    // 是子计量表，显示 "设备名 - 电表编号"
    const parent = devices.find(d => d.device_id === device.parent_device_id);
    return parent ? `${parent.device_name} - ${device.meter_number}` : device.device_name;
  }
  const subMeters = devices.filter(d => d.parent_device_id === device.device_id);
  if (subMeters.length > 0) {
    return `${device.device_name} (含${subMeters.length}个计量表)`;
  }
  return device.device_name;
}

// 抄表记录表类型
export interface MeterReading {
  id: string;
  device_id: string;
  reading_date: string;
  current_reading: number;
  meter_reader: string;
  remarks?: string;
  daily_usage?: number;
  created_at?: string;
}

// 用户信息表类型
export interface UserProfile {
  id: string;
  user_id: string;
  username: string;
  password?: string; // 本地演示用密码
  role: 'admin' | 'auditor' | 'meter_reader' | 'production_entry' | 'user';
  created_at?: string;
}

// 用户设备关联类型
export interface UserDeviceAssignment {
  id?: number;
  user_id: string;
  device_id: string;
  created_at?: string;
}

// 产量记录表类型
export interface ProductionRecord {
  id: string;
  date: string;
  quantity: number;
  recorder?: string;
  created_at?: string;
  updated_at?: string;
}

// 电价配置类型
export interface PriceConfig {
  id: string;
  peak_price: number;
  valley_price: number;
  flat_price: number;
  avg_price: number;
}

// 电价时段配置（示例）
export const DEFAULT_PRICE_CONFIG: PriceConfig = {
  id: 'default',
  peak_price: 1.0,
  valley_price: 0.3,
  flat_price: 0.6,
  avg_price: 0.7
};
