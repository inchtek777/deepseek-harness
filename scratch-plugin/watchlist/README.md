# dsh-watchlist（自选股）

为 DeepSeek Harness Web 增加左侧“自选股”菜单，统一管理股票、指数与基金行情。页面形态参考乌龟量化自选页：分类标签、搜索添加、行情表格、涨跌配色与自动刷新。

这是一个 **out-of-tree bundle 插件**，位于 `scratch-plugin/watchlist/`，不修改 `packages/`、`apps/` 中的任何官方代码。升级官方源码时只需正常合并，插件通过官方插槽与服务接入：

- 左侧菜单与页面：`sidebar.panellist`、`main`、`sidebar.panellist.trailing`
- 行情与搜索：Host 侧 `webServer` 同源路由，避免浏览器 CORS 与供应商 Referer 限制
- 页面参数：`webserver/index-inject` 注入 `__DSH_WATCHLIST__`，路由前缀和刷新频率由配置决定
- 服务端存储：插件自有 SQLite 文件保存自选列表与 15 年日线，不进入模型上下文

## 功能

- 左侧固定入口“自选股”，行尾显示自选数量；可取消固定进入 “More” 菜单。
- 主面板全宽布局，行情表数值列右对齐并随窗口收放。
- 股票 / 指数 / 基金分类标签，支持全部与按类查看。
- 搜索代码、名称或拼音首字母，回车或点击添加；重复项会被拒绝。
- 行情表：名称/代码、最新价、涨跌幅、涨跌额、PE、扣非PE、PB、PE分位、ROE、总市值、流通市值、今年涨幅、类型与查看操作；A 股红涨绿跌。
- 每行“查看”按钮打开日K蜡烛图弹窗，默认近1年，可切换近1月、近3月、近6月、今年以来、近1年、近2年、3年、5年、10年。
- 估值指标仅对股票展示；指数与基金保留行情和今年涨幅，估值字段显示 `—`。
- 自选列表与日线保存在服务端 SQLite；新增证券自动回填 15 年日线，日线条数不再占用表格列。
- 每个交易日 16:30（Asia/Shanghai）自动刷新日线；服务重启后补齐错过的更新。
- 行情源可配置：默认腾讯公开行情，可切换东方财富 JSON 格式。
- 自动刷新（默认 15 秒，可配置），页面隐藏时暂停；手动刷新按钮。
- 空状态提供沪深股票、指数、ETF 的快捷添加。
- 中英文文案随界面语言切换；深色/浅色与窄屏适配使用官方设计变量。

## 安装

```sh
# 1. 初始化一个 Web profile（已存在则跳过）
pnpm dsh --profile finance --from-default-profile web --dump-config > /dev/null

# 2. 安装本插件 bundle
pnpm dsh plugin --profile finance add ./scratch-plugin/watchlist

# 3. 启动（服务器监听 10.48.1.166:3081）
pnpm dsh finance --host 10.48.1.166 --trusted-host 10.48.1.166 \
  --public-url http://10.48.1.166:3081 --port 3081 --no-open
```

浏览器打开启动日志打印的带 token 地址即可。插件行由 `cordis.patch.yml` 插入；设置与数据都不依赖命令行 `--patch` 覆盖层。

仅本机调试时可把三项地址换回 `127.0.0.1` 并加 `--port 3081`；CLI 不接受 `0.0.0.0`。

## 配置

`cordis.patch.yml` 的 `watchlist` 行：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `routeBase` | `/plugins/watchlist` | 浏览器行情/搜索路由前缀，必须是绝对路径且不带尾部 `/` |
| `quoteFormat` | `tencent` | 行情响应格式：`tencent`（`v_代码="…";` 文本）或 `eastmoney`（`data.diff` JSON） |
| `quoteUrl` | 随 `quoteFormat` | 行情接口；省略时 `tencent` 用 `https://qt.gtimg.cn/`，`eastmoney` 用 `https://push2.eastmoney.com/api/qt/ulist.np/get` |
| `searchUrl` | `https://searchapi.eastmoney.com/api/suggest/get` | 证券搜索接口；需兼容 `input`、`type`、`token`、`count` 参数 |
| `searchToken` | 公开搜索 token | 搜索接口参数；生产环境请替换为授权服务 |
| `timeoutMs` | `8000` | 上游请求超时，1000–60000 |
| `cacheTtlMs` | `5000` | 上游响应缓存时长，0–60000 |
| `refreshMs` | `15000` | 页面自动刷新间隔，5000–300000 |
| `databasePath` | `$DSH_HOME/watchlist/watchlist.sqlite` | 自选列表与日线 SQLite 文件；目录自动创建 |
| `historyUrl` | `https://q.stock.sohu.com/hisHq` | 日线接口，按日期窗口一次返回全区间搜狐 JSON（GBK） |
| `historyYears` | `15` | 新增证券回填的年数，1–30 |
| `historyTimeoutMs` | `15000` | 单次日线请求超时，1000–60000 |
| `historyRetries` | `2` | 日线请求遇到 408/429/5xx 或网络错误时的重试次数，0–5 |
| `fundamentalsUrl` | `https://datacenter-web.eastmoney.com/api/data/v1/get` | 东方财富财务指标接口；用于扣非净利润、ROE、BPS 与股本 |
| `fundamentalsTimeoutMs` | `10000` | 单次财务指标请求超时，1000–60000 |
| `fundamentalsCacheTtlMs` | `21600000` | 财务报告缓存时长，0–86400000（默认 6 小时） |
| `fundamentalsRetries` | `1` | 财务指标请求遇到 408/429/5xx 或网络错误时的重试次数，0–5 |
| `metricsRefreshMs` | `300000` | 浏览器估值指标刷新间隔，60000–3600000 |
| `updateTime` | `16:30` | 交易日刷新时间，`HH:MM` |
| `timeZone` | `Asia/Shanghai` | 刷新时间与交易日使用的 IANA 时区 |

默认行情端点使用腾讯公开行情（`qt.gtimg.cn`，覆盖沪深股票、指数、ETF 与港股）；切换为东方财富只需设置 `quoteFormat: eastmoney`，可额外覆盖场外基金。搜索与财务指标统一走东方财富公开接口。这些公开端点都仅适合演示与内部试用；正式投研平台应替换为有授权的行情、搜索与财务数据源，或保留同样的响应格式并让 `quoteUrl` / `searchUrl` / `fundamentalsUrl` 指向内部网关。

改为 profile 用户层配置时，编辑 `$DSH_HOME/profiles/finance/cordis.patch.yml`，以 `id: watchlist` 覆盖同一行并重述需要保留的字段。

## 数据与边界

- 自选列表、日线与刷新时间戳保存在 `databasePath` 指向的 SQLite 文件；浏览器不保存自选数据，换浏览器或清空缓存后仍可恢复。
- 新增证券时在后台回填 `historyYears` 年日线；同一证券的并发回填合并为一次。每次刷新后删除窗口外的旧日线，数据库始终只保留最近 `historyYears` 年。删除证券会级联删除其日线。
- 日线默认来自搜狐历史行情，覆盖沪深股票、指数与 ETF；港股、场外基金、美股等没有对应日线的品种“查看”按钮置灰，弹窗提示没有可用日线，需要接入自有历史源。
- 日K弹窗读取本地 SQLite 的最近 5000 个交易日，长区间会自动聚合蜡烛，避免 10 年视图过密。
- PE、扣非PE、PB、ROE、总市值与流通市值按东方财富财务报告和最新行情计算；PE 分位使用本地 15 年日线收盘价与财务报告 TTM EPS 估算，负 PE 不参与分位。拆股、增发或财务重述可能影响历史可比性。
- 定时器只在周一至周五的 `updateTime` 触发；交易所节假日没有新日线，刷新会正常结束且不写入空数据。
- 服务在 16:30 之后重启时，启动约 3 秒后补齐错过的刷新；16:30 前重启不会写入当天未收盘的日线。
- 行情请求由 Host 发起，接口凭据与供应商地址不会下发到浏览器。
- 该页面只展示行情，不提供交易、下单或投资建议；行情可能延迟或有误，投资决策需自行核实。

插件提供的同源接口：`GET/POST/DELETE /plugins/watchlist/items`、`GET /plugins/watchlist/history?secid=&days=`、`POST /plugins/watchlist/refresh`、`GET /plugins/watchlist/quotes`、`GET /plugins/watchlist/metrics?secids=`、`GET /plugins/watchlist/search`。所有接口沿用 DSH Web 的登录态。

## 开发

```sh
cd scratch-plugin/watchlist
pnpm install --ignore-workspace --lockfile-only
cd ../..
node --import tsx/esm --test scratch-plugin/watchlist/test/*.test.ts
./node_modules/.bin/tsc -p scratch-plugin/watchlist/tsconfig.json
```

`client.js` 是手写的模块加载器 bundle（无构建步骤）；`src/index.ts` 是 Host 半边。修改后重启 `dsh` 或使用 `pnpm run dev:web` 的客户端热更新。
