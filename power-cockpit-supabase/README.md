---
AIGC:
    ContentProducer: Minimax Agent AI
    ContentPropagator: Minimax Agent AI
    Label: AIGC
    ProduceID: fbbc641c84e53fe0e9a2cce6a24ce989
    PropagateID: fbbc641c84e53fe0e9a2cce6a24ce989
    ReservedCode1: 3046022100b022a5083c9970dacc70afd6e7f1be5b1ecd1c34014b788c8b2e7dd99cad66f60221009a7c76170f7dd2a328d785f97f1c0b1616f98f0666b9f31649503fae5538990d
    ReservedCode2: 3044022009ad9217996ddd4ef7982f9639e8134882bb06f627de9e67365ede5e7e4d6288022064df5d04697d1b7f408bd488d127c20aecd11579d7d22253524f3ade9eb9fdb2
---

# 电能驾驶舱 - 工厂电力数据管理系统

一个基于 React + Supabase 的电能驾驶舱 Web 应用，用于管理工厂的电力数据。

## 功能特性

### 1. 用户认证
- 用户注册与登录
- 角色权限管理（管理员、抄表员、普通用户）

### 2. 数据录入
- 单条录入：选择设备，输入抄表读数
- 批量录入：一次性录入多台设备数据
- 数据校验：自动检查读数有效性
- 支持历史数据补录

### 3. 驾驶舱仪表盘
- 当月总耗电量及环比变化
- 日用电量趋势折线图
- 设备耗能占比饼图
- 设备能耗日对比图
- 用电排行榜
- 预估电费统计

### 4. 设备管理
- 设备增删改查
- Excel 导入/导出设备清单

## 技术栈

- **前端框架**: React 18 + TypeScript
- **路由**: React Router v6
- **样式**: Tailwind CSS
- **图表**: ECharts
- **后端**: Supabase (PostgreSQL + Auth)
- **Excel处理**: xlsx

## 快速开始

### 1. 配置 Supabase

1. 在 [Supabase](https://supabase.com) 创建新项目
2. 在 SQL Editor 中执行 `supabase-init.sql` 脚本
3. 获取项目的 URL 和 anon key

### 2. 配置环境变量

```bash
cd power-cockpit
cp .env.example .env.local
```

编辑 `.env.local` 文件，填入您的 Supabase 凭证：

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 3. 安装依赖

```bash
pnpm install
```

### 4. 启动开发服务器

```bash
pnpm dev
```

访问 http://localhost:5173

## 部署说明

### Vercel 部署

1. 在 Vercel 上导入项目
2. 设置环境变量：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. 部署

### 其他平台

构建生产版本：

```bash
pnpm build
```

将 `dist` 目录部署到任意静态托管服务。

## 使用说明

### 默认电价配置

系统使用以下默认电价：
- 峰时电价: 1.0 元/kWh
- 谷时电价: 0.3 元/kWh
- 平电价: 0.6 元/kWh
- 平均电价: 0.7 元/kWh

如需修改，请在 `src/lib/supabase.ts` 中更新 `DEFAULT_PRICE_CONFIG`。

### 用户角色

- **管理员**: 完整权限（设备管理、数据录入、数据查看）
- **抄表员**: 数据录入、数据查看
- **普通用户**: 仅数据查看

### 创建管理员

1. 注册一个新账号
2. 在 Supabase Dashboard 的 `user_profiles` 表中，将该用户的 `role` 字段更新为 `admin`

```sql
UPDATE user_profiles
SET role = 'admin'
WHERE username = 'your-username';
```

## 项目结构

```
src/
├── lib/
│   ├── supabase.ts      # Supabase 客户端配置
│   └── database.ts      # 数据库操作函数
├── pages/
│   ├── Login.tsx        # 登录页面
│   ├── Register.tsx     # 注册页面
│   ├── Dashboard.tsx    # 驾驶舱仪表盘
│   ├── DataEntry.tsx    # 数据录入页面
│   └── DeviceManagement.tsx  # 设备管理页面
├── components/
│   └── Layout.tsx       # 页面布局组件
└── App.tsx              # 应用入口
```

## License

MIT
