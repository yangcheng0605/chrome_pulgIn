# Chrome Extension 旧架构基线

2026-11-27。扩展以 `fe669b6` 工作区为准，包含已有的区域选择、外呼 `orderId` 清理及 manifest 2.7.3.3 改动。新版 iframe 对照 `saas-frontend` 的 `68d924ca9` 工作区。

## 浏览器取样与证据范围

用 Chrome 158.0.8127.89 的隔离配置实际加载生产构建。验证了选项页、独立 popup、后台 Worker、网页注入的 Content Script 及目标网页的原生 `message` 监听。构建包含所需的 HTML、Worker、Content Script、CSS、分包、图标、音频和三套 `_locales`。manifest 无最低 Chrome 版本。窗口参数和实际外框为 350 × 550，无头模式的自动化视口由工具设为 800 × 600，桌面工作区可用高度和较旧 Chrome 仍待测。

- 浏览器样本用合成消息从 popup 注入原有 Worker 入口，经过真实的后台、目标标签页 Content Script 和客户页。设置域名片段 `/crm`，先激活 A 匹配页再激活 B 普通页。A 按注入顺序共收到 11 条业务消息，每条一次，B 收到 0 条业务消息。关闭 popup 后 B 收到一次 `{type:"extensionClose"}`，A 收到 0 条。最小化和失焦未发送关闭回调。浮动入口可重新打开 popup。
- 从 popup 注入合成的 `openUserCMR`，实际打开的 Chrome 标签页依次命中选项地址、来电地址、IVR 地址各一次。关闭开关时打开零次。样例 `?test={{callerNumber}}&missing={{undefinedValue}}` 产生 `?test=%2B1%202025550100&missing=`。
- 客户页的合成 `login` 外层请求得到立即回执 `{test:"Received"}`。这个回执发自 Content Script，收到时还没有账号登录结果。
- 仓库提供的客户集成参考为 README 中的网页脚本。此处用同样的指令包装和真实网页接收器重跑。待提供客户私有页面、区域测试账号、已登记回跳的 SSO 企业、测试坐席和号码后，可用同一个脚本采集生产侧时序。表中 SIP/ASM 条件与通话载荷来自静态代码，浏览器合成样本验证桥接保真和接收次数。

## 客户入站指令

| 操作 | 网页包装及旧处理 |
| --- | --- |
| 网页账号登录 | `{type:"login",message:{type:"init",content:{email,password,service,loginMethod:0}}}`。Content Script 写入 `fullDomain`，Worker 打开或聚焦窗口并给登录页发送 `BackToPop_Login`。已有 token 时进入工作台。表单以设备类型 `Browser Extension` 与稳定的 `devicesUuid` 发登录请求。 |
| 网页 SSO | 同一包装，`loginMethod:1`。转到 SSO 企业域页，另开授权窗口。基线 Worker 使用 URL 含 `iframe_redirect` 识别回跳，再通知 popup 并关闭回跳标签页。 |
| 网页外呼 | `{type:"callOut",message:{type:"callOut",content:{caller,callee,countryCode,orderId,params}}}`。网页识号和右键菜单也走 Worker。显式码拼接 `countryCode + callee`。缺码时识别完整号码，未识别则取默认码。带 `origincallee/newcallee/isExtended` 投递 popup。旧工作台可暂存一条待注册外呼，注册事件先报告 `dialStatus:4` 再尝试拨号。 |
| 网页挂断 | `{type:"hangupConfig",content:{callId,hangupType}}` 原对象转发，`1` 普通挂断，`2` 满意度挂断。当前通话状态为 0/1/2 且 ID 一致时交由通话组件。未通话报告 `customizedHangupCode:1`，有通话但 ID 缺失/不符报告 `2`。成功分支等实际通话阶段回调。 |

## 客户出站回调

popup 一般发 `{active:"toWebMessage",messageType,message}`。后台对 `messageType` 过滤后选择一个目标标签页，Content Script 再按其白名单用 `window.postMessage(data.message, "*")` 发给该网页。业务消息有域名标记且存在上次匹配页时走该匹配页，否则走 `pageInfo`。切换页和页面加载可更新 `pageInfo`。同一次转发至多选择一个标签页，SDK 或 ASM 多次产生事件时可能收到多条。

| 网页实际包装 | 触发、字段和相对顺序 |
| --- | --- |
| `{nxlinkType:"login",content:{email,sipNum,groupNo,numbers}}` | 有坐席时先 CC 取参、连接 ASM、初始化显号，`numbers` 为逗号分隔字符串。然后依次发 `login`、`agentExists:1` 并调用 SDK 注册。 |
| `{nxlinkType:"agentExists",content:{code}}` | 有坐席为 1。取参返回 407/408/409 时为 2，随后发送 `{nxlinkType:"loginstatus"}`，后者无 `content`。411 的其他设备分支走旧页面的占用处理。 |
| `{nxlinkType:"dialStatus",content:{code}}` | SDK 注册成功 4、WSS 断开 3、指定注册失败 -1，另有话机未就绪时请求拨号 6。注册成功发 4 后尝试处理待拨号码。 |
| `{nxlinkType:"dialStatus",content:{code,callId,orderId,direction,caller,callee,params,callStartTimestamp,other,…}}` | 外呼 `placeCallOK` 发 0，`direction:1`。呼入发 1，`callId` 源自 `lastCcCallId`，`params:""`，另带 `desensitization:0/1`。接通发 2，增加 `callConnectedTimestamp`。实际挂断发 5，保留接通时间字段并加 `callHangUpTimestamp`。呼入码 1 和后续阶段的 ID 来源应实测对照。 |
| `{nxlinkType:"agentStatus",content:{code}}` | ASM 坐席状态、通话与整理状态等各自可产生回调。2 表示相关忙碌/整理状态。通话阶段和坐席状态由不同异步事件驱动。 |
| `{nxlinkType:"customizedHangupCode",content:{code:1或2}}` | 网页挂断验证失败时由旧工作台发出。 |
| `{nxlinkType:"logout"}`、`{nxlinkType:"tokenInvalid"}` | 主动退出由服务成功/会话已结束响应触发，清 token、退出 SDK/ASM，然后通知客户页。工作台的部分失效路径只在 `msgSb == 1` 时发送 `tokenInvalid`。 |
| `{type:"extensionClose"}` | 后台监听窗口移除，直接发送给 `pageInfo`。业务回调的域名优先规则不用于此消息。旧代码在检查被关闭窗口 ID 之前发送，关闭普通窗口也可能误报。实际关闭保留 token 供重开时恢复。 |

## 呼入变量与待现场核对

旧 popup 先求默认 `callId/callerNumber/calleeNumber/sipNumber/agentAccount/ivrWebCallbackUrl`。覆盖顺序从低到高为 context 的 `flow/inner/sys`、默认值、CC 活动数据、SIP 的 `X-NX-Params`。缺来电地址且带 `CampaignID` 时再查活动补 URL。后台按选项开关和 `drUrl → url → ivrWebCallbackUrl`，按字符串值 URL 编码，缺失或假值填空。弹屏发送和 `dialStatus:1` 由异步请求推动，需记录实际到达顺序。

真实验收还需要覆盖邮箱、手机号、网页登录、有/无坐席、设备冲突、SIP/ASM 注册及断线、显式/缺省国家码、脱敏、呼出与另一端挂断、两种网页挂断、真实呼入及变量、旧账号退出/重开、Chrome Worker 休眠。若需要印尼或测试区域，还需验证 `nxlink.ai` 域名权限、区域 SSO 回跳登记和区域接口实际回包。

## 重跑

1. 用未打包 Chrome 扩展加载 `npm run build` 的产物，在此目录运行 `python3 -m http.server 8765`。
2. 打开 `/fixtures/customer.html?page=A` 和 `/fixtures/customer.html?page=B`，用隔离测试账号、号码和 CRM 地址。页面记录标签身份、相对时间、顺序及原始消息。复测域名优先可分别用 `127.0.0.1` 与 `localhost`，先激活匹配标签页，再切到另一个标签页。
3. 自动化样本用 Node 22+、临时安装的 `puppeteer-core` 和可通过 CDP 安装未打包扩展的 Chrome。运行 `PUPPETEER_CORE=/path/to/puppeteer-core node docs/extension/fixtures/smoke.cjs /path/to/baseline/dist --baseline`。测试使用临时浏览器配置和回环 fixture，阻止外部域名解析。已执行的自动化收发均使用合成数据。

## 登录分流回归

新版产物沿用本页的回环客户页。将命令中的 `--baseline` 替换为 `--login`，可运行带合成 HTTP 响应的登录分流回归。

| 路径 | 验证方式 |
| --- | --- |
| 网页普通登录、邮箱、手机号 | Chrome 驱动客户页或旧版邮箱表单。旧版界面隐藏手机号及区号控件，浏览器用例通过原组件提交路径验证手机号请求。核对登录请求、`Browser Extension` 设备类型、稳定设备 ID，以及旧账号和 Omni 账号分别进入对应工作台。 |
| 鉴权与挂载顺序 | 暂停 `PUT /user/is_login`，检查 CC 注册请求为零。放行后仅旧账号发 CC 请求，Omni 账号进入独立入口。使用平台确认的身份和区域恢复，URL 不包含 token。网络错误显示重试，失效返回清理 token 并通知客户页。 |
| 网页启动外呼、挂断 | 在恢复旧身份时发布合成外呼，校验完成前投递零次，放行后向旧工作台投递一次，包含原始号、拼接号及透传字段。挂断请求经真实链路返回 `customizedHangupCode:1`。 |
| SSO 区域和回跳 | 以 AMER 的旧 CC 账号样本验证授权 URL 和鉴权区域一致。未登记标签页访问同一个扩展回跳 URL 时没有建立会话。登记标签页的模拟回跳进入旧 CC，关闭授权窗口未触发 `extensionClose`。 |
| 失效 token 与有效网页 init 同时到达 | 在会话检查期间发送一次省略 `loginMethod` 的普通登录指令。收到失效响应后回到登录页处理该指令并进入 CC，旧会话及其待拨命令被清理。 |
| 身份、窗口和主动退出 | 切换身份后才返回的旧 CC 请求不会清掉新身份。实际关窗保留 token，重开验证后进入同一架构。主动退出清 token 并发出业务 `logout`，关窗重开回到登录页。 |

共享入口先校验身份，再把网页指令交给选中的工作台。在恢复已有旧 CC 会话时，待拨号码会交接给旧话机，等注册成功后拨出。旧 CC 不按 20 秒或来源文档是否仍在限制这次交接，也接受子 iframe 向顶层客户页面发来的网页指令。Omni 外呼继续按时效及来源文档校验。扩展工作台实际关闭时仍按原网页协议发送 `{type:"extensionClose"}`。

网页登录接受印尼站的 `service: 8` 和 `service: 3`，并将字符串 `loginMethod: "0"`、`"1"` 转成对应数字。网页外呼将数字 `callee` 转为字符串再沿用现有号码处理。在旧 CC 已有会话恢复期间收到的挂断指令，会在该会话就绪后交接。会话失效或切换身份时清除暂存指令。

不加模式参数的 Chrome 用例会额外模拟旧 CC SIP 和 ASM。已验证来源页面重载后的外呼交接、SIP 注册等待超过 20 秒后拨出、网页按 `callId` 挂断时发出 SIP `CANCEL` 并收到结束回调、iframe 发起的挂断指令、ASM 异常断开重连及 `4001` 不重试、带 `CampaignID` 的本地配置弹屏、旧账号关窗与持登录态重开。多标签页用例验证挂断校验回调优先发送给最近激活的域名匹配页，后台 Worker 重启后仍能找到该页，匹配页关闭后回到普通客户页。每次指令只向一个接收页发送一条回调。

Omni 此批提供已验证的身份入口和独立的鉴权退出请求。Omni 语音、SDK、Socket、数字会话、数字客户回调以及新版补码和弹屏变量映射将在对应后续阶段验证。真实服务仍需验证扩展身份下的架构标志、Google 授权和各区域的回跳登记、Chrome 版本及 Worker 休眠、真实 CC 与 Omni 坐席注册、呼入/呼出/挂断及实际客户接收时序。
