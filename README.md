# 真假鉴定局

一个三关 AIGC 图片真假挑战。每次从内置真实照片图库随机抽取三张照片，使用阿里云百炼 `qwen-image-2.0` 生成同主题图片，待三组图片全部准备完成后开始挑战。

## 本地运行

需要 Node.js 20.19+ 或 Node.js 22.13+。

```powershell
npm install
Copy-Item .env.example .env.local
```

编辑 `.env.local`：

```dotenv
DASHSCOPE_API_KEY=你的北京地域百炼APIKey
```

然后启动：

```powershell
npm run dev
```

访问 <http://localhost:3000>。

## 百炼配置

- 本项目固定使用中国内地（北京）地域接口和 `qwen-image-2.0`。
- 北京地域与新加坡地域 API Key 不可混用。
- 每次领取题目会并行生成三张图片，每题只生成一张；请留意模型调用费用和账户限额。
- API Key 只由服务端读取，不会发送至浏览器。

## 扩展图库

1. 将真实照片放入 `public/gallery/`。
2. 在 `gallery/manifest.json` 添加唯一 `id`、以 `/gallery/` 开头的图片路径、完整英文或中文 `description`、来源页面和授权信息。
3. 在 `public/gallery/CREDITS.md` 添加署名。

图库至少需要三个有效条目。启动挑战时会校验重复 ID、空描述和缺失图片。

## 验证

```powershell
npm test
npm run test:e2e
npm run build
```

挑战状态保存在服务端内存中，默认 30 分钟过期；服务重启后未完成挑战会失效。首版不使用数据库，也不保存用户历史。

## 照片授权

内置照片来自 Unsplash，详细来源见 `public/gallery/CREDITS.md` 和 `gallery/manifest.json`。
