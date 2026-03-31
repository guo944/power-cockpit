// 模拟数据存储（用于演示模式）- 包含 Excel 中的真实数据
import { Device, MeterReading, UserProfile } from './supabase';
import { format, subDays } from 'date-fns';

// 所有设备ID列表（用于避免循环引用）- 主设备
export const ALL_DEVICE_IDS = [
  'SB001', 'SB002', 'SB003', 'SB004', 'SB005', 'SB006', 'SB007', 'SB008',
  'SB009', 'SB010', 'SB011', 'SB012', 'SB013', 'SB014', 'SB015', 'SB016',
  'SB017', 'SB018', 'SB019', 'SB020', 'SB021', 'SB022', 'SB023', 'SB024',
  'SB025', 'SB026', 'SB027',
];

// 所有计量表ID列表（34个计量表）
// 注意：不包含 SB003、SB013 和 SB022，因为它们是有子计量表的主设备
export const ALL_METER_IDS = [
  // 24个独立设备（不含SB003、SB013、SB022）
  'SB001', 'SB002', 'SB004', 'SB005', 'SB006', 'SB007', 'SB008',
  'SB009', 'SB010', 'SB011', 'SB012', 'SB014', 'SB015', 'SB016', 'SB017',
  'SB018', 'SB019', 'SB020', 'SB021', 'SB023', 'SB024', 'SB025', 'SB026', 'SB027',
  // SB003 叉车充电桩的2个计量表
  'SB003_2CEAP1', 'SB003_2CSAP3',
  // SB013 涂装线的6个计量表
  'SB013_DK1', 'SB013_DK2', 'SB013_DK3', 'SB013_DK4', 'SB013_DK5', 'SB013_2ANNP1',
  // SB022 车间照明等的2个计量表
  'SB022_EAST', 'SB022_WEST',
];

// 用户-设备分配接口
export interface UserDeviceAssignment {
  userId: string;
  deviceIds: string[];
}

// 人员-设备分配数据（来自 Excel Sheet 4 抄表人员信息表）
// 每个人仅可录入其负责的设备数据
export const userDeviceAssignments: UserDeviceAssignment[] = [
  {
    userId: 'CB001',
    deviceIds: ['SB001', 'SB009', 'SB010', 'SB011', 'SB012', 'SB013', 'SB014', 'SB015', 'SB016', 'SB020', 'SB021', 'SB022', 'SB004'],
  },
  {
    userId: 'CB002',
    deviceIds: ['SB017', 'SB019', 'SB023', 'SB005', 'SB024', 'SB002'],
  },
  {
    userId: 'CB003',
    deviceIds: ['SB025', 'SB027', 'SB007'],
  },
  {
    userId: 'CB004',
    deviceIds: ['SB003', 'SB006', 'SB008', 'SB018', 'SB026'],
  },
  {
    userId: 'SH001', // 审核员 - 负责所有设备
    deviceIds: ALL_DEVICE_IDS,
  },
];

// 获取用户可操作的设备列表（返回所有计量表ID）
export function getUserDevices(userId: string, role: string): string[] {
  // 审核员和管理员可以操作所有计量表
  if (role === 'admin' || role === 'auditor') {
    return ALL_METER_IDS;
  }

  // 抄表员只能操作分配的设备（包括子计量表）
  const assignment = userDeviceAssignments.find(a => a.userId === userId);
  const deviceIds = assignment?.deviceIds || [];

  // 将主设备ID扩展为包含所有子计量表（不包含主设备本身）
  const allMeters: string[] = [];
  deviceIds.forEach(deviceId => {
    // 如果是SB003、SB013或SB022，只添加子计量表（不添加主设备）
    if (deviceId === 'SB003') {
      allMeters.push('SB003_2CEAP1', 'SB003_2CSAP3');
    } else if (deviceId === 'SB013') {
      allMeters.push('SB013_DK1', 'SB013_DK2', 'SB013_DK3', 'SB013_DK4', 'SB013_DK5', 'SB013_2ANNP1');
    } else if (deviceId === 'SB022') {
      allMeters.push('SB022_EAST', 'SB022_WEST');
    } else {
      allMeters.push(deviceId);
    }
  });

  return [...new Set(allMeters)]; // 去重
}

// 检查用户是否有权限操作指定设备
export function canUserOperateDevice(userId: string, role: string, deviceId: string): boolean {
  // 审核员和管理员可以操作所有设备
  if (role === 'admin' || role === 'auditor') {
    return true;
  }

  // 抄表员只能操作分配的设备
  const userDevices = getUserDevices(userId, role);
  return userDevices.includes(deviceId);
}

// 班组类型定义
export interface TeamAssignment {
  teamName: string;
  ratio: number; // 分配比例 (0-1)
}

// 设备-班组关联数据（来自 Excel）
// 部分设备由多个班组共用，按比例分配用电量
export const deviceTeamAssignments: { [deviceId: string]: TeamAssignment[] } = {
  'SB001': [{ teamName: '试验班', ratio: 1.0 }],
  'SB002': [{ teamName: '总成合箱班', ratio: 1.0 }],
  // SB003 叉车充电桩的子设备
  'SB003_2CEAP1': [{ teamName: '仓储物流班', ratio: 1.0 }],
  'SB003_2CSAP3': [{ teamName: '仓储物流班', ratio: 1.0 }],
  'SB004': [{ teamName: '公辅设施', ratio: 1.0 }],
  'SB005': [{ teamName: '轴系部装班', ratio: 1.0 }],
  'SB006': [{ teamName: '仓储物流班', ratio: 1.0 }],
  'SB007': [{ teamName: '试验班', ratio: 1.0 }],
  'SB008': [{ teamName: '仓储物流班', ratio: 1.0 }],
  'SB009': [{ teamName: '轴系部装班', ratio: 1.0 }],
  // SB010 BC跨行车：总成合箱班25%、试验班25%、后组装班50%
  'SB010': [
    { teamName: '总成合箱班', ratio: 0.25 },
    { teamName: '试验班', ratio: 0.25 },
    { teamName: '后组装班', ratio: 0.50 },
  ],
  'SB011': [{ teamName: '轴系部装班', ratio: 1.0 }],
  'SB012': [{ teamName: '仓储物流班', ratio: 1.0 }],
  'SB013': [{ teamName: '运营保障班', ratio: 1.0 }],
  'SB014': [{ teamName: '运营保障班', ratio: 1.0 }],
  'SB015': [{ teamName: '轴系部装班', ratio: 1.0 }],
  'SB016': [{ teamName: '轴系部装班', ratio: 1.0 }],
  'SB017': [{ teamName: '轴系部装班', ratio: 1.0 }],
  'SB018': [{ teamName: '仓储物流班', ratio: 1.0 }],
  'SB019': [{ teamName: '轴系部装班', ratio: 1.0 }],
  'SB020': [{ teamName: '公辅设施', ratio: 1.0 }],
  'SB021': [{ teamName: '公辅设施', ratio: 1.0 }],
  'SB022': [{ teamName: '公辅设施', ratio: 1.0 }],
  // SB023 插座箱1：仓储物流班33%、总成合箱班33%、质检班34%
  'SB023': [
    { teamName: '仓储物流班', ratio: 0.33 },
    { teamName: '总成合箱班', ratio: 0.33 },
    { teamName: '质检班', ratio: 0.34 },
  ],
  // SB024 插座箱2：总成合箱班60%、试验班40%
  'SB024': [
    { teamName: '总成合箱班', ratio: 0.60 },
    { teamName: '试验班', ratio: 0.40 },
  ],
  'SB025': [{ teamName: '试验班', ratio: 1.0 }],
  'SB026': [{ teamName: '/', ratio: 1.0 }], // 暂无负载
  'SB027': [{ teamName: '试验班', ratio: 1.0 }],
};

// 所有班组列表
export const allTeams = [
  '试验班',
  '总成合箱班',
  '仓储物流班',
  '轴系部装班',
  '公辅设施',
  '运营保障班',
  '后组装班',
  '质检班',
];

// 真实设备数据（来自 Excel）- 包含34个计量表
// 其中 SB003(叉车充电桩) 有2个计量表，SB013(涂装线) 有6个计量表，SB022(车间照明) 有2个计量表
export const realDevices: Device[] = [
  // 24个独立设备（每个设备1个计量表，不含SB003、SB013、SB022主设备）
  { device_id: 'SB001', device_name: '试验台', meter_number: '三号配电室', multiplier: 1, rated_power: 0, area: 'BC跨', created_at: new Date().toISOString() },
  { device_id: 'SB002', device_name: '工业冰箱', meter_number: '2DSAP3', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  // SB003 叉车充电桩 - 2个计量表（2CEAP1 和 2CSAP3），不含主设备条目
  { device_id: 'SB003_2CEAP1', device_name: '叉车充电桩', meter_number: '2CEAP1', multiplier: 1, rated_power: 0, area: '室外', parent_device_id: 'SB003', created_at: new Date().toISOString() },
  { device_id: 'SB003_2CSAP3', device_name: '叉车充电桩', meter_number: '2CSAP3', multiplier: 1, rated_power: 0, area: '室外', parent_device_id: 'SB003', created_at: new Date().toISOString() },
  { device_id: 'SB004', device_name: '空压机', meter_number: '2BSAP3（空压机房）', multiplier: 1, rated_power: 0, area: '空压机房', created_at: new Date().toISOString() },
  { device_id: 'SB005', device_name: '感应加热器', meter_number: '2CNAP1', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  { device_id: 'SB006', device_name: 'AGV充电桩', meter_number: '2DEAP1（室外）', multiplier: 1, rated_power: 0, area: '室外', created_at: new Date().toISOString() },
  { device_id: 'SB007', device_name: '冲洗站', meter_number: '2CSAP2', multiplier: 1, rated_power: 0, area: 'DE跨', created_at: new Date().toISOString() },
  { device_id: 'SB008', device_name: '中水回用设备', meter_number: '2ENAP2', multiplier: 1, rated_power: 0, area: 'DE跨', created_at: new Date().toISOString() },
  { device_id: 'SB009', device_name: 'AB跨行车', meter_number: 'ALS:AB跨行车', multiplier: 1, rated_power: 0, area: '5#厂房', created_at: new Date().toISOString() },
  { device_id: 'SB010', device_name: 'BC跨行车', meter_number: 'NLS:BC跨行车', multiplier: 1, rated_power: 0, area: 'BC跨', created_at: new Date().toISOString() },
  { device_id: 'SB011', device_name: 'CD跨行车', meter_number: 'NLS:CD跨行车', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  { device_id: 'SB012', device_name: 'DE跨行车', meter_number: 'DE跨行车', multiplier: 1, rated_power: 0, area: 'DE跨', created_at: new Date().toISOString() },
  { device_id: 'SB014', device_name: '环保催化燃烧系统', meter_number: '2ASAP1（室外）', multiplier: 1, rated_power: 0, area: '室外', created_at: new Date().toISOString() },
  { device_id: 'SB015', device_name: 'C轴半龙门', meter_number: 'XL21:C轴天地轨', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  { device_id: 'SB016', device_name: 'D轴半龙门', meter_number: 'XL21:D轴天地轨', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  { device_id: 'SB017', device_name: '立车磨床', meter_number: '2BSAP2', multiplier: 1, rated_power: 0, area: 'AB跨', created_at: new Date().toISOString() },
  { device_id: 'SB018', device_name: '清洗机', meter_number: '2ENAP3', multiplier: 1, rated_power: 0, area: 'DE跨', created_at: new Date().toISOString() },
  { device_id: 'SB019', device_name: '烘箱', meter_number: '2DSAP1', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  { device_id: 'SB020', device_name: '卫生间（运营保障班）', meter_number: '2ANAP6', multiplier: 1, rated_power: 0, area: 'AB跨', created_at: new Date().toISOString() },
  { device_id: 'SB021', device_name: '消防系统', meter_number: '消防双电源转换箱', multiplier: 1, rated_power: 0, area: '5#厂房', created_at: new Date().toISOString() },
  { device_id: 'SB023', device_name: '插座箱1（仓储/总装合箱/质检班）', meter_number: '2DSAP2', multiplier: 1, rated_power: 0, area: 'CD跨', created_at: new Date().toISOString() },
  { device_id: 'SB024', device_name: '插座箱2(总成合箱班/试验班）', meter_number: '2BSAP1', multiplier: 1, rated_power: 0, area: 'BC跨', created_at: new Date().toISOString() },
  { device_id: 'SB025', device_name: '插座箱3（试验班）', meter_number: '2CNAP2', multiplier: 1, rated_power: 0, area: 'BC跨', created_at: new Date().toISOString() },
  { device_id: 'SB026', device_name: '暂无负载', meter_number: '2ENAP1', multiplier: 1, rated_power: 0, area: 'DE跨', created_at: new Date().toISOString() },
  { device_id: 'SB027', device_name: '驱动测量系统', meter_number: '2CSAP1', multiplier: 1, rated_power: 0, area: 'BC跨', created_at: new Date().toISOString() },

  // SB013 涂装线 - 6个计量表，不含主设备条目
  { device_id: 'SB013_DK1', device_name: '涂装线', meter_number: 'DK1', multiplier: 1, rated_power: 0, area: 'AB跨', parent_device_id: 'SB013', created_at: new Date().toISOString() },
  { device_id: 'SB013_DK2', device_name: '涂装线', meter_number: 'DK2', multiplier: 1, rated_power: 0, area: 'AB跨', parent_device_id: 'SB013', created_at: new Date().toISOString() },
  { device_id: 'SB013_DK3', device_name: '涂装线', meter_number: 'DK3', multiplier: 1, rated_power: 0, area: 'AB跨', parent_device_id: 'SB013', created_at: new Date().toISOString() },
  { device_id: 'SB013_DK4', device_name: '涂装线', meter_number: 'DK4', multiplier: 1, rated_power: 0, area: 'AB跨', parent_device_id: 'SB013', created_at: new Date().toISOString() },
  { device_id: 'SB013_DK5', device_name: '涂装线', meter_number: 'DK5', multiplier: 1, rated_power: 0, area: 'AB跨', parent_device_id: 'SB013', created_at: new Date().toISOString() },
  { device_id: 'SB013_2ANNP1', device_name: '涂装线', meter_number: '2ANNP1(喷漆房）', multiplier: 1, rated_power: 0, area: 'AB跨', parent_device_id: 'SB013', created_at: new Date().toISOString() },

  // SB022 车间照明、供暖、卷帘门 - 2个计量表，不含主设备条目
  { device_id: 'SB022_EAST', device_name: '车间照明（东）', meter_number: '照明配电箱（东）', multiplier: 1, rated_power: 0, area: '5#厂房', parent_device_id: 'SB022', created_at: new Date().toISOString() },
  { device_id: 'SB022_WEST', device_name: '车间照明（西）', meter_number: '照明配电箱（西）', multiplier: 1, rated_power: 0, area: '5#厂房', parent_device_id: 'SB022', created_at: new Date().toISOString() },
];

// 真实用户数据（来自 Excel）- 演示密码统一为 123456
export const realUserProfiles: UserProfile[] = [
  { id: '1', user_id: 'CB001', username: '张子龙', password: '123456', role: 'meter_reader', created_at: new Date().toISOString() },
  { id: '2', user_id: 'CB002', username: '颉力伟', password: '123456', role: 'meter_reader', created_at: new Date().toISOString() },
  { id: '3', user_id: 'CB003', username: '刘胜宇', password: '123456', role: 'meter_reader', created_at: new Date().toISOString() },
  { id: '4', user_id: 'CB004', username: '额尔敦朝鲁', password: '123456', role: 'meter_reader', created_at: new Date().toISOString() },
  { id: '5', user_id: 'SH001', username: '董浩', password: '123456', role: 'admin', created_at: new Date().toISOString() }, // 审核员/管理员
  { id: '6', user_id: 'CL001', username: '李子源', password: '123456', role: 'production_entry', created_at: new Date().toISOString() }, // 产量录入员
];

// 2026年3月实际抄表数据（来自Excel，从3月9日起）- 累积读数
export const historicalData2026: { [deviceId: string]: { [date: string]: number } } = {
  'SB001': {"2026-03-09": 466728.0, "2026-03-10": 467184.0, "2026-03-11": 468000.0, "2026-03-12": 468708.0, "2026-03-13": 469344.0, "2026-03-14": 470316.0, "2026-03-15": 471696.0, "2026-03-16": 472380.0, "2026-03-17": 473136.0, "2026-03-18": 481260.0, "2026-03-19": 489276.0, "2026-03-20": 496452.0, "2026-03-21": 497532.0, "2026-03-22": 498025.0, "2026-03-23": 498516.0, "2026-03-24": 498516.0, "2026-03-25": 498516.0, "2026-03-26": 498792.0, "2026-03-27": 499332.0, "2026-03-28": 499740.0, "2026-03-29": 499920.0, "2026-03-30": 500436.0},
  'SB002': {"2026-03-09": 3133.43, "2026-03-10": 3586.73, "2026-03-11": 3586.73, "2026-03-12": 3586.73, "2026-03-13": 3586.73, "2026-03-14": 3586.73, "2026-03-15": 3586.73, "2026-03-16": 3586.73, "2026-03-17": 3586.73, "2026-03-18": 3586.73, "2026-03-19": 3586.73, "2026-03-20": 3586.73, "2026-03-21": 3586.73, "2026-03-22": 3586.73, "2026-03-23": 3586.73, "2026-03-24": 3586.73, "2026-03-25": 3586.73, "2026-03-26": 3588.02, "2026-03-30": 3593.45},
  // SB003 叉车充电桩的子设备
  'SB003_2CEAP1': {"2026-03-09": 2537.91, "2026-03-10": 2537.91, "2026-03-11": 2586.84, "2026-03-12": 2586.84, "2026-03-13": 2586.84, "2026-03-14": 2597.47, "2026-03-15": 2597.47, "2026-03-16": 2639.64, "2026-03-17": 2639.64, "2026-03-18": 2639.64, "2026-03-19": 2642.2, "2026-03-20": 2680.75, "2026-03-21": 2680.75, "2026-03-22": 2680.75, "2026-03-23": 2726.73, "2026-03-24": 2726.73, "2026-03-25": 2726.73, "2026-03-26": 2740.4, "2026-03-27": 2740.4, "2026-03-28": 2740.4, "2026-03-29": 2740.4, "2026-03-30": 2791.69},
  'SB003_2CSAP3': {"2026-03-09": 6320.47, "2026-03-10": 6346.36, "2026-03-11": 6418.92, "2026-03-12": 6439.74, "2026-03-13": 6462.02, "2026-03-14": 6493.57, "2026-03-15": 6493.57, "2026-03-16": 6578.01, "2026-03-17": 6599.15, "2026-03-18": 6622.73, "2026-03-19": 6658.1, "2026-03-20": 6705.57, "2026-03-21": 6705.57, "2026-03-22": 6705.57, "2026-03-23": 6816.28, "2026-03-24": 6838.41, "2026-03-25": 6859.61, "2026-03-26": 6899.34, "2026-03-27": 6899.34, "2026-03-28": 6899.34, "2026-03-29": 6899.34, "2026-03-30": 7035.86},
  'SB004': {"2026-03-09": 46709.93, "2026-03-10": 46922.43, "2026-03-11": 47255.71, "2026-03-12": 47641.48, "2026-03-13": 48011.86, "2026-03-14": 48394.27, "2026-03-15": 48875.69, "2026-03-16": 49136.78, "2026-03-17": 49505.53, "2026-03-18": 49887.77, "2026-03-19": 50306.24, "2026-03-20": 50673.85, "2026-03-21": 51100.39, "2026-03-22": 51390.25, "2026-03-23": 51934.35, "2026-03-24": 52389.4, "2026-03-25": 52860.13, "2026-03-26": 53323.92, "2026-03-27": 53804.94, "2026-03-28": 54233.61, "2026-03-29": 54592.12, "2026-03-30": 24989.9},
  'SB005': {"2026-03-09": 3749.91, "2026-03-10": 3839.99, "2026-03-11": 3844.18, "2026-03-12": 3845.83, "2026-03-13": 3850.55, "2026-03-14": 3850.55, "2026-03-15": 3850.55, "2026-03-16": 3853.73, "2026-03-17": 3862.88, "2026-03-18": 3863.93, "2026-03-19": 3867.2, "2026-03-20": 3867.61, "2026-03-21": 3867.61, "2026-03-22": 3867.61, "2026-03-23": 3867.71, "2026-03-24": 3885.11, "2026-03-25": 3895.28, "2026-03-26": 3900.23, "2026-03-30": 3906.89},
  'SB006': {"2026-03-09": 573.6, "2026-03-10": 573.6, "2026-03-11": 575.06, "2026-03-12": 575.76, "2026-03-13": 576.49, "2026-03-14": 577.2, "2026-03-15": 577.2, "2026-03-16": 578.66, "2026-03-17": 579.37, "2026-03-18": 580.1, "2026-03-19": 580.83, "2026-03-20": 581.54, "2026-03-21": 581.54, "2026-03-22": 581.54, "2026-03-23": 583.71, "2026-03-24": 584.43, "2026-03-25": 585.15, "2026-03-26": 806.06, "2026-03-27": 806.06, "2026-03-28": 806.06, "2026-03-29": 806.06, "2026-03-30": 808.94},
  'SB007': {"2026-03-09": 32061.0, "2026-03-10": 32061.0, "2026-03-11": 32061.0, "2026-03-12": 32061.0, "2026-03-13": 32061.0, "2026-03-14": 32061.0, "2026-03-15": 32061.0, "2026-03-16": 32539.0, "2026-03-17": 32949.75, "2026-03-18": 33339.0, "2026-03-19": 33838.5, "2026-03-20": 33838.5, "2026-03-21": 33838.5, "2026-03-22": 33838.5, "2026-03-23": 33838.5, "2026-03-24": 33838.5, "2026-03-25": 33984.0, "2026-03-26": 33984.0, "2026-03-27": 33984.0, "2026-03-28": 33984.0, "2026-03-29": 33984.0, "2026-03-30": 33984.0},
  'SB008': {"2026-03-09": 23779.56, "2026-03-10": 23779.56, "2026-03-11": 23794.8, "2026-03-12": 23794.8, "2026-03-13": 23794.8, "2026-03-14": 23794.8, "2026-03-15": 23794.8, "2026-03-16": 23794.8, "2026-03-17": 23794.8, "2026-03-18": 23794.8, "2026-03-19": 23794.8, "2026-03-20": 23817.7, "2026-03-21": 23817.7, "2026-03-22": 23817.7, "2026-03-23": 24646.95, "2026-03-24": 25007.66, "2026-03-25": 25362.1, "2026-03-26": 25727.98, "2026-03-27": 25727.98, "2026-03-28": 25727.98, "2026-03-29": 25727.98, "2026-03-30": 26382.95},
  'SB009': {"2026-03-09": 349.86, "2026-03-10": 354.61, "2026-03-11": 368.49, "2026-03-12": 371.52, "2026-03-13": 371.53, "2026-03-14": 373.9, "2026-03-15": 378.39, "2026-03-16": 378.39, "2026-03-17": 378.39, "2026-03-18": 378.39, "2026-03-19": 378.39, "2026-03-20": 378.69, "2026-03-21": 378.39, "2026-03-22": 378.39, "2026-03-23": 378.39, "2026-03-24": 378.54, "2026-03-25": 380.52, "2026-03-26": 380.52, "2026-03-27": 380.52, "2026-03-28": 380.53, "2026-03-29": 380.53, "2026-03-30": 380.52},
  'SB010': {"2026-03-09": 7706.82, "2026-03-10": 7711.81, "2026-03-11": 7751.8, "2026-03-12": 7783.73, "2026-03-13": 7810.11, "2026-03-14": 7912.37, "2026-03-15": 7912.65, "2026-03-16": 7919.98, "2026-03-17": 7956.77, "2026-03-18": 8012.38, "2026-03-19": 8090.72, "2026-03-20": 8123.58, "2026-03-21": 8172.11, "2026-03-22": 8177.35, "2026-03-23": 8179.11, "2026-03-24": 8203.98, "2026-03-25": 8218.71, "2026-03-26": 8244.46, "2026-03-27": 8273.49, "2026-03-28": 8273.49, "2026-03-29": 8273.49, "2026-03-30": 8273.5},
  'SB011': {"2026-03-09": 2658.48, "2026-03-10": 2668.1, "2026-03-11": 2681.13, "2026-03-12": 2699.19, "2026-03-13": 2704.81, "2026-03-14": 2704.81, "2026-03-15": 2704.81, "2026-03-16": 2704.88, "2026-03-17": 2704.88, "2026-03-18": 2704.88, "2026-03-19": 2704.94, "2026-03-20": 2705.14, "2026-03-21": 2705.14, "2026-03-22": 2705.14, "2026-03-23": 2705.14, "2026-03-24": 2705.14, "2026-03-25": 2705.14, "2026-03-26": 2705.14, "2026-03-27": 2705.14, "2026-03-28": 2705.14, "2026-03-29": 2705.14, "2026-03-30": 2705.14},
  'SB012': {"2026-03-09": 105.09, "2026-03-10": 105.09, "2026-03-11": 106.42, "2026-03-12": 110.93, "2026-03-13": 110.93, "2026-03-14": 113.39, "2026-03-15": 113.39, "2026-03-16": 113.39, "2026-03-17": 113.39, "2026-03-18": 113.39, "2026-03-19": 116.79, "2026-03-20": 116.99, "2026-03-21": 127.5, "2026-03-22": 127.5, "2026-03-23": 128.95, "2026-03-24": 148.65, "2026-03-25": 148.65, "2026-03-26": 149.22, "2026-03-27": 153.54, "2026-03-28": 153.54, "2026-03-29": 153.54, "2026-03-30": 153.54},
  // SB013 涂装线的子设备
  'SB013_DK1': {"2026-03-09": 160.86, "2026-03-10": 160.86, "2026-03-11": 160.86, "2026-03-12": 160.86, "2026-03-13": 160.86, "2026-03-14": 160.86, "2026-03-15": 160.86, "2026-03-16": 160.86, "2026-03-17": 160.86, "2026-03-18": 160.86, "2026-03-19": 160.86, "2026-03-20": 160.86, "2026-03-21": 160.86, "2026-03-22": 160.86, "2026-03-23": 160.86, "2026-03-24": 160.86, "2026-03-25": 160.86, "2026-03-26": 160.86, "2026-03-27": 160.86, "2026-03-28": 160.86, "2026-03-29": 160.86, "2026-03-30": 160.86},
  'SB013_DK2': {"2026-03-09": 180.58, "2026-03-10": 180.58, "2026-03-11": 180.58, "2026-03-12": 180.58, "2026-03-13": 180.58, "2026-03-14": 180.58, "2026-03-15": 180.58, "2026-03-16": 180.58, "2026-03-17": 180.58, "2026-03-18": 180.58, "2026-03-19": 180.58, "2026-03-20": 180.58, "2026-03-21": 180.58, "2026-03-22": 180.58, "2026-03-23": 180.58, "2026-03-24": 180.58, "2026-03-25": 180.58, "2026-03-26": 180.58, "2026-03-27": 180.58, "2026-03-28": 180.58, "2026-03-29": 180.58, "2026-03-30": 180.58},
  'SB013_DK3': {"2026-03-09": 943.27, "2026-03-10": 943.27, "2026-03-11": 1123.95, "2026-03-12": 1123.95, "2026-03-13": 1123.95, "2026-03-14": 1123.95, "2026-03-15": 1123.95, "2026-03-16": 1123.95, "2026-03-17": 1123.95, "2026-03-18": 1124.06, "2026-03-19": 1124.06, "2026-03-20": 1124.06, "2026-03-21": 1124.06, "2026-03-22": 1124.06, "2026-03-23": 1124.06, "2026-03-24": 1124.06, "2026-03-25": 1124.08, "2026-03-26": 1124.08, "2026-03-27": 1424.08, "2026-03-28": 1124.08, "2026-03-29": 1124.08, "2026-03-30": 1124.08},
  'SB013_DK4': {"2026-03-09": 308.31, "2026-03-10": 308.31, "2026-03-11": 368.3, "2026-03-12": 368.31, "2026-03-13": 368.31, "2026-03-14": 368.31, "2026-03-15": 368.31, "2026-03-16": 368.31, "2026-03-17": 368.31, "2026-03-18": 368.31, "2026-03-19": 368.32, "2026-03-20": 368.32, "2026-03-21": 368.32, "2026-03-22": 368.32, "2026-03-23": 368.32, "2026-03-24": 368.32, "2026-03-25": 368.32, "2026-03-26": 368.32, "2026-03-27": 368.32, "2026-03-28": 368.32, "2026-03-29": 368.32, "2026-03-30": 368.32},
  'SB013_DK5': {"2026-03-09": 267.75, "2026-03-10": 276.75, "2026-03-11": 357.32, "2026-03-12": 357.32, "2026-03-13": 357.32, "2026-03-14": 357.32, "2026-03-15": 357.32, "2026-03-16": 357.32, "2026-03-17": 357.32, "2026-03-18": 357.32, "2026-03-19": 357.32, "2026-03-20": 357.32, "2026-03-21": 357.32, "2026-03-22": 357.32, "2026-03-23": 357.32, "2026-03-24": 357.32, "2026-03-25": 357.32, "2026-03-26": 357.32, "2026-03-27": 357.32, "2026-03-28": 357.32, "2026-03-29": 357.32, "2026-03-30": 357.32},
  'SB013_2ANNP1': {"2026-03-09": 1133.77, "2026-03-10": 1134.96, "2026-03-11": 1479.65, "2026-03-12": 1480.85, "2026-03-13": 1481.79, "2026-03-14": 1484.09, "2026-03-15": 1485.47, "2026-03-16": 1486.18, "2026-03-17": 1487.17, "2026-03-18": 1488.91, "2026-03-19": 1490.41, "2026-03-20": 1491.33, "2026-03-21": 1491.82, "2026-03-22": 1492.03, "2026-03-23": 1493.08, "2026-03-24": 1494.64, "2026-03-25": 1497.26, "2026-03-26": 1498.43, "2026-03-27": 1499.32, "2026-03-28": 1499.9, "2026-03-29": 1500.32, "2026-03-30": 1502.38},
  'SB014': {"2026-03-09": 6.79, "2026-03-10": 6.79, "2026-03-11": 6.79, "2026-03-12": 6.79, "2026-03-13": 6.79, "2026-03-14": 6.79, "2026-03-15": 6.79, "2026-03-16": 6.79, "2026-03-17": 6.79, "2026-03-18": 6.79, "2026-03-19": 6.79, "2026-03-20": 6.79, "2026-03-21": 6.79, "2026-03-22": 6.79, "2026-03-23": 6.79, "2026-03-24": 6.79, "2026-03-25": 6.79, "2026-03-26": 6.79, "2026-03-27": 6.79, "2026-03-28": 6.79, "2026-03-29": 6.79, "2026-03-30": 6.79},
  'SB015': {"2026-03-09": 296.04, "2026-03-10": 296.12, "2026-03-11": 297.11, "2026-03-12": 297.16, "2026-03-13": 297.3, "2026-03-14": 297.3, "2026-03-15": 297.3, "2026-03-16": 297.37, "2026-03-17": 297.37, "2026-03-18": 297.37, "2026-03-19": 297.37, "2026-03-20": 297.48, "2026-03-21": 298.32, "2026-03-22": 298.32, "2026-03-23": 299.9, "2026-03-24": 300.42, "2026-03-25": 306.75, "2026-03-26": 306.81, "2026-03-27": 306.81, "2026-03-28": 306.81, "2026-03-29": 306.81, "2026-03-30": 306.88},
  'SB016': {"2026-03-09": 526.18, "2026-03-10": 528.72, "2026-03-11": 536.91, "2026-03-12": 545.7, "2026-03-13": 552.75, "2026-03-14": 553.38, "2026-03-15": 553.44, "2026-03-16": 553.51, "2026-03-17": 556.06, "2026-03-18": 558.58, "2026-03-19": 559.76, "2026-03-20": 560.8, "2026-03-21": 562.06, "2026-03-22": 562.59, "2026-03-23": 563.9, "2026-03-24": 564.23, "2026-03-25": 564.33, "2026-03-26": 564.38, "2026-03-27": 564.38, "2026-03-28": 564.39, "2026-03-29": 564.39, "2026-03-30": 564.5},
  'SB017': {"2026-03-09": 4188.17, "2026-03-10": 4243.62, "2026-03-11": 4278.42, "2026-03-12": 4332.2, "2026-03-13": 4367.67, "2026-03-14": 4367.67, "2026-03-15": 4367.67, "2026-03-16": 4426.9, "2026-03-17": 4482.21, "2026-03-18": 4495.9, "2026-03-19": 4541.5, "2026-03-20": 4555.77, "2026-03-21": 4555.77, "2026-03-22": 4555.77, "2026-03-23": 4555.77, "2026-03-24": 4624.7, "2026-03-25": 4639.01, "2026-03-26": 4656.95, "2026-03-30": 4710.41},
  'SB018': {"2026-03-09": 1127.5, "2026-03-10": 1130.27, "2026-03-11": 1130.49, "2026-03-12": 1130.51, "2026-03-13": 1131.12, "2026-03-14": 1131.12, "2026-03-15": 1131.12, "2026-03-16": 1131.12, "2026-03-17": 1133.03, "2026-03-18": 1133.03, "2026-03-19": 1133.03, "2026-03-20": 1133.03, "2026-03-21": 1133.03, "2026-03-22": 1133.03, "2026-03-23": 1133.03, "2026-03-24": 1173.53, "2026-03-25": 1173.53, "2026-03-26": 1173.53, "2026-03-27": 1173.53, "2026-03-28": 1173.53, "2026-03-29": 1173.53, "2026-03-30": 1173.53},
  'SB019': {"2026-03-09": 5557.87, "2026-03-10": 5846.15, "2026-03-11": 6121.48, "2026-03-12": 6123.0, "2026-03-13": 6299.51, "2026-03-14": 6299.51, "2026-03-15": 6299.51, "2026-03-16": 6299.91, "2026-03-17": 6299.91, "2026-03-18": 6299.91, "2026-03-19": 6299.91, "2026-03-20": 6299.91, "2026-03-21": 6299.91, "2026-03-22": 6299.91, "2026-03-23": 6299.91, "2026-03-24": 6299.91, "2026-03-25": 6304.64, "2026-03-26": 6308.85, "2026-03-30": 6310.75},
  'SB020': {"2026-03-09": 21448.32, "2026-03-10": 21505.73, "2026-03-11": 21706.49, "2026-03-12": 21859.98, "2026-03-13": 22039.35, "2026-03-14": 22156.01, "2026-03-15": 22293.3, "2026-03-16": 22358.9, "2026-03-17": 22495.54, "2026-03-18": 22606.17, "2026-03-19": 22719.88, "2026-03-20": 22861.32, "2026-03-21": 23046.41, "2026-03-22": 23099.11, "2026-03-23": 23200.81, "2026-03-24": 23319.09, "2026-03-25": 23432.09, "2026-03-26": 23526.11, "2026-03-27": 23637.94, "2026-03-28": 23695.95, "2026-03-29": 23761.09, "2026-03-30": 23807.27},
  'SB021': {"2026-03-09": 1286.53, "2026-03-10": 1292.17, "2026-03-11": 1301.25, "2026-03-12": 1310.56, "2026-03-13": 1319.24, "2026-03-14": 1328.65, "2026-03-15": 1342.0, "2026-03-16": 1348.52, "2026-03-17": 1357.68, "2026-03-18": 1367.01, "2026-03-19": 1376.7, "2026-03-20": 1385.62, "2026-03-21": 1394.72, "2026-03-22": 1397.07, "2026-03-23": 1413.6, "2026-03-24": 1423.0, "2026-03-25": 1432.27, "2026-03-26": 1441.79, "2026-03-27": 1458.21, "2026-03-28": 1460.73, "2026-03-29": 1462.12, "2026-03-30": 1479.89},
  // SB022 车间照明的子设备
  'SB022_EAST': {"2026-03-09": 106121.31, "2026-03-10": 106274.7, "2026-03-11": 106671.8, "2026-03-12": 108048.79, "2026-03-13": 107438.52, "2026-03-14": 107778.94, "2026-03-15": 108139.76, "2026-03-16": 108232.41, "2026-03-17": 108628.2, "2026-03-18": 109060.81, "2026-03-19": 109790.12, "2026-03-20": 110376.52, "2026-03-21": 110853.65, "2026-03-22": 110927.93, "2026-03-23": 111211.58, "2026-03-24": 111608.58, "2026-03-25": 112025.15, "2026-03-26": 112396.56, "2026-03-27": 112740.33, "2026-03-28": 112778.77, "2026-03-29": 112802.68, "2026-03-30": 113161.07},
  'SB022_WEST': {"2026-03-09": 107095.99, "2026-03-10": 107205.65, "2026-03-11": 107614.64, "2026-03-12": 107147.23, "2026-03-13": 108474.08, "2026-03-14": 108753.9, "2026-03-15": 108754.02, "2026-03-16": 108789.87, "2026-03-17": 109202.73, "2026-03-18": 109732.88, "2026-03-19": 109851.26, "2026-03-20": 109869.51, "2026-03-21": 110156.27, "2026-03-22": 110377.74, "2026-03-23": 110500.44, "2026-03-24": 110805.55, "2026-03-25": 111112.54, "2026-03-26": 111112.73, "2026-03-27": 111112.88, "2026-03-28": 111112.88, "2026-03-29": 111112.88, "2026-03-30": 111112.88},
  'SB023': {"2026-03-09": 826.84, "2026-03-10": 883.76, "2026-03-11": 945.3, "2026-03-12": 1018.73, "2026-03-13": 1080.27, "2026-03-14": 1080.27, "2026-03-15": 1080.27, "2026-03-16": 1093.45, "2026-03-17": 1142.66, "2026-03-18": 1144.27, "2026-03-19": 1252.07, "2026-03-20": 1259.98, "2026-03-21": 1259.98, "2026-03-22": 1259.98, "2026-03-23": 1259.98, "2026-03-24": 1623.19, "2026-03-25": 1652.22, "2026-03-26": 1733.82, "2026-03-30": 1792.31},
  'SB024': {"2026-03-09": 955.0, "2026-03-10": 968.86, "2026-03-11": 974.96, "2026-03-12": 978.77, "2026-03-13": 991.18, "2026-03-14": 991.18, "2026-03-15": 991.18, "2026-03-16": 996.7, "2026-03-17": 1006.28, "2026-03-18": 1006.28, "2026-03-19": 1011.11, "2026-03-20": 1011.49, "2026-03-21": 1011.49, "2026-03-22": 1011.49, "2026-03-23": 1011.49, "2026-03-24": 1016.22, "2026-03-25": 1018.94, "2026-03-26": 1018.94, "2026-03-30": 1021.18},
  'SB025': {"2026-03-09": 69.68, "2026-03-10": 71.6, "2026-03-11": 72.06, "2026-03-12": 72.06, "2026-03-13": 72.06, "2026-03-14": 72.06, "2026-03-15": 72.06, "2026-03-16": 72.07, "2026-03-17": 72.08, "2026-03-18": 72.08, "2026-03-19": 72.08, "2026-03-20": 72.08, "2026-03-21": 72.08, "2026-03-22": 72.08, "2026-03-23": 72.98, "2026-03-24": 73.45, "2026-03-25": 73.45, "2026-03-26": 73.45, "2026-03-27": 73.45, "2026-03-28": 73.45, "2026-03-29": 73.45, "2026-03-30": 73.45},
  'SB026': {"2026-03-09": 0.0, "2026-03-10": 0.0, "2026-03-11": 0.0, "2026-03-12": 0.0, "2026-03-13": 0.0, "2026-03-14": 0.0, "2026-03-15": 0.0, "2026-03-16": 0.0, "2026-03-17": 0.0, "2026-03-18": 0.0, "2026-03-19": 0.0, "2026-03-20": 0.0, "2026-03-21": 0.0, "2026-03-22": 0.0, "2026-03-23": 0.0, "2026-03-24": 0.0, "2026-03-25": 0.0, "2026-03-26": 0.0, "2026-03-27": 0.0, "2026-03-28": 0.0, "2026-03-29": 0.0, "2026-03-30": 0.0},
  'SB027': {"2026-03-09": 271.2, "2026-03-10": 271.2, "2026-03-11": 271.2, "2026-03-12": 271.2, "2026-03-13": 271.2, "2026-03-14": 271.2, "2026-03-15": 271.2, "2026-03-16": 325.43, "2026-03-17": 309.12, "2026-03-18": 309.12, "2026-03-19": 336.8, "2026-03-20": 336.8, "2026-03-21": 336.8, "2026-03-22": 336.8, "2026-03-23": 336.8, "2026-03-24": 336.8, "2026-03-25": 336.8, "2026-03-26": 336.8, "2026-03-27": 336.8, "2026-03-28": 336.8, "2026-03-29": 336.8, "2026-03-30": 336.8},
};

// 生成抄表数据（使用 2026年3月真实累积读数数据）
// 注意：用电量归属到前一天（滞后一天逻辑）
// 例如：3月30日的抄表记录，其 daily_usage 是 3月29日-3月30日的用电量，但归属到 3月29日
function generateMockReadings(): MeterReading[] {
  const readings: MeterReading[] = [];
  const readers = ['张子龙', '颉力伟', '刘胜宇', '额尔敦朝鲁'];

  // 获取历史数据中的所有日期并排序
  const allDates = new Set<string>();
  Object.values(historicalData2026).forEach(deviceData => {
    Object.keys(deviceData).forEach(date => allDates.add(date));
  });
  const historicalDates = Array.from(allDates).sort();

  // 找到最早的日期（3月9日），作为起始点
  const startDate = historicalDates[0]; // "2026-03-09"

  // 为每个设备计算每日用电量（从累积读数计算）
  // 用电量归属到前一天
  const dailyUsageData: { [deviceId: string]: { [date: string]: number } } = {};

  for (const deviceId of Object.keys(historicalData2026)) {
    const deviceData = historicalData2026[deviceId];
    const sortedDates = Object.keys(deviceData).sort();
    dailyUsageData[deviceId] = {};

    for (let i = 0; i < sortedDates.length; i++) {
      const date = sortedDates[i];
      const cumulative = deviceData[date];

      if (date === startDate) {
        // 起始日期（3月9日）：用电量设为0（仅作为累积读数起始点）
        dailyUsageData[deviceId][date] = 0;
      } else {
        // 后续日期：计算与上一天的差值
        const prevDate = sortedDates[i - 1];
        const prevCumulative = deviceData[prevDate];
        const dailyUsage = cumulative - prevCumulative;
        // 用电量归属到前一天（关键修改：滞后一天）
        dailyUsageData[deviceId][prevDate] = dailyUsage;
      }
    }
  }

  // 添加所有真实历史数据
  for (const date of historicalDates) {
    for (const device of realDevices) {
      const deviceHistory = historicalData2026[device.device_id];
      const deviceDailyUsage = dailyUsageData[device.device_id];

      if (deviceHistory && deviceHistory[date] !== undefined) {
        const dailyUsage = deviceDailyUsage?.[date] || 0;
        readings.push({
          id: `${device.device_id}-${date}`,
          device_id: device.device_id,
          reading_date: date,
          current_reading: deviceHistory[date], // 使用实际累积读数
          meter_reader: readers[Math.floor(Math.random() * readers.length)],
          remarks: date === startDate ? '起始读数' : '历史数据导入',
          daily_usage: Math.round(dailyUsage * 100) / 100,
          created_at: new Date(date).toISOString(),
        });
      }
    }
  }

  return readings;
}

// 存储键名
const STORAGE_KEYS = {
  DEVICES: 'power_cockpit_devices',
  READINGS: 'power_cockpit_readings',
  USER: 'power_cockpit_user',
  PROFILES: 'power_cockpit_profiles',
  PRODUCTION: 'power_cockpit_production',
};

// 2026年3月产量数据（来自用户提供的实际数据）
const productionData2026: { [date: string]: number } = {
  '2026-03-09': 0,
  '2026-03-10': 0,
  '2026-03-11': 0,
  '2026-03-12': 0,
  '2026-03-13': 0,
  '2026-03-14': 0,
  '2026-03-15': 0,
  '2026-03-16': 0,
  '2026-03-17': 0,
  '2026-03-18': 0,
  '2026-03-19': 0,
  '2026-03-20': 0,
  '2026-03-21': 0,
  '2026-03-22': 0,
  '2026-03-23': 1,
  '2026-03-24': 2,
  '2026-03-25': 1,
  '2026-03-26': 0,
  '2026-03-27': 1,
};

// 生成产量数据
function generateProductionData(): { date: string; quantity: number; recorder: string }[] {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const recorders = ['张子龙', '颉力伟', '刘胜宇', '额尔敦朝鲁'];
  const production: { date: string; quantity: number; recorder: string }[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dateKey2026 = `2026-03-${String(day).padStart(2, '0')}`;
    const quantity = productionData2026[dateKey2026] || 0;

    production.push({
      date: dateStr,
      quantity: quantity,
      recorder: quantity > 0 ? recorders[Math.floor(Math.random() * recorders.length)] : '',
    });
  }

  return production;
}

// 初始化模拟数据
export function initializeMockData() {
  // 初始化设备（使用真实数据）
  if (!localStorage.getItem(STORAGE_KEYS.DEVICES)) {
    localStorage.setItem(STORAGE_KEYS.DEVICES, JSON.stringify(realDevices));
  }

  // 初始化抄表记录
  if (!localStorage.getItem(STORAGE_KEYS.READINGS)) {
    localStorage.setItem(STORAGE_KEYS.READINGS, JSON.stringify(generateMockReadings()));
  }

  // 初始化用户资料
  if (!localStorage.getItem(STORAGE_KEYS.PROFILES)) {
    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(realUserProfiles));
  }

  // 初始化产量数据
  if (!localStorage.getItem(STORAGE_KEYS.PRODUCTION)) {
    localStorage.setItem(STORAGE_KEYS.PRODUCTION, JSON.stringify(generateProductionData()));
  }
}

// 获取单个用户资料（导出函数供其他模块使用）
export function getUserProfile(userId: string): UserProfile | undefined {
  initializeMockData();
  const profiles: UserProfile[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILES) || '[]');
  return profiles.find(p => p.user_id === userId);
}

// 模拟数据库操作
export const mockDB = {
  // 获取设备列表
  getDevices(): Device[] {
    initializeMockData();
    const data = localStorage.getItem(STORAGE_KEYS.DEVICES);
    return data ? JSON.parse(data) : [];
  },

  // 添加设备
  addDevice(device: Partial<Device>): boolean {
    initializeMockData();
    const devices = this.getDevices();
    devices.push(device as Device);
    localStorage.setItem(STORAGE_KEYS.DEVICES, JSON.stringify(devices));
    return true;
  },

  // 更新设备
  updateDevice(deviceId: string, updates: Partial<Device>): boolean {
    initializeMockData();
    const devices = this.getDevices();
    const index = devices.findIndex(d => d.device_id === deviceId);
    if (index !== -1) {
      devices[index] = { ...devices[index], ...updates };
      localStorage.setItem(STORAGE_KEYS.DEVICES, JSON.stringify(devices));
    }
    return true;
  },

  // 删除设备
  deleteDevice(deviceId: string): boolean {
    initializeMockData();
    const devices = this.getDevices().filter(d => d.device_id !== deviceId);
    localStorage.setItem(STORAGE_KEYS.DEVICES, JSON.stringify(devices));
    return true;
  },

  // 获取抄表记录
  getMeterReadings(startDate?: string, endDate?: string, deviceId?: string): MeterReading[] {
    initializeMockData();
    let readings: MeterReading[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.READINGS) || '[]');

    if (startDate) {
      readings = readings.filter(r => r.reading_date >= startDate);
    }
    if (endDate) {
      readings = readings.filter(r => r.reading_date <= endDate);
    }
    if (deviceId) {
      readings = readings.filter(r => r.device_id === deviceId);
    }

    return readings.sort((a, b) => b.reading_date.localeCompare(a.reading_date));
  },

  // 获取设备最新读数
  getLatestReading(deviceId: string): MeterReading | null {
    const readings = this.getMeterReadings().filter(r => r.device_id === deviceId);
    return readings.length > 0 ? readings[0] : null;
  },

  // 添加抄表记录
  addMeterReading(reading: Partial<MeterReading>): boolean {
    initializeMockData();
    const readings: MeterReading[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.READINGS) || '[]');

    const latestReading = this.getLatestReading(reading.device_id!);
    let dailyUsage = 0;

    if (latestReading) {
      const device = realDevices.find(d => d.device_id === reading.device_id);
      const multiplier = device?.multiplier || 1;
      dailyUsage = (reading.current_reading! - latestReading.current_reading) * multiplier;
    }

    readings.push({
      id: `${reading.device_id}-${reading.reading_date}`,
      device_id: reading.device_id!,
      reading_date: reading.reading_date!,
      current_reading: reading.current_reading!,
      meter_reader: reading.meter_reader || '未知',
      remarks: reading.remarks,
      daily_usage: dailyUsage,
      created_at: new Date().toISOString(),
    });

    localStorage.setItem(STORAGE_KEYS.READINGS, JSON.stringify(readings));
    return true;
  },

  // 批量添加抄表记录
  batchAddMeterReadings(readings: Partial<MeterReading>[]): boolean {
    for (const reading of readings) {
      this.addMeterReading(reading);
    }
    return true;
  },

  // 计算当月总用电量（滞后一天：排除今天的记录）
  // 注意：由于用电量归属前一天，今天的抄表数据反映的是昨天的用电量
  getMonthlyUsage(): { current: number; previous: number; changePercent: number } {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    // 当月范围：1日到昨天（排除今天，因为今天的数据反映的是昨天的用电量）
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const currentMonthStart = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
    const currentMonthEnd = format(yesterday, 'yyyy-MM-dd');

    // 上月
    const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const prevMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    const prevMonthStart = `${prevMonthYear}-${String(prevMonth + 1).padStart(2, '0')}-01`;
    const prevMonthEnd = `${prevMonthYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(new Date(prevMonthYear, prevMonth + 1, 0).getDate()).padStart(2, '0')}`;

    // 使用每日趋势数据来计算总用电量
    const currentTrend = this.getDailyUsageTrend(currentMonthStart, currentMonthEnd);
    const prevTrend = this.getDailyUsageTrend(prevMonthStart, prevMonthEnd);

    const current = currentTrend.reduce((sum, d) => sum + d.usage, 0);
    const previous = prevTrend.reduce((sum, d) => sum + d.usage, 0);
    const changePercent = previous > 0 ? ((current - previous) / previous) * 100 : 0;

    return { current, previous, changePercent };
  },

  // 获取每日用电量趋势（滞后一天：用电量归属到前一天）
  // 注意：现在 daily_usage 已经是归属到前一天（滞后一天处理后的值）
  getDailyUsageTrend(startDate: string, endDate: string): { date: string; usage: number }[] {
    const allReadings = this.getMeterReadings();
    const devices = this.getDevices();
    const dailyMap = new Map<string, number>();

    // 为每个设备处理数据
    devices.forEach(device => {
      const deviceReadings = allReadings
        .filter(r => r.device_id === device.device_id)
        .sort((a, b) => a.reading_date.localeCompare(b.reading_date));

      if (deviceReadings.length === 0) return;

      // 遍历日期范围内的记录
      const start = new Date(startDate);
      const end = new Date(endDate);
      const currentDate = new Date(start);

      while (currentDate <= end) {
        const dateStr = format(currentDate, 'yyyy-MM-dd');
        const dayReadings = deviceReadings.filter(r => r.reading_date === dateStr);

        if (dayReadings.length > 0) {
          // 当日有记录，累加用电量
          // 注意：现在 daily_usage 已经是归属到这一天（滞后一天处理后的值）
          dayReadings.forEach(r => {
            const existing = dailyMap.get(dateStr) || 0;
            dailyMap.set(dateStr, existing + (r.daily_usage || 0));
          });
        }

        currentDate.setDate(currentDate.getDate() + 1);
      }
    });

    return Array.from(dailyMap.entries())
      .map(([date, usage]) => ({ date, usage: Math.round(usage * 100) / 100 }))
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  // 获取设备用电占比（智能填充：如果某日未录入，使用上一天数据）
  getDeviceUsageRatio(startDate: string, endDate: string): { deviceName: string; usage: number }[] {
    const allReadings = this.getMeterReadings();
    const devices = this.getDevices();
    const deviceMap = new Map<string, number>();

    // 为每个设备智能计算
    devices.forEach(device => {
      const deviceReadings = allReadings
        .filter(r => r.device_id === device.device_id)
        .sort((a, b) => a.reading_date.localeCompare(b.reading_date));

      if (deviceReadings.length === 0) return;

      let totalUsage = 0;

      // 遍历日期范围内的记录
      const start = new Date(startDate);
      const end = new Date(endDate);
      const currentDate = new Date(start);

      while (currentDate <= end) {
        const dateStr = format(currentDate, 'yyyy-MM-dd');
        const dayReadings = deviceReadings.filter(r => r.reading_date === dateStr);

        if (dayReadings.length > 0) {
          // 当日有记录，累加用电量
          dayReadings.forEach(r => {
            totalUsage += r.daily_usage || 0;
          });
        }
        // 当日无记录（未生产），不计入

        currentDate.setDate(currentDate.getDate() + 1);
      }

      if (totalUsage > 0) {
        deviceMap.set(device.device_name, totalUsage);
      }
    });

    return Array.from(deviceMap.entries())
      .map(([deviceName, usage]) => ({ deviceName, usage: Math.round(usage * 100) / 100 }))
      .sort((a, b) => b.usage - a.usage);
  },

  // 获取设备日用电量对比（智能填充：如果某日未录入，使用上一天数据）
  getDeviceDailyComparison(startDate: string, endDate: string): { deviceName: string; date: string; usage: number }[] {
    const allReadings = this.getMeterReadings();
    const devices = this.getDevices();
    const result: { deviceName: string; date: string; usage: number }[] = [];

    // 为每个设备遍历日期范围
    const start = new Date(startDate);
    const end = new Date(endDate);

    devices.forEach(device => {
      const deviceReadings = allReadings
        .filter(r => r.device_id === device.device_id)
        .sort((a, b) => a.reading_date.localeCompare(b.reading_date));

      if (deviceReadings.length === 0) return;

      const currentDate = new Date(start);
      while (currentDate <= end) {
        const dateStr = format(currentDate, 'yyyy-MM-dd');
        const dayReadings = deviceReadings.filter(r => r.reading_date === dateStr);

        if (dayReadings.length > 0) {
          // 当日有记录，添加数据
          dayReadings.forEach(r => {
            result.push({
              deviceName: device.device_name,
              date: dateStr,
              usage: r.daily_usage || 0
            });
          });
        }
        // 当日无记录（未生产），跳过

        currentDate.setDate(currentDate.getDate() + 1);
      }
    });

    return result;
  },

  // 获取用电排行榜（智能填充：如果某日未录入，使用上一天数据）
  getUsageRanking(startDate: string, endDate: string): any[] {
    const allReadings = this.getMeterReadings();
    const devices = this.getDevices();
    const deviceMap = new Map<string, { usage: number; name: string }>();

    // 为每个设备智能计算
    devices.forEach(device => {
      const deviceReadings = allReadings
        .filter(r => r.device_id === device.device_id)
        .sort((a, b) => a.reading_date.localeCompare(b.reading_date));

      if (deviceReadings.length === 0) return;

      let totalUsage = 0;

      // 遍历日期范围内的记录
      const start = new Date(startDate);
      const end = new Date(endDate);
      const currentDate = new Date(start);

      while (currentDate <= end) {
        const dateStr = format(currentDate, 'yyyy-MM-dd');
        const dayReadings = deviceReadings.filter(r => r.reading_date === dateStr);

        if (dayReadings.length > 0) {
          // 当日有记录，累加用电量
          dayReadings.forEach(r => {
            totalUsage += r.daily_usage || 0;
          });
        }
        // 当日无记录（未生产），不计入

        currentDate.setDate(currentDate.getDate() + 1);
      }

      if (totalUsage > 0) {
        deviceMap.set(device.device_id, {
          usage: totalUsage,
          name: device.device_name
        });
      }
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
  },

  // 获取用户资料
  getUserProfiles() {
    const data = localStorage.getItem(STORAGE_KEYS.PROFILES);
    return data ? JSON.parse(data) : [];
  },

  // 获取所有用户
  getAllUsers(): UserProfile[] {
    initializeMockData();
    const data = localStorage.getItem(STORAGE_KEYS.PROFILES);
    return data ? JSON.parse(data) : [];
  },

  // 创建新用户
  createUser(user: { user_id: string; username: string; password: string; role: string }): boolean {
    initializeMockData();
    const profiles: UserProfile[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILES) || '[]');

    // 检查是否已存在
    if (profiles.some(p => p.user_id === user.user_id)) {
      return false;
    }

    profiles.push({
      id: String(profiles.length + 1),
      user_id: user.user_id,
      username: user.username,
      password: user.password,
      role: user.role as UserProfile['role'],
      created_at: new Date().toISOString(),
    });

    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    return true;
  },

  // 更新用户信息
  updateUser(userId: string, updates: Partial<UserProfile>): boolean {
    initializeMockData();
    const profiles: UserProfile[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILES) || '[]');
    const index = profiles.findIndex(p => p.user_id === userId);

    if (index !== -1) {
      profiles[index] = { ...profiles[index], ...updates };
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
      return true;
    }
    return false;
  },

  // 删除用户
  deleteUser(userId: string): boolean {
    initializeMockData();
    const profiles: UserProfile[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILES) || '[]');
    const filtered = profiles.filter(p => p.user_id !== userId);

    if (filtered.length !== profiles.length) {
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(filtered));
      return true;
    }
    return false;
  },

  // 获取用户设备分配
  getUserDeviceAssignments(userId?: string): { user_id: string; device_id: string }[] {
    const assignments: { user_id: string; device_id: string }[] = [];

    userDeviceAssignments.forEach(a => {
      if (!userId || a.userId === userId) {
        a.deviceIds.forEach(deviceId => {
          assignments.push({ user_id: a.userId, device_id: deviceId });
        });
      }
    });

    return assignments;
  },

  // 分配设备给用户
  assignDeviceToUser(userId: string, deviceId: string): boolean {
    const assignment = userDeviceAssignments.find(a => a.userId === userId);
    if (assignment) {
      if (!assignment.deviceIds.includes(deviceId)) {
        assignment.deviceIds.push(deviceId);
      }
      return true;
    }
    // 如果用户不存在分配记录，创建新的
    userDeviceAssignments.push({ userId, deviceIds: [deviceId] });
    return true;
  },

  // 取消用户设备分配
  unassignDeviceFromUser(userId: string, deviceId: string): boolean {
    const assignment = userDeviceAssignments.find(a => a.userId === userId);
    if (assignment) {
      assignment.deviceIds = assignment.deviceIds.filter(id => id !== deviceId);
      return true;
    }
    return false;
  },

  // 重置用户密码
  resetUserPassword(userId: string, newPassword: string): boolean {
    return this.updateUser(userId, { password: newPassword });
  },

  // 获取产量数据
  getProductionData(startDate?: string, endDate?: string): { date: string; quantity: number; recorder: string }[] {
    initializeMockData();
    let data: { date: string; quantity: number; recorder: string }[] = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.PRODUCTION) || '[]'
    );

    if (startDate) {
      data = data.filter(d => d.date >= startDate);
    }
    if (endDate) {
      data = data.filter(d => d.date <= endDate);
    }

    return data.sort((a, b) => b.date.localeCompare(a.date));
  },

  // 获取当月总产量
  getMonthlyProduction(): number {
    const today = new Date();
    const startDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
    const endDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const data = this.getProductionData(startDate, endDate);
    return data.reduce((sum, d) => sum + d.quantity, 0);
  },

  // 更新每日产量
  updateProduction(date: string, quantity: number, recorder: string): boolean {
    initializeMockData();
    const data: { date: string; quantity: number; recorder: string }[] = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.PRODUCTION) || '[]'
    );

    const index = data.findIndex(d => d.date === date);
    if (index !== -1) {
      data[index] = { date, quantity, recorder };
    } else {
      data.push({ date, quantity, recorder });
    }

    localStorage.setItem(STORAGE_KEYS.PRODUCTION, JSON.stringify(data));
    return true;
  },

  // 获取班组用电占比（按班组维度统计，考虑设备共用比例）
  getTeamUsageRatio(startDate: string, endDate: string): { teamName: string; usage: number }[] {
    const readings = this.getMeterReadings(startDate, endDate);
    const teamMap = new Map<string, number>();

    // 初始化所有班组
    allTeams.forEach(team => {
      teamMap.set(team, 0);
    });

    // 按班组汇总用电量（考虑设备共用比例）
    readings.forEach(r => {
      const assignments = deviceTeamAssignments[r.device_id] || [];
      assignments.forEach(assignment => {
        if (assignment.teamName !== '/') {
          const current = teamMap.get(assignment.teamName) || 0;
          teamMap.set(assignment.teamName, current + (r.daily_usage || 0) * assignment.ratio);
        }
      });
    });

    return Array.from(teamMap.entries())
      .filter(([name, usage]) => name !== '/' && usage > 0)
      .map(([teamName, usage]) => ({ teamName, usage: Math.round(usage * 100) / 100 }))
      .sort((a, b) => b.usage - a.usage);
  },

  // 获取班组日用电量对比
  getTeamDailyComparison(startDate: string, endDate: string): { teamName: string; date: string; usage: number }[] {
    const readings = this.getMeterReadings(startDate, endDate);
    const result: { teamName: string; date: string; usage: number }[] = [];

    // 按日期分组
    const dateMap = new Map<string, Map<string, number>>();

    readings.forEach(r => {
      if (!dateMap.has(r.reading_date)) {
        dateMap.set(r.reading_date, new Map());
      }
      const teamMap = dateMap.get(r.reading_date)!;

      const assignments = deviceTeamAssignments[r.device_id] || [];
      assignments.forEach(assignment => {
        if (assignment.teamName !== '/') {
          const current = teamMap.get(assignment.teamName) || 0;
          teamMap.set(assignment.teamName, current + (r.daily_usage || 0) * assignment.ratio);
        }
      });
    });

    // 转换为结果数组
    dateMap.forEach((teamMap, date) => {
      teamMap.forEach((usage, teamName) => {
        result.push({
          teamName,
          date,
          usage: Math.round(usage * 100) / 100,
        });
      });
    });

    return result.sort((a, b) => a.date.localeCompare(b.date));
  },

  // 获取班组用电排行榜
  getTeamUsageRanking(startDate: string, endDate: string): any[] {
    const teamData = this.getTeamUsageRatio(startDate, endDate);
    const totalUsage = teamData.reduce((sum, t) => sum + t.usage, 0);

    return teamData
      .filter(t => t.teamName !== '/')
      .map(t => ({
        teamName: t.teamName,
        usage: t.usage,
        ratio: totalUsage > 0 ? Math.round((t.usage / totalUsage) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.usage - a.usage);
  },

  // 清除所有数据（重置）
  clearAll() {
    localStorage.removeItem(STORAGE_KEYS.DEVICES);
    localStorage.removeItem(STORAGE_KEYS.READINGS);
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.PROFILES);
    initializeMockData();
  }
};
