# 杰蕊想知道 · JerryWonder — 心理学影像与个人手记

### 🌐 [👉 点击直达在线网站：https://colorforme.github.io/](https://colorforme.github.io/)
*(备用子路径直达地址：[https://colorforme.github.io/jerrywonder-blog/](https://colorforme.github.io/jerrywonder-blog/))*

> **出品与运营主体**：成都杰蕊知奇文化科技有限公司 (`Chengdu JerryWonder Cultural Technology Co., Ltd.`)  
> **架构定位**：Huberman Lab 心理通讯与双栏阅读前后端逻辑 × 黑白点描粒子脑科学新媒体生成艺术

---

## 一、核心特性

1. **点描脑科学与空白处粒子流体交互（`public/js/art.js`）**
   - **全屏空白处交互画布**：10,800 枚曲面点云与 3,000 枚旋度噪波微粒，鼠标在页面空白处划过即激起银白细沙尾迹；移入阅读区自动收敛降噪。
   - **首页四模态舞台**：`点描脑皮层`（9,200 枚点描粒子勾勒双脑半球与脑回沟壑）、`格式塔脑环`、`字符脑图` 与 `▶ 6s片头` 原片播放。
   - **5 类脑科学程序化点描封面**：超声神经调控波、DTI 白质神经纤维束成像、格式塔知觉闭合环、双侧树突突触网络、EEG 脑电节律谱。
2. **全栈内容与订阅系统（`server.js` + `db/database.js`）**
   - 基于 Node.js 内置 `node:sqlite`，**零第三方 npm 依赖**，开箱即跑。
   - 支持多触点邮箱订阅去重、心理通讯按课题筛选/正倒序排序/分页、文章详情页自动提取 `H2` 悬浮跟随目录、可勾选核心要点、读者共鸣留言、`⌘K` 全局检索与 `/studio` 可视化创作后台。
3. **双模式运行（本地全栈 CMS + GitHub Pages 在线分享预览）**
   - 本地运行 `npm start` 拥有完整读写数据库与创作后台；
   - 运行 `npm run deploy:pages` 会自动导出不含任何隐私数据的静态快照并发布到 **GitHub Pages**（https://colorforme.github.io/jerrywonder-blog/），可直接把在线网址发给朋友或合作方随时查看。

---

## 二、在其他设备上拉取与本地运行

确保新电脑已安装 **Node.js v22.5+**（推荐 Node.js v24）：

```bash
# 1. 克隆仓库到新电脑
git clone https://github.com/colorforme/jerrywonder-blog.git
cd jerrywonder-blog

# 2. 直接启动全栈服务（无需 npm install，首次启动自动生成本地 SQLite 数据库）
npm start
```

启动后访问：
- **前台首页**：http://localhost:4321
- **创作后台**：http://localhost:4321/studio （本地默认口令：`jerry2026`）

---

## 三、日常修改与同步到 GitHub 流程

```bash
# 查看当前改动了哪些文件与具体行对比
git status
git diff

# 拉取其他设备推送的最新更改
git pull

# 提交本次修改并推送到 GitHub
git add .
git commit -m "简述本次更新内容，例如：新增第19期心理学视频与手记"
git push

# 一键更新对外分享的在线预览站（GitHub Pages）
npm run deploy:pages
```

> **隐私安全说明**：本地 `data/` 目录（存放真实读者订阅邮箱与后台自定义口令）已加入 `.gitignore`，永远不会被上传到公开仓库。若希望把本地新写的公开文章同步到种子库以便多设备共享，同步更新 `db/seed.js` 后 `git push` 即可。
