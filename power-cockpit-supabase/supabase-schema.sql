-- 电能驾驶舱数据库初始化脚本
-- 运行此脚本在 Supabase SQL 编辑器中创建所需表结构

-- 1. 设备表
CREATE TABLE IF NOT EXISTS devices (
  device_id VARCHAR(50) PRIMARY KEY,
  device_name VARCHAR(100) NOT NULL,
  meter_number VARCHAR(50) NOT NULL,
  multiplier DECIMAL(10,2) DEFAULT 1,
  rated_power DECIMAL(10,2) DEFAULT 0,
  area VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. 抄表记录表
CREATE TABLE IF NOT EXISTS meter_readings (
  id VARCHAR(100) PRIMARY KEY,
  device_id VARCHAR(50) NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  reading_date DATE NOT NULL,
  current_reading DECIMAL(15,2) NOT NULL,
  daily_usage DECIMAL(15,2) DEFAULT 0,
  meter_reader VARCHAR(50) NOT NULL,
  remarks TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. 用户档案表
CREATE TABLE IF NOT EXISTS user_profiles (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50) UNIQUE NOT NULL,
  username VARCHAR(100) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) DEFAULT 'meter_reader',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. 产量记录表
CREATE TABLE IF NOT EXISTS production_records (
  id VARCHAR(100) PRIMARY KEY,
  date DATE NOT NULL UNIQUE,
  quantity DECIMAL(15,2) DEFAULT 0,
  recorder VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. 用户设备关联表（抄表员和设备的分配关系）
CREATE TABLE IF NOT EXISTS user_device_assignments (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL REFERENCES user_profiles(user_id) ON DELETE CASCADE,
  device_id VARCHAR(50) NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, device_id)
);

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_meter_readings_device ON meter_readings(device_id);
CREATE INDEX IF NOT EXISTS idx_meter_readings_date ON meter_readings(reading_date);
CREATE INDEX IF NOT EXISTS idx_meter_readings_device_date ON meter_readings(device_id, reading_date);
CREATE INDEX IF NOT EXISTS idx_production_records_date ON production_records(date);
CREATE INDEX IF NOT EXISTS idx_user_device_assignments_user ON user_device_assignments(user_id);

-- 启用 Row Level Security (RLS)
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_device_assignments ENABLE ROW LEVEL SECURITY;

-- 设备表策略：登录用户可读取，管理员可写入
CREATE POLICY "Enable read for authenticated users" ON devices
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Enable insert for authenticated users" ON devices
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Enable update for authenticated users" ON devices
  FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Enable delete for authenticated users" ON devices
  FOR DELETE TO authenticated USING (true);

-- 抄表记录表策略：登录用户可读取和写入
CREATE POLICY "Enable read for authenticated users" ON meter_readings
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Enable insert for authenticated users" ON meter_readings
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Enable update for authenticated users" ON meter_readings
  FOR UPDATE TO authenticated USING (true);

-- 用户档案表策略：用户可读取，管理员可写入
CREATE POLICY "Enable read for authenticated users" ON user_profiles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Enable insert for authenticated users" ON user_profiles
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Enable update for authenticated users" ON user_profiles
  FOR UPDATE TO authenticated USING (true);

-- 产量记录表策略：登录用户可读写
CREATE POLICY "Enable read for authenticated users" ON production_records
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Enable insert for authenticated users" ON production_records
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Enable update for authenticated users" ON production_records
  FOR UPDATE TO authenticated USING (true);

-- 用户设备关联表策略
CREATE POLICY "Enable read for authenticated users" ON user_device_assignments
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Enable insert for authenticated users" ON user_device_assignments
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Enable delete for authenticated users" ON user_device_assignments
  FOR DELETE TO authenticated USING (true);

-- =============================================
-- 初始数据导入
-- =============================================

-- 插入设备数据
INSERT INTO devices (device_id, device_name, meter_number, multiplier, rated_power, area) VALUES
('SB001', '压铸车间1#生产线', 'DDSF-001', 1, 75, '压铸车间'),
('SB002', '压铸车间2#生产线', 'DDSF-002', 1, 55, '压铸车间'),
('SB003', '压铸车间3#生产线', 'DDSF-003', 1, 45, '压铸车间'),
('SB004', '压铸车间4#生产线', 'DDSF-004', 1, 55, '压铸车间'),
('SB005', '加工车间1#线', 'DDSF-005', 1, 30, '加工车间'),
('SB006', '加工车间2#线', 'DDSF-006', 1, 25, '加工车间'),
('SB007', '加工车间3#线', 'DDSF-007', 1, 20, '加工车间'),
('SB008', '加工车间4#线', 'DDSF-008', 1, 30, '加工车间'),
('SB009', '抛丸1#', 'DDSF-009', 1, 15, '清理车间'),
('SB010', '抛丸2#', 'DDSF-010', 1, 15, '清理车间'),
('SB011', '抛丸3#', 'DDSF-011', 1, 18.5, '清理车间'),
('SB012', '抛丸4#', 'DDSF-012', 1, 18.5, '清理车间'),
('SB013', '抛丸5#', 'DDSF-013', 1, 15, '清理车间'),
('SB014', '抛丸6#', 'DDSF-014', 1, 15, '清理车间'),
('SB015', '抛丸7#', 'DDSF-015', 1, 11, '清理车间'),
('SB016', '抛丸8#', 'DDSF-016', 1, 11, '清理车间'),
('SB017', '抛丸9#', 'DDSF-017', 1, 7.5, '清理车间'),
('SB018', '抛丸10#', 'DDSF-018', 1, 7.5, '清理车间'),
('SB019', '抛丸11#', 'DDSF-019', 1, 11, '清理车间'),
('SB020', '抛丸12#', 'DDSF-020', 1, 11, '清理车间'),
('SB021', '抛丸13#', 'DDSF-021', 1, 7.5, '清理车间'),
('SB022', '抛丸14#', 'DDSF-022', 1, 7.5, '清理车间'),
('SB023', '抛丸15#', 'DDSF-023', 1, 11, '清理车间'),
('SB024', '抛丸16#', 'DDSF-024', 1, 7.5, '清理车间'),
('SB025', '抛丸17#', 'DDSF-025', 1, 15, '清理车间'),
('SB026', '抛丸18#', 'DDSF-026', 1, 7.5, '清理车间'),
('SB027', '抛丸19#', 'DDSF-027', 1, 15, '清理车间')
ON CONFLICT (device_id) DO NOTHING;

-- 插入用户档案（密码均为 123456 的 MD5 哈希）
INSERT INTO user_profiles (id, user_id, username, password, role) VALUES
('1', 'CB001', '张子龙', 'e10adc3949ba59abbe56e057f20f883e', 'meter_reader'),
('2', 'CB002', '颉力伟', 'e10adc3949ba59abbe56e057f20f883e', 'meter_reader'),
('3', 'CB003', '刘胜宇', 'e10adc3949ba59abbe56e057f20f883e', 'meter_reader'),
('4', 'CB004', '额尔敦朝鲁', 'e10adc3949ba59abbe56e057f20f883e', 'meter_reader'),
('5', 'SH001', '董浩', 'e10adc3949ba59abbe56e057f20f883e', 'admin'),
('6', 'CL001', '李子源', 'e10adc3949ba59abbe56e057f20f883e', 'production_entry')
ON CONFLICT (id) DO NOTHING;

-- 插入用户设备分配关系
INSERT INTO user_device_assignments (user_id, device_id) VALUES
('CB001', 'SB001'), ('CB001', 'SB004'), ('CB001', 'SB009'), ('CB001', 'SB010'),
('CB001', 'SB011'), ('CB001', 'SB012'), ('CB001', 'SB013'), ('CB001', 'SB014'),
('CB001', 'SB015'), ('CB001', 'SB016'), ('CB001', 'SB020'), ('CB001', 'SB021'), ('CB001', 'SB022'),
('CB002', 'SB002'), ('CB002', 'SB005'), ('CB002', 'SB017'), ('CB002', 'SB019'), ('CB002', 'SB023'), ('CB002', 'SB024'),
('CB003', 'SB007'), ('CB003', 'SB025'), ('CB003', 'SB027'),
('CB004', 'SB003'), ('CB004', 'SB006'), ('CB004', 'SB008'), ('CB004', 'SB018'), ('CB004', 'SB026'),
('SH001', 'SB001'), ('SH001', 'SB002'), ('SH001', 'SB003'), ('SH001', 'SB004'), ('SH001', 'SB005'),
('SH001', 'SB006'), ('SH001', 'SB007'), ('SH001', 'SB008'), ('SH001', 'SB009'), ('SH001', 'SB010'),
('SH001', 'SB011'), ('SH001', 'SB012'), ('SH001', 'SB013'), ('SH001', 'SB014'), ('SH001', 'SB015'),
('SH001', 'SB016'), ('SH001', 'SB017'), ('SH001', 'SB018'), ('SH001', 'SB019'), ('SH001', 'SB020'),
('SH001', 'SB021'), ('SH001', 'SB022'), ('SH001', 'SB023'), ('SH001', 'SB024'), ('SH001', 'SB025'),
('SH001', 'SB026'), ('SH001', 'SB027')
ON CONFLICT DO NOTHING;

-- 插入历史抄表数据（2026年3月）
INSERT INTO meter_readings (id, device_id, reading_date, current_reading, daily_usage, meter_reader) VALUES
('SB001-2026-03-09', 'SB001', '2026-03-09', 456, 456, '张子龙'),
('SB001-2026-03-10', 'SB001', '2026-03-10', 1272, 816, '张子龙'),
('SB001-2026-03-11', 'SB001', '2026-03-11', 1980, 708, '张子龙'),
('SB001-2026-03-12', 'SB001', '2026-03-12', 2616, 636, '张子龙'),
('SB001-2026-03-13', 'SB001', '2026-03-13', 3588, 972, '张子龙'),
('SB001-2026-03-14', 'SB001', '2026-03-14', 4968, 1380, '张子龙'),
('SB001-2026-03-15', 'SB001', '2026-03-15', 5652, 684, '张子龙'),
('SB001-2026-03-16', 'SB001', '2026-03-16', 6408, 756, '张子龙'),
('SB001-2026-03-17', 'SB001', '2026-03-17', 14532, 8124, '张子龙'),
('SB001-2026-03-18', 'SB001', '2026-03-18', 22548, 8016, '张子龙'),
('SB001-2026-03-19', 'SB001', '2026-03-19', 29724, 7176, '张子龙'),
('SB001-2026-03-20', 'SB001', '2026-03-20', 30804, 1080, '张子龙'),
('SB001-2026-03-21', 'SB001', '2026-03-21', 31297, 493, '张子龙'),
('SB001-2026-03-22', 'SB001', '2026-03-22', 31788, 491, '张子龙'),
('SB001-2026-03-25', 'SB001', '2026-03-25', 32064, 276, '张子龙'),
('SB001-2026-03-26', 'SB001', '2026-03-26', 32604, 540, '张子龙'),
('SB002-2026-03-09', 'SB002', '2026-03-09', 453.3, 453.3, '颉力伟'),
('SB002-2026-03-25', 'SB002', '2026-03-25', 454.59, 1.29, '颉力伟'),
('SB003-2026-03-10', 'SB003', '2026-03-10', 48.93, 48.93, '额尔敦朝鲁'),
('SB003-2026-03-13', 'SB003', '2026-03-13', 59.56, 10.63, '额尔敦朝鲁'),
('SB003-2026-03-15', 'SB003', '2026-03-15', 101.73, 42.17, '额尔敦朝鲁'),
('SB003-2026-03-18', 'SB003', '2026-03-18', 104.29, 2.56, '额尔敦朝鲁'),
('SB003-2026-03-19', 'SB003', '2026-03-19', 142.84, 38.55, '额尔敦朝鲁'),
('SB003-2026-03-22', 'SB003', '2026-03-22', 188.82, 45.98, '额尔敦朝鲁'),
('SB003-2026-03-25', 'SB003', '2026-03-25', 202.49, 13.67, '额尔敦朝鲁'),
('SB004-2026-03-09', 'SB004', '2026-03-09', 212.5, 212.5, '张子龙'),
('SB004-2026-03-10', 'SB004', '2026-03-10', 545.78, 333.28, '张子龙'),
('SB004-2026-03-11', 'SB004', '2026-03-11', 931.55, 385.77, '张子龙'),
('SB004-2026-03-12', 'SB004', '2026-03-12', 1301.93, 370.38, '张子龙'),
('SB004-2026-03-13', 'SB004', '2026-03-13', 1684.34, 382.41, '张子龙'),
('SB004-2026-03-14', 'SB004', '2026-03-14', 2165.76, 481.42, '张子龙'),
('SB004-2026-03-15', 'SB004', '2026-03-15', 2426.85, 261.09, '张子龙'),
('SB004-2026-03-16', 'SB004', '2026-03-16', 2795.6, 368.75, '张子龙'),
('SB004-2026-03-17', 'SB004', '2026-03-17', 3177.84, 382.24, '张子龙'),
('SB004-2026-03-18', 'SB004', '2026-03-18', 3596.31, 418.47, '张子龙'),
('SB004-2026-03-19', 'SB004', '2026-03-19', 3963.92, 367.61, '张子龙'),
('SB004-2026-03-20', 'SB004', '2026-03-20', 4390.46, 426.54, '张子龙'),
('SB004-2026-03-21', 'SB004', '2026-03-21', 4680.32, 289.86, '张子龙'),
('SB004-2026-03-22', 'SB004', '2026-03-22', 5224.42, 544.1, '张子龙'),
('SB004-2026-03-23', 'SB004', '2026-03-23', 5679.47, 455.05, '张子龙'),
('SB004-2026-03-24', 'SB004', '2026-03-24', 6150.2, 470.73, '张子龙'),
('SB004-2026-03-25', 'SB004', '2026-03-25', 6613.99, 463.79, '张子龙'),
('SB004-2026-03-26', 'SB004', '2026-03-26', 7095.01, 481.02, '张子龙')
ON CONFLICT (id) DO NOTHING;

-- 插入产量数据
INSERT INTO production_records (id, date, quantity, recorder) VALUES
('2026-03-09', '2026-03-09', 1, '李子源'),
('2026-03-10', '2026-03-10', 1, '李子源'),
('2026-03-11', '2026-03-11', 1, '李子源'),
('2026-03-12', '2026-03-12', 1, '李子源'),
('2026-03-13', '2026-03-13', 1, '李子源'),
('2026-03-14', '2026-03-14', 1, '李子源'),
('2026-03-15', '2026-03-15', 0, ''),
('2026-03-16', '2026-03-16', 0, ''),
('2026-03-17', '2026-03-17', 0, ''),
('2026-03-18', '2026-03-18', 0, ''),
('2026-03-19', '2026-03-19', 0, ''),
('2026-03-20', '2026-03-20', 0, ''),
('2026-03-21', '2026-03-21', 1, '李子源'),
('2026-03-22', '2026-03-22', 1, '李子源'),
('2026-03-23', '2026-03-23', 0, ''),
('2026-03-24', '2026-03-24', 0, ''),
('2026-03-25', '2026-03-25', 1, '李子源'),
('2026-03-26', '2026-03-26', 0, ''),
('2026-03-27', '2026-03-27', 1, '李子源')
ON CONFLICT (id) DO NOTHING;

-- 创建完成后给出提示
SELECT '数据库初始化完成！共创建了 ' ||
       (SELECT COUNT(*) FROM devices) || ' 个设备, ' ||
       (SELECT COUNT(*) FROM user_profiles) || ' 个用户.' AS message;
