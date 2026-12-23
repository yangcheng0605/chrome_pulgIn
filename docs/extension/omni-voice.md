# Omni 语音接入

`/nxcc` 校验当前身份后，Omni 账号在扩展窗口内按新版 iframe 的顺序读取注册参数、连接 Omni Socket、启动打包后的 NxwCall。坐席能力和外呼选项取自 Omni。旧 CC 路径和 [旧架构基线](legacy-baseline.md) 继续用于回归。

## 网页外呼

- 网页识号、右键拨号及客户 `callOut` 使用同一扩展入口。普通号码在 Worker 中复用旧号码识别和默认国家码查询。对有国际前缀或已识别的完整号码保留实际拨号目标，对本地号补一次码。
- 网页点击或右键取得的数字号码按新版内部外呼隐私规则处理。若租户要求加密，使用新版 iframe 同一个隐私接口完成加密和显示号处理。客户传入的预处理号码由租户宿主外呼策略决定，密文保持原输入。
- Omni 提供技能组、路由、显号、可拨国家目录。选项按服务、租户和用户隔离。拨号沿用新版的技能组、路由和显号 SIP 头。网页 `orderId` 和 `params` 随本次请求传入 SDK。
- 网页通过 `nxlinkType: 'dialStatus'` 接收业务回调。SDK 报告接听中时，Omni 发送 `code: 2, connected: 0`，接通时间为 `null`。匹配当前通话的首个 Omni Socket `ACTIVE` 确认后，发送 `code: 2, connected: 1` 并记录接通时间。保持、取回及后续 `ACTIVE` 不重复回传首次接通。正常挂断和满意度挂断按当前通话 ID 校验，挂断回调沿用首次接通时间。
- Omni 接纳网页宿主的 `callOut` 后，于提交给话机前向发起指令的原网页文档回传 `{ nxlinkType: 'callAck', content: { manualCallUid } }`。该回执表示请求通过校验，通话进度继续由 `dialStatus` 通知。省略 `params` 或传空白字符串时不回执，无效 JSON 或缺少关联 ID 时回传空字符串。原请求准备或通话期间不会为重复请求再次拨号或回执。Chrome 隔离用例 `--host-call-ack` 覆盖参数、时序和文档路由。

## Omni Socket 握手

首次连接及每次断线重连都向当前区服请求一次性票据。取票请求使用 Authorization，Socket 握手通过子协议携带票据。临时取票失败沿用现有重连退避时间，401 和 403 进入会话失效流程。关闭工作台或切换登录身份会取消当前取票。

## 网页宿主语音开关

客户网页可发送 `{ type: 'userCustomConfig', content: { dialDisabled: true, callbackDisabled: true, offlineDisable: true } }`。当前网页文档的配置支持局部更新。语音开关接收布尔值，`false` 恢复对应功能。扩展维持未配置时可使用手动拨号和会话号码回拨的默认行为。

- `dialDisabled` 禁用手动拨号入口，打开的手动拨号盘也会关闭。
- `callbackDisabled` 禁用活跃和历史会话资料里的客户号码回拨，并取消尚在准备的号码回拨。客户模块的主动联系和 WhatsApp 通话走各自的入口规则。
- `offlineDisable` 更新当前话机的离线提示音设置，从下一次播放起生效。

宿主 `callOut`、创建预约回呼和拨打已分配的预约任务继续使用各自的校验。Chrome 用例 `--host-voice-config` 验证三个开关、配置来源及两种拨号限制开启时的预约回呼流程。

## 呼入弹屏

Omni 复用新版 iframe 的平台规则。当前坐席收到入站 `agent-status/RINGING`，事件启用 `screen_popup_enabled` 且提供有效的 `screen_popup_url` 时，扩展后台打开浏览器标签页。变量使用 Omni 事件及其 `context_id` 返回的数据，正常值经过 URL 编码，缺值保留占位符。后台按租户、坐席和语音事件标识去重。旧 CC 用户继续使用现有的扩展本地弹屏规则。新架构的活动、`CampaignID`、本地地址覆盖和 IVR 兜底兼容已延后评估。

## 验证

`node --test docs/extension/fixtures/voice.cjs` 运行号码与隐私模式、弹屏策略和语音生命周期测试。Chrome 回归用法见旧基线。向 Chrome 命令追加 `--voice` 可运行带合成 HTTP 和 SIP/Omni Socket 响应的语音用例，覆盖实际 SDK 注册和 INVITE、网页点击本地号、Omni 路由头以及平台弹屏、变量替换和去重。真实区服的注册和通话、SIP 音频链路、设备冲突、咨询／转接／合并、满意度和实际来电上下文需要对应的测试账号与号码验收。

Chrome 用例 `--host-dial-status` 使用模拟 SDK 接听事件和 Omni Socket 验证网页回调两阶段、通话归属、保持取回去重和挂断时间戳。

收到宿主挂断指令后，扩展等待 SDK 结束事件。8 秒内同一通话的重复请求会被忽略。超时后宿主可以重发，结束回调仍以 SDK 终态为准。`--host-dial-status` 覆盖超时后的显式重试，`--voice` 覆盖首次取票失败和断线取新票。
