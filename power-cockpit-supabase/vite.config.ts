import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import sourceIdentifierPlugin from 'vite-plugin-source-identifier'

const isProd = process.env.BUILD_MODE === 'prod'

export default defineConfig({
  plugins: [
    react(),
    sourceIdentifierPlugin({
      enabled: !isProd,
      attributePrefix: 'data-matrix',
      includeProps: true,
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // 使用 esbuild 压缩（内置，无需安装 terser）
    minify: 'esbuild',
    // 代码分割优化
    rollupOptions: {
      output: {
        // 手动分包策略
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // React 核心库
            if (id.includes('react-dom') || id.includes('react/')) {
              return 'react-vendor';
            }
            // 图表库 - recharts 比较大，单独打包
            if (id.includes('recharts')) {
              return 'recharts';
            }
            // ECharts
            if (id.includes('echarts') || id.includes('zrender')) {
              return 'echarts';
            }
            // UI组件库
            if (id.includes('@radix-ui') || id.includes('vaul') || id.includes('cmdk')) {
              return 'ui-libs';
            }
            // 日期处理
            if (id.includes('date-fns')) {
              return 'date-fns';
            }
            // Excel处理
            if (id.includes('xlsx')) {
              return 'xlsx';
            }
            // 二维码
            if (id.includes('qrcode')) {
              return 'qrcode';
            }
            // Supabase
            if (id.includes('@supabase')) {
              return 'supabase';
            }
          }
        },
      },
    },
    chunkSizeWarningLimit: 600,
    // 分包
    cssCodeSplit: true,
    // 关闭空模块优化，避免破坏动态导入
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-router-dom'],
    },
  },
  // 开发服务器优化
  server: {
    port: 3000,
    // 启用 gzip 压缩
    compress: true,
  },
})
