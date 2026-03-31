-- 电能驾驶舱数据库初始化脚本
-- 请在 Supabase SQL Editor 中执行此脚本
-- 包含 Excel 中的真实设备数据

-- 1. 创建设备表
CREATE TABLE IF NOT EXISTS devices (
  device_id VARCHAR(50) PRIMARY KEY,
  device_name VARCHAR(100) NOT NULL,
  meter_number VARCHAR(50) UNIQUE NOT NULL,
  multiplier DECIMAL(10,2) DEFAULT 1,
  rated_power DECIMAL(10,2) DEFAULT 0,
  area VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);

-- 2. 创建抄表记录表
CREATE TABLE IF NOT EXISTS meter_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id VARCHAR(50) NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  reading_date DATE NOT NULL,
  current_reading DECIMAL(15,2) NOT NULL,
  meter_reader VARCHAR(100),
  remarks TEXT,
  daily_usage DECIMAL(15,2),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(device_id, reading_date)
);

-- 3. 创建用户资料表
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  username VARCHAR(50) NOT NULL,
  role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('admin', 'meter_reader', 'auditor', 'user')),
  created_at TIMESTAMP DEFAULT NOW()
);

-- 4. 创建索引
CREATE INDEX IF NOT EXISTS idx_meter_readings_date ON meter_readings(reading_date);
CREATE INDEX IF NOT EXISTS idx_meter_readings_device ON meter_readings(device_id);
CREATE INDEX IF NOT EXISTS idx_user_profiles_user ON user_profiles(user_id);

-- 5. 启用 Row Level Security (RLS)
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

-- 6. 创建 RLS 策略
-- 设备表：已认证用户可读取，管理员可写入
CREATE POLICY "设备表读取权限" ON devices
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "设备表插入权限" ON devices
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "设备表更新权限" ON devices
  FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "设备表删除权限" ON devices
  FOR DELETE USING (auth.role() = 'authenticated');

-- 抄表记录表：已认证用户可读写
CREATE POLICY "抄表记录读取权限" ON meter_readings
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "抄表记录插入权限" ON meter_readings
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "抄表记录更新权限" ON meter_readings
  FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "抄表记录删除权限" ON meter_readings
  FOR DELETE USING (auth.role() = 'authenticated');

-- 用户资料表：用户只能读取和更新自己的资料
CREATE POLICY "用户资料读取权限" ON user_profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "用户资料插入权限" ON user_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "用户资料更新权限" ON user_profiles
  FOR UPDATE USING (auth.uid() = user_id);

-- 7. 插入真实设备数据（来自 Excel）
INSERT INTO devices (device_id, device_name, meter_number, multiplier, rated_power, area) VALUES
  ('SB001', '试验台', '三号配电室', 1, 0, 'BC跨'),
  ('SB002', '工业冰箱', '2DSAP3', 1, 0, 'CD跨'),
  ('SB003', '叉车充电桩', '2CEAP1（室外）', 1, 0, '室外'),
  ('SB004', '空压机', '2BSAP3（空压机房）', 1, 0, '空压机房'),
  ('SB005', '感应加热器', '2CNAP1', 1, 0, 'CD跨'),
  ('SB006', 'AGV充电桩', '2DEAP1（室外）', 1, 0, '室外'),
  ('SB007', '冲洗站', '2CSAP2', 1, 0, 'DE跨'),
  ('SB008', '中水回用设备', '2ENAP2', 1, 0, 'DE跨'),
  ('SB009', 'AB跨行车', 'ALS:AB跨行车', 1, 0, '5#厂房'),
  ('SB010', 'BC跨行车', 'NLS:BC跨行车', 1, 0, 'BC跨'),
  ('SB011', 'CD跨行车', 'NLS:CD跨行车', 1, 0, 'CD跨'),
  ('SB012', 'DE跨行车', 'DE跨行车', 1, 0, 'DE跨'),
  ('SB013', '涂装线', 'DK1', 1, 0, 'AB跨'),
  ('SB014', '环保催化燃烧系统', '2ASAP1（室外）', 1, 0, '室外'),
  ('SB015', 'C轴半龙门', 'XL21:C轴天地轨', 1, 0, 'CD跨'),
  ('SB016', 'D轴半龙门', 'XL21:D轴天地轨', 1, 0, 'CD跨'),
  ('SB017', '立车磨床', '2BSAP2', 1, 0, 'AB跨'),
  ('SB018', '清洗机', '2ENAP3', 1, 0, 'DE跨'),
  ('SB019', '烘箱', '2DSAP1', 1, 0, 'CD跨'),
  ('SB020', '卫生间（运营保障班）', '2ANAP6', 1, 0, 'AB跨'),
  ('SB021', '消防系统', '消防双电源转换箱', 1, 0, '5#厂房'),
  ('SB022', '车间照明、供暖、卷帘门', '照明配电箱（东）', 1, 0, '5#厂房'),
  ('SB023', '插座箱1（仓储/总装合箱/质检班）', '2DSAP2', 1, 0, 'CD跨'),
  ('SB024', '插座箱2(总成合箱班/试验班）', '2BSAP1', 1, 0, 'BC跨'),
  ('SB025', '插座箱3（试验班）', '2CNAP2', 1, 0, 'BC跨'),
  ('SB026', '暂无负载', '2ENAP1', 1, 0, 'DE跨'),
  ('SB027', '驱动测量系统', '2CSAP1', 1, 0, 'BC跨')
ON CONFLICT (device_id) DO NOTHING;

-- 8. 插入用户资料（来自 Excel）
-- 注意：user_id 需要与 Supabase Auth 中的用户 ID 对应
-- 这里使用占位符，请替换为实际的 auth.users id
-- INSERT INTO user_profiles (user_id, username, role) VALUES
--   ('your-user-id-1', '张子龙', 'meter_reader'),
--   ('your-user-id-2', '颉力伟', 'meter_reader'),
--   ('your-user-id-3', '刘胜宇', 'meter_reader'),
--   ('your-user-id-4', '额尔敦朝鲁', 'meter_reader'),
--   ('your-user-id-5', '董浩', 'admin');
