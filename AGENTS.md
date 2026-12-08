# Repository Release & Sync Rules

每次在本仓库完成功能新增、数值调整或 Bug 修复后，须同步完成以下步骤：

1. **更新 Markdown 文档**：更新 `README.md` 中的玩法说明与 `更新日志`（保持与代码事实一致）。
2. **完整构建与验证**：依次运行 `npm run typecheck`、`npm test` 与 `npm run build` 并确保全部通过。
   - 若在沙箱环境中因 `@cloudflare/vite-plugin` 写入系统 `XDG_CONFIG_HOME` 受限，运行 `npm test` 和 `npm run build` 时临时将 `XDG_CONFIG_HOME` 指向可写临时目录即可；切勿用空配置覆盖默认环境变量去执行 `wrangler deploy`。
3. **展示变更与命令**：在执行推送与部署前，先向用户展示本地 `git status --short` / `git diff --stat` 及待执行的 `git push` 与 `npx wrangler deploy` 命令。
4. **同步 GitHub**：提交变更并推送至 `origin main`（`git add -A; git commit -m "..."; git push origin main`）。
   - 若非交互式终端中默认 Git Credential Manager 返回 401/无法弹窗，可直接使用已登录的 `gh` 凭据助手推送：`git -c credential.helper= -c "credential.https://github.com.helper=!gh auth git-credential" push origin main`。
5. **部署到 Cloudflare**：在默认环境变量下运行 `npx wrangler deploy` 部署最新构建到 Cloudflare Workers（生产域名 `https://aigame.cheeself.com/`），并汇报提交 hash 与部署结果。
