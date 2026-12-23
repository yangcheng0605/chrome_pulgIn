import { message } from 'ant-design-vue';
import i18n2 from "./i18n_config.js";
import { state } from "./state.js";
import { getAsmIpInfo } from "../api";
import { sessionHeaders } from '../session';
import { prepareLegacyAsmHandshake } from './legacyAsmHandshake.mjs';

const ticketRetryDelays = [0, 250, 1000, 2000];
let pendingConnection = null;
let resumeWhenOnline = null;

function clearOnlineRetry() {
    if (resumeWhenOnline) window.removeEventListener('online', resumeWhenOnline);
    resumeWhenOnline = null;
}

export async function connectWebSocket({ identity, sipNumber }, callback, isCurrentWorkbench) {
    if (state.socket || pendingConnection || !identity.token || !sipNumber || !isCurrentWorkbench()) return;
    clearOnlineRetry();
    const attempt = new AbortController();
    pendingConnection = attempt;
    const isCurrent = () => pendingConnection === attempt && isCurrentWorkbench();
    try {
        for (const delay of ticketRetryDelays) {
            if (delay) await new Promise(resolve => setTimeout(resolve, delay));
            if (!isCurrent()) return;
            let socket;
            try {
                const response = await getAsmIpInfo({ sipNumber });
                if (!isCurrent()) return;
                const asmIp = response.data?.code === 0 ? response.data.data?.asmIp || '' : '';
                state.saveAsmIp = asmIp;
                const { authorization: usertoken, ...headers } = sessionHeaders(identity);
                const handshake = await prepareLegacyAsmHandshake({
                    origin: identity.origin,
                    ticketPath: `${process.env.VUE_APP_BASE_CC_PREFIX}/api/fs/asm/ws/ticket`,
                    sipNumber, asmIp, headers: { ...headers, usertoken }, signal: attempt.signal,
                });
                if (!isCurrent()) return;
                socket = new WebSocket(handshake.url, handshake.protocols);
            } catch (error) {
                if (!isCurrent()) return;
                if (delay === 0) callback(2);
                if (!error.retryable) return;
                continue;
            }
            attachWebSocket(socket, { identity, sipNumber }, callback, isCurrentWorkbench);
            return;
        }
        if (isCurrent()) {
            resumeWhenOnline = () => {
                clearOnlineRetry();
                void connectWebSocket({ identity, sipNumber }, callback, isCurrentWorkbench);
            };
            window.addEventListener('online', resumeWhenOnline, { once: true });
        }
    } finally {
        if (pendingConnection === attempt) pendingConnection = null;
    }
}

function attachWebSocket(socket, endpoint, callback, isCurrentWorkbench) {
    state.socket = socket;
    state.routeLeave = false;
    let opened = false;
    const isCurrent = () => state.socket === socket && isCurrentWorkbench();

    socket.addEventListener('open', () => {
        if (!isCurrent()) return;
        opened = true;
        console.log('WebSocket connected');
        callback(1)
        // 建立连接
        state.socketInterval = setInterval(() => { //每隔30秒钟发送一次心跳，避免websocket连接因超时而自动断开
            const ping = { "eventType": 7 };
            if (isCurrent() && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(ping));
        }, 30000);
    });

    socket.addEventListener('message', (event) => {
        if (!isCurrent()) return;
        try {
            // 在这里处理接收到的消息，可以使用 Vue 的事件总线或其他方式进行通知
            const data = JSON.parse(event.data);
            console.log('Received message:', data);
            if (data.code == 0) {
                const res = data.data
                const status = res.status;
                const eventType = res.eventType

                if(eventType === 9) {//三方会议，被咨询坐席的通话状态变更
                    if(status === 4 || status === 36) {
                        if(res.agentName) {
                            message.warn(`${res.agentName} ${i18n2.global.t("sip_i.xxxHangupTip")}`)
                        }
                    }else if(res.eventData) {
                        const eventData = res.eventData;
                        if(eventData.customHangup && eventData.customHangup === 'true') {
                            message.warn(i18n2.global.t("sip_i.customHangupTip"))
                        }
                    }
                    return;
                }
                
                // 判断是否有话后整理,arrangement_ms--1:话后整理开始 2：话后整理结束 3：正常挂断
                switch (status) {
                    case 2:
                        state.msgDirection = res.direction
                        break;
                    case 3:
                        state.msgDirection = res.direction
                        break;
                    case 4:
                        state.arrangementMsg = 3
                        state.msgDirection = res.direction
                        break;
                    case 69:
                        state.arrangementMsg = 2
                        break;
                    case 36:
                        state.arrangementMsg = 1
                        break;
                    default:
                        break;
                }
                // 判断是否为业务状态
                const sipNxwcall = state.nxwcall
                const isNxwCallState5 = sipNxwcall ? sipNxwcall.state === 5 : false;

                // 处理状态类型为2的情况
                if (status && status != 69 && res.statusType === 2) {
                    state.getSipMessage = status;
                    if (res.modifiedBy && res.modifiedBy != null) {
                        let statusName = ""
                        state.dliarStatus.map(item => {
                            if (item.id == res.status) {
                                statusName = item.value
                            }
                        })
                        message.warning(i18n2.global.t('v5.modifyBy', { name: res.modifiedBy, statusNames: statusName }))
                    }
                }
                // // 处理状态类型为3的情况
                // else if (status && res.statusType === 3) {
                //     if (isNxwCallState5 || !sipNxwcall) {
                //         state.getCallStatus = status;
                //     }
                // }
                // // 处理状态类型为1的情况
                // else if (status && res.statusType === 1) {
                //     if (isNxwCallState5) {
                //         state.getCallStatus = status;
                //     }
                // }
                // 存储asmIP和asmPort
                if (res.asmIp || res.asmPort) {
                    state.asminfo = {
                        asmIp: res.asmIp,
                        asmPort: res.asmPort
                    }
                }
                // 任务状态已完成通知
                if(res.eventType && res.eventType == 3){
                    state.globalTips = false
                    const statusInfo = res.eventData
                    state.globalTips = true
                    state.globalTxt = `${statusInfo.taskName} ${i18n2.global.t('v5.completed')}`
                }
            } else {
                message.error(data.msg)
            }
        } catch (error) {
            console.log('jsonerr', error)
            message.error('Invalid JSON data');
        }
    });

    socket.addEventListener('error', () => {
        if (!isCurrent()) return;
        console.log('NXCC WebSocket error');
        callback(2)
        clearInterval(state.socketInterval);
    });

    socket.addEventListener('close', (err) => {
        if (!isCurrent()) return;
        console.log('WebSocket disconnected', err);
        callback(3)
        clearInterval(state.socketInterval);
        state.socket = null;
        // 在这里处理断开连接的逻辑，可以使用 Vue 的事件总线或其他方式进行通知
        if (err.code === 4001) { // 用户未登录
            message.error(i18n2.global.t('head.tokenExpired'));
        } else if (!state.routeLeave || err.code === 1006) {
            const onReconnect = code => {
                if (code === 1) state.reloadConnectStatus = true;
            };
            void connectWebSocket(endpoint, opened ? onReconnect : callback, isCurrentWorkbench);
        }
    });
}
// 发送状态消息
export function sendWebSocketMessage(message) {
    if (state.socket && state.socket.readyState === WebSocket.OPEN) {
        state.socket.send(JSON.stringify(message));
        console.log('Sent message:', message);
    }
}
// 手动关闭websoket
export function closeSocket(routeLeave) {
    clearOnlineRetry();
    const attempt = pendingConnection;
    pendingConnection = null;
    attempt?.abort();
    state.routeLeave = routeLeave;
    clearInterval(state.socketInterval);
    const socket = state.socket;
    state.socket = null;
    socket?.close();
}
