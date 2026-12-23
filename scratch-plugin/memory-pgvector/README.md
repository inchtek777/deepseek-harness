# dsh-memory-pgvector

基于 PostgreSQL + pgvector 的 DeepSeek Harness 个人记忆插件。一个插件实例对应一个租户；每次读写都绑定该租户与一个用户身份，身份由可信配置解析，模型无法通过工具参数扩大自己的作用域。

这是一个 out-of-tree 插件，位于 `scratch-plugin/memory-pgvector/`，不进入仓库的 workspace 包清单。上线前建议按 `docs/cookbook/adding-a-package.md` 迁入 `packages/` 并补齐测试与文档门禁。

## 前置条件

- PostgreSQL 15+，安装 pgvector 0.7+（`pgvector/pgvector:pg16` 镜像已内置）。
- 一个 OpenAI 兼容的 embeddings 接口，例如本地 Ollama 或任意云厂商。
- 运行 `dsh` 的 Node 版本满足仓库 `engines`（Node 24+）。

## 安装

```sh
cd scratch-plugin/memory-pgvector
pnpm --ignore-workspace install
cd ../..
```

本目录只安装 `pg` 驱动；`@deepseek-ai/*` 由仓库源码或运行中的 dsh 提供。把插件作为 bundle 安装进 profile（推荐，设置卡片可写）：

```sh
pnpm dsh plugin --profile memory add ./scratch-plugin/memory-pgvector
```

`dsh plugin` 会把目录链接进 profile，并应用包内的 `cordis.patch.yml` 层。之后用 `pnpm dsh web --profile memory` 启动。

## 数据库

自动建表（默认 `schemaAutoCreate: true`）会执行 `CREATE EXTENSION IF NOT EXISTS vector` 和建表/建索引，连接角色需要相应权限。

推荐的做法是用管理员执行一次 `schema.sql`，再用权限受限的应用角色运行插件：

```sh
psql "$MEMORY_DATABASE_URL" -f schema.sql
```

`schema.sql` 同时启用了 RLS。插件在每次操作的同一个事务里设置 `dsh.tenant_id` / `dsh.user_id`，因此漏写任一过滤条件也只会得到空结果，而不是跨租户数据。注意 `FORCE ROW LEVEL SECURITY` 也约束表 owner，迁移时要临时关闭 RLS 或显式设置这两个变量。

## 配置

bundle 层从环境变量读取连接信息：

```sh
export MEMORY_DATABASE_URL='postgres://dsh_app:secret@127.0.0.1:5432/dsh'
export DSH_TENANT_ID='acme'
export MEMORY_EMBEDDING_BASE_URL='http://127.0.0.1:11434/v1'
export MEMORY_EMBEDDING_MODEL='bge-m3'
pnpm dsh web --profile memory
```

| 字段 | 默认 | 说明 |
|---|---|---|
| `connectionString` | 必填 | PostgreSQL 连接串 |
| `tenantId` | 必填 | 写入每行的租户标识 |
| `userIdSource` | `anonymous` | `anonymous`、`account` 或 `fixed` |
| `userId` | — | `fixed` 时必填 |
| `table` | `dsh_memories` | 非 schema 限定的表名，只接受 `[a-z_][a-z0-9_]{0,62}` |
| `dimensions` | 必填 | 必须与 embedding 模型和 `vector(n)` 列一致 |
| `embedding.baseUrl` | 必填 | OpenAI 兼容 API 根地址，或完整的 `.../embeddings` |
| `embedding.model` | 必填 | 模型名 |
| `embedding.apiKey` / `apiKeyEnv` | — / `MEMORY_EMBEDDING_API_KEY` | API Key；本地 Ollama 可留空 |
| `autoRecallEnabled` | `true` | 首步自动召回 |
| `autoRecallLimit` | `3` | 每轮召回条数，1-20 |
| `autoRecallMinScore` | `0.55` | 自动召回的余弦下限 |
| `autoRecallMaxChars` | `2000` | 注入块字符预算 |
| `toolLimit` | `5` | `memory_search` 默认条数 |
| `toolMinScore` | `0.3` | `memory_search` 默认余弦下限 |
| `schemaAutoCreate` | `true` | 启动时建扩展/表/索引 |
| `hnswIndex` | `true` | 建 HNSW 余弦索引；维度超过 2000 时跳过 |
| `instructions` | `true` | 注册系统提示中的记忆使用说明 |

标为 volatile 的六个字段（`autoRecall*`、`toolLimit`、`toolMinScore`）可以在 Web 设置卡片里实时修改；其余字段下次加载时生效。

### 快速 overlay（设置只读）

不安装 bundle、直接用 `--patch` 预览时，复制 `cordis.yml` 并把 `<ABSOLUTE_PATH>` 换成仓库根目录的绝对路径：

```sh
pnpm dsh web --patch ./scratch-plugin/memory-pgvector/cordis.yml
```

命令行 overlay 优先于 profile 设置层，且该行配置由 overlay 拥有，因此这种启动方式下设置卡片可见但保存会被拒绝。需要可写设置时改用上面的 bundle 安装。

### Web 设置卡片

插件自带浏览器半边 `client.js`，不需要额外构建步骤。以 bundle 方式安装并启动 Web 后可在两处打开：

- **设置** 面板的侧栏出现「个人记忆」，编辑六个 volatile 字段。
- **插件** 页：当本插件作为已安装 bundle 列出时，`memory-pgvector` 行会出现 **配置** 入口，打开同一张卡片；未安装为 bundle 时卡片仍出现在设置面板。

卡片里的修改先暂存，点「保存」才写入 `$DSH_HOME/profiles/<profile>/cordis.patch.yml`；保存后下一轮对话或下一次工具调用读取新值，插件实例不会重载。数据库连接串、租户、用户身份与 embedding 配置不在卡片中，仍通过 profile 配置修改并重启生效。

浏览器半边按 `dsh.client` 声明挂到包名对应的 Loader 行。用上面的 `--patch` 方式启动时，行名是 `src/index.ts` 的绝对路径，客户端模块系统会向上找到插件的 `package.json`，因此同样能加载 `./client` 导出。

### Embedding 示例

- 本地 Ollama：`baseUrl: http://127.0.0.1:11434/v1`，`model: bge-m3`（1024 维），不需要 Key。
- 云端 OpenAI 兼容接口：填写 `baseUrl`、`model`，通过 `apiKeyEnv` 提供 Key；维度按模型调整。

`dimensions` 与模型输出不一致时，第一次调用会以 `MEMORY_EMBEDDING_DIMENSION_MISMATCH` 失败，不会写入错误向量。

## 身份与隔离

| `userIdSource` | 用户身份来源 | 适用场景 |
|---|---|---|
| `anonymous` | `$DSH_HOME/.anonymous-user-id` | 个人本机安装，默认 |
| `account` | 已登录的 DeepSeek 账号 ID（`ctx.deepseekAccount.getDeviceIdentity()`） | 已挂载 `dsh-deepseek-account` 的桌面/Web |
| `fixed` | 配置里的 `userId` | 宿主应用已完成鉴权，按用户生成 profile/patch |

隔离规则：

- `tenant_id` 只来自配置；`user_id` 只来自上面的解析器。两个值都不在工具参数里。
- 所有 SELECT/INSERT/DELETE 都同时过滤 `tenant_id` 和 `user_id`；`memory_forget` 只能删除本作用域的行。
- 每次操作先 `set_config('dsh.tenant_id'/'dsh.user_id', ..., true)`，配合 `schema.sql` 的 RLS 形成第二道防线。
- 表名来自配置且经过白名单校验，用户内容全部走参数绑定，不拼接 SQL。

多租户部署有两种方式：每个租户一个 `dsh` home/profile，配置各自的 `tenantId`；或者宿主应用在鉴权后为每个用户生成 `userIdSource: fixed` 的配置并共享同一个数据库。

## 工具

- `memory_save`：保存一条自包含的记忆，参数 `content`、可选 `tags`、`source`。返回 `id`。
- `memory_search`：按语义检索本用户记忆，参数 `query`、可选 `limit`、`minScore`。返回 `id`、`content`、`tags`、`score`、`createdAt`。
- `memory_forget`：按 `id` 删除本用户的一条记忆。

自动召回开启时，每轮第一步会把最近邻记忆作为一条带 `memory-pgvector` source 的 user 消息追加到 pre-step 决策中。它因此会写入会话日志，重放时可见；召回失败只记警告，不影响本轮对话。

## 验证

1. 启动后让模型“记住我的验证饮品是 lapsang-<随机后缀>”，确认调用 `memory_save`。
2. 新开会话问“我的验证饮品是什么？查一下记忆”，确认调用 `memory_search` 并返回该值。
3. 用另一个 `userId`（例如改 `DSH_TENANT_ID` 或 `fixed` 用户）重复查询，确认查不到。
4. 直接查库确认每行都带 `tenant_id` 和 `user_id`：

```sql
SELECT tenant_id, user_id, count(*) FROM dsh_memories GROUP BY 1, 2;
```

## 测试

在仓库根目录运行（先 `pnpm install`；`tsx` 让插件里的 `.ts` 和 `@deepseek-ai/*` 走仓库的解析路径）：

```sh
node --import tsx/esm --test scratch-plugin/memory-pgvector/test/*.test.ts
```

隔离集成测试需要可用的 pgvector（例如 `docker run -d -p 55432:5432 -e POSTGRES_PASSWORD=postgres pgvector/pgvector:pg16`），以及一个可创建角色/表的超级用户连接。应用角色的连接串由测试自行创建：

```sh
MEMORY_TEST_ADMIN_URL='postgres://postgres:postgres@127.0.0.1:55432/postgres' \
MEMORY_TEST_APP_URL='postgres://dsh_it_app:it-password@127.0.0.1:55432/postgres' \
node --import tsx/esm --test scratch-plugin/memory-pgvector/test/isolation.integration.test.ts
```

测试覆盖：配置默认值与 volatile 读取、Web 卡片的槽位注册与字段边界，以及跨用户检索不可见、跨用户删除被拒绝、RLS 在未设置作用域时返回 0 行、设置作用域后只返回本用户行。

## 限制

- 没有自动遗忘、去重、冲突消解或摘要；需要时用 `memory_forget` 或外部治理。
- 自动召回只取最近一轮用户输入的前 2000 字符做查询，长对话不会逐条检索。
- HNSW 过滤是在索引扫描后应用，极度偏斜的租户/用户分布下可能召回不足；数据量大时考虑 `hnsw.ef_search` 或按租户分区。
- 没有内置迁移工具；改 `dimensions` 或表结构需要自行迁移并同步配置。
- `anonymous` 身份是每个 harness home 一个，不是每个操作系统登录一个；多人共用一个 home 时应改用 `account` 或由宿主注入 `fixed` 用户。
