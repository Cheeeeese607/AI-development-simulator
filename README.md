# 《AI模型开发物语》 (AI Model Dev Story)

一款 2D 像素风、致敬开罗模拟经营系列的 AI 公司经营与模型研发摸鱼网页游戏，基于 **React + TypeScript + HTML5 HiDPI Canvas** 构建，后端采用 **Cloudflare Workers + D1** 提供轻量云账号与存档托管。
目前已部署在https://aigame.cheeself.com/ 欢迎访问体验
---

## 核心玩法与特色

### 1. 像素主界面与沉浸式办公场景
- **动态视差像素主菜单**：3 层无缝循环平移的像素夜空科技都市与流动数据流背景，搭配像素风格 Logo 与一二级分层按钮菜单（登录 / 开始游戏 / 设置 / 退出）。
- **HiDPI 双画布像素办公室**：`480×270` 离屏纯像素渲染配合高分屏矢量文本层，员工工位、GPU 机柜、存储阵列、咖啡吧、白板与昼夜窗景细腻呈现，下班后员工步行至门口离场。
- **开罗式极简交互**：单行精简顶栏固定显示公司名、当前年月、时间与资金；左上角悬浮菜单集成 9 大模块与一键 **「开发模型」**、**「跳过夜晚」** 按钮；右上角实时研发面板支持移动端自动收起。

### 2. AI 模型全流程研发
- **选题立项与动态预算**：涵盖 **旗舰模型**、**垂直应用**、**前沿研究** 三大品类，支持多种架构（`Transformer`、`Diffusion`、`MoE`、`多模态`、`AI Agent`、`具身智能`）；投入预算随参研团队人数、数据集体量与超配算力动态结算。
- **团队协同与培养**：6 类职能（算法、数据、工程、产品、安全、运营）、多种性格癖好与开罗式团队组合技；支持 1 键指派读论文、参加顶会、内部分享或带薪摸鱼，并可自定义上下班考勤制度（`955` / `965` / `996` / `007` / 躺平）。
- **可视化研发与跑分仪式**：研发全程实时展示 `Train/Val Loss` 曲线、生成样本演进及 7 维模型属性（编程、艺术、AGI、知识、易用、安全、效率）的进度条成长与场景浮动 `+N` 飘字；训练完成后开启 7 项基准动态跑分并决定最终命名与发布策略。
- **A/B/C 三端商业化与生命周期**：模型按属性差异化收割政企科研（A 端）、企业 API（B 端）与个人订阅（C 端）流水；随市场新鲜度衰减，支持随时 **下架旧模型** 释放部署算力与存储容量。

### 3. 算力、存储、财务与全球年榜
- **算力与存储双约束**：研发项目与上线运行中的模型共同占用机房算力（TFLOPs）；数据集仓库与已发布模型占用存储容量（TB），可通过采购自建 GPU 机柜、存储阵列（NAS / NVMe / 数据湖）或租用云节点扩容。
- **月度发薪与预警**：采用 `12 月 × 30 天 = 360 天/年` 游戏历法，每月 30 日发出次日扣薪预警，每月 1 日统一扣除团队月薪。
- **每年 1 月 1 日全球榜单与颁奖**：第 2 年起每年元旦举办全球 AI 模型年度大赏，角逐年度最佳、编程、创意艺术、AGI 推理、可信安全与开源效率 6 大奖项及现金/声望奖励。

### 4. 纯前端运算与云存档兼容
- **省流量本地演算**：所有模拟推演、训练与榜单结算均在前端完成；60 秒自动存档仅写入浏览器 `localStorage`，仅在登录或手动点击云同步/读档时触发 Cloudflare Workers / D1 请求。
- **向后兼容存档迁移**：内建版本化存档校验与自动迁移链（`v1 → v2 → v3`），自动补全旧存档硬件存储、上线算力与在研属性字段。

---

## 技术栈

- **前端**：React 19、TypeScript、Vite 7、Tailwind CSS v4、HTML5 Canvas（HiDPI + `imageSmoothingEnabled = false`）、Web Audio 8-bit 合成音效
- **后端与托管**：Cloudflare Workers（`@cloudflare/vite-plugin`）、Cloudflare D1（SQLite）
- **测试**：Vitest

---

## 项目结构

```text
├── migrations/              # Cloudflare D1 数据库迁移脚本
├── public/                  # 静态资源（像素 Logo 等）
├── src/
│   ├── api/                 # 前端 API 请求封装
│   ├── canvas/              # 像素办公室、角色头像与循环视差背景画布
│   ├── components/          # 顶栏、悬浮菜单、各类系统弹窗与像素 SVG 图标库
│   ├── game/                # 纯前端模拟引擎、经济公式、目录数据、随机事件与存档迁移
│   ├── tests/               # Vitest 引擎与存档迁移单元测试
│   └── worker/              # Cloudflare Worker API 路由（会话鉴权与云存档 CRUD）
├── index.html
├── vite.config.ts
└── wrangler.jsonc
```

---

## 本地开发与测试

```bash
# 1. 安装依赖
npm install

# 2. 初始化本地 D1 数据库表结构
npm run db:migrate:local

# 3. 启动本地开发服务器
npm run dev

# 4. 运行类型检查、单元测试与生产构建
npm run typecheck
npm run test
npm run build
```

---

## Cloudflare 部署指南

1. **创建并绑定 D1 数据库**
   在 `wrangler.jsonc` 中填入你自己的 D1 `database_name`、`database_id` 及自定义域名配置，并执行远程表结构迁移：
   ```bash
   npx wrangler d1 migrations apply <your-d1-database-name> --remote
   ```

2. **配置登录密钥（可选，通过 Cloudflare Secrets 托管，切勿写入代码仓库）**
   若需启用 Google OAuth 2.0 登录，请提前在 Google Cloud Console 配置授权回调地址 `https://<your-domain>/api/auth/google/callback`，再通过 `wrangler secret` 安全注入环境变量：
   ```bash
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```

3. **构建并部署**
   ```bash
   npm run build
   npx wrangler deploy
   ```
