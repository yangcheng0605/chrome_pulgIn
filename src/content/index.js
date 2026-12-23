import { serializeAcknowledgement } from '../iframe/omni/bridge/acknowledgements.mjs';
import { parseAgentStatusCode } from '../iframe/omni/bridge/agentStatus.mjs';
import { defaultHostButton, updateHostButton } from '../iframe/omni/bridge/hostButton.mjs';
import { defaultHostVoiceConfig, updateHostVoiceConfig } from '../iframe/omni/bridge/hostConfig.mjs';

let audioActive = null
const currentDomain = window.location.hostname;
const targetDomain = 'nxcloud.com';
const protocol = window.location.protocol;
const domain = window.location.hostname;
const fullDomain = protocol + "//" + domain;
let callingBgUrl = '';
let hostVoiceConfig = defaultHostVoiceConfig;
let hostButton = defaultHostButton;
let hostButtonRevision;
let acknowledgementScope;
let hostCallDocumentKey;

function isOwnPageMessage(event) {
  return window === window.top && event.source === window && event.origin === location.origin;
}

function resolveOmniChatBackground(value) {
  if (typeof value === 'string' && value.trim()) {
    try {
      const url = new URL(value, document.baseURI);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch (_) { /* Use the default background. */ }
  }
  return '';
}

function updateOmniHostConfig(event) {
  if (!isOwnPageMessage(event)) return;
  const content = event.data.content;
  if (!content || typeof content !== 'object' || Array.isArray(content)) return;
  const voiceConfig = updateHostVoiceConfig(hostVoiceConfig, content);
  const background = Object.hasOwn(content, 'callingBgUrl') ? resolveOmniChatBackground(content.callingBgUrl) : callingBgUrl;
  if (voiceConfig === hostVoiceConfig && background === callingBgUrl) return;
  hostVoiceConfig = voiceConfig;
  callingBgUrl = background;
  void chrome.runtime.sendMessage({ active: 'omniHostAppearanceChanged' }).catch(() => {});
}

function updateOmniHostButton(event) {
  if (!isOwnPageMessage(event)) return;
  const next = updateHostButton(hostButton, event.data.content);
  if (next === hostButton) return;
  hostButton = next;
  // A different revision for every changed configuration also binds the click to this document.
  hostButtonRevision = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  void chrome.runtime.sendMessage({ active: 'omniHostAppearanceChanged' }).catch(() => {});
}

const CacheManager = {
  setStorage: (key, data) => {
    chrome.storage.local.set({ [key]: data });
  },
  getStorage: (key, callback) => {
    chrome.storage.local.get(key, (result) => {
      callback(result[key]);
    });
  },
  deleteStorage: (key) => {
    chrome.storage.local.remove(key);
  },
}
// 检测麦克风
// if (currentDomain.includes(targetDomain)) {
//   navigator.mediaDevices.getUserMedia({ audio: true })
//   .then(function(stream) {
//     audioActive = stream?.active
//     console.log("Microphone access granted");
//     chrome.runtime.sendMessage({ active: 'mediaDevices', status: true, fullDomain})
//   })
//   .catch(function(err) {
//       console.error("Microphone access denied", err);
//       chrome.runtime.sendMessage({ active: 'mediaDevices', status: false, fullDomain})
//   });
// } else {
// }

// 接收web页面事件 message
/* 
普通坐席登录  login
{
  type: 'init',
  content: {
      email：email，
    password： password，
      lang: "zh-CN",
      loginMethod：0
  }
}
谷歌 SSO登录消息协议  login
{
  type: 'init',
  content: {
      lang: "zh-CN",
      loginMethod：1
  }
}  
发起呼叫  callOut
{
  type: 'callOut',
  content: {
      caller: '',
    callee: "8524444",
    countryCode: "852",
    orderId: "66493f1afaa3",
      params： ""
  }
}
*/
window.addEventListener('message', function (event) {
  // console.log(event.data?.type||'web msg', event.data.message)
  switch (event.data && event.data.type) {
    case 'login':
      chrome.runtime.sendMessage({ active: 'webToBackground_Login', data: Object.assign( event.data.message || {},{fullDomain})})
      window.postMessage({test:'Received'}, '*');
      break;
    case 'callOut': {
      if (!event.data.message || typeof event.data.message !== 'object') break;
      const fromPage = event.source === window;
      if (fromPage && !hostCallDocumentKey) {
        hostCallDocumentKey = crypto.getRandomValues(new Uint32Array(4)).join('-');
      }
      chrome.runtime.sendMessage({ active: 'callOut', fromPage, hostCallDocumentKey: fromPage ? hostCallDocumentKey : undefined,
        data: Object.assign( event.data.message, {fullDomain})})
      break;
    }
    case 'userCustomConfig':
      updateOmniHostConfig(event);
      break;
    case 'userCustomButton':
      updateOmniHostButton(event);
      break;
    case 'loginOut':
    case 'toEmailLogin':
      if (isOwnPageMessage(event)) {
        const active = event.data.type === 'loginOut' ? 'omniHostLoginOut' : 'omniHostToEmailLogin';
        void chrome.runtime.sendMessage({ active }).catch(() => {});
      }
      break;
    case 'changeAgentStatus': {
      if (!isOwnPageMessage(event)) break;
      const content = event.data.content;
      if (!content || typeof content !== 'object' || Array.isArray(content)) break;
      const code = parseAgentStatusCode(content.code);
      if (code !== null) void chrome.runtime.sendMessage({ active: 'omniHostChangeAgentStatus', code }).catch(() => {});
      break;
    }
    case 'ackMessage': {
      if (!acknowledgementScope || !isOwnPageMessage(event)) break;
      const receipt = serializeAcknowledgement(event.data.content);
      if (receipt) void chrome.runtime.sendMessage({
        active: 'omniHostAcknowledgement', scope: acknowledgementScope, receipt,
      }).catch(() => {});
      break;
    }
    // 外部挂断
    case 'hangupConfig':
      chrome.runtime.sendMessage({ active: 'hangupConfig', fromPage: event.source === window,
        data: Object.assign(event.data, { fullDomain }) })
      break;
    // demo 呼入通信
    case 'webCallReceived':
      const message = { 
        nxlinkType: "dialStatus",
        content: { 
          code: 1,
          callId: "f35a75e0-c824-123d-e7b2-42010a34f811",
          orderId: "",
          direction: 0,
          caller: "xxx38531040",
          callee: "xxx38533333",
          params: "", 
          callStartTimestamp: 1722240676770,
          other: "",
          desensitization: 0 
        } 
      }
      window.postMessage(message, '*');
      break;
  }
})

// 保持消息监听通道
// chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
//   return true; 
// });
// 接受信息
chrome.runtime.onMessage.addListener(function (data, sender, sendResponse) {
  console.log('📍content Received：', data)
  if (data.active) {
    switch (data.active) {
      case 'getOmniHostAppearance':
        if (sender.id === chrome.runtime.id && !sender.tab) {
          const { show, buttonText, style, eventName } = hostButton;
          sendResponse({ backgroundUrl: callingBgUrl, voiceConfig: hostVoiceConfig, button: {
            show, buttonText, style, hasEvent: Boolean(eventName), revision: hostButtonRevision,
          } });
        }
        break;
      case 'clickOmniHostButton':
        if (sender.id === chrome.runtime.id && !sender.tab && hostButton.show && hostButton.eventName &&
            data.revision === hostButtonRevision) {
          window.postMessage({ type: hostButton.eventName }, location.origin);
          sendResponse(true);
        }
        break;
      case 'omniHostCallAck':
        if (sender.id === chrome.runtime.id && !sender.tab) {
          window.postMessage({ nxlinkType: 'callAck', content: data.content }, location.origin);
          sendResponse(true);
        }
        break;
      case 'checkStartupSource':
        sendResponse(data.hostCallDocumentKey === undefined || data.hostCallDocumentKey === hostCallDocumentKey);
        break;
      case 'greeting':
        sendResponse("");
        break;
      // 通知web应用
      case 'creatPop':
        creatSuspendBtn()
        sendResponse("");
        break;
      // 通知web应用
      case 'toWebMessage':
        switch (data && data.messageType) {
          case 'digitalConversation':
            window.postMessage(data.message, '*');
            sendResponse(true);
            break;
          case 'agentExists':
          case 'dialStatus':
          case 'agentStatus':
          case 'logout':
          case 'tokenInvalid':
          case 'loginstatus':
          case 'login':
          case 'extensionClose':
          case 'customizedHangupCode':
            if (data.messageType === 'dialStatus' && data.hostCallDocumentKey !== undefined &&
                (sender.id !== chrome.runtime.id || sender.tab || data.hostCallDocumentKey !== hostCallDocumentKey)) break;
            if (sender.id === chrome.runtime.id && !sender.tab && data.acknowledgementScope) {
              acknowledgementScope = data.acknowledgementScope;
            }
            window.postMessage(data.message, '*');
            break;
        }
    }
  } else {
    sendResponse({ message: '' });
  }
});
// 配置页功能
// 创建页面悬浮按钮 用来激活弹窗
CacheManager.getStorage('extendedOption',(result)=>{
  console.log(result)
  const { extendedConfig = {}, callConfig = {} } = result || {}
  const isFloatingBtn_Enabled = extendedConfig.isFloatingBtn || false;
  const isNumberMatch_Enabled = callConfig.isNumberMatch || false;
  if (isFloatingBtn_Enabled) {
    openFloatingBtn()
  }
  // 获取配置页数据 是否开启页面号码识别
  if (isNumberMatch_Enabled) {
    openNumberMatch()
  }
})
function openFloatingBtn(){
  function creatSuspendBtn() {
    const buttonContainer = document.createElement('div');
    buttonContainer.classList.add('NXL_floating_box');
    const buttonHTML = `
      <div class='NXL_floating_blank'></div>
      <div class='NXL_button_box'>
        <button class="NXL_floating_button">
          <svg width="30" height="30" viewBox="0 0 150 150" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="150" height="150" rx="75" fill="#0FD057"/>
            <path d="M69.5484 80.4541C62.5055 73.429 55.7824 65.2902 59.0047 62.0649C63.625 57.4536 67.6322 54.6104 59.4638 44.4399C51.2954 34.2694 45.8459 42.0824 41.3797 46.5486C36.2263 51.702 41.1102 70.9115 60.0976 89.9079C79.085 108.904 98.2976 113.779 103.457 108.626C107.914 104.148 115.715 98.713 105.563 90.5446C95.4099 82.3763 92.5608 86.3894 87.9524 90.9978C84.7123 94.2201 76.5765 87.497 69.5484 80.4541Z" fill="white"/>
          </svg>
          <span class='NXL_floating_text'>Make a call</span>
        </button>
        <div class="NXL_close_button">x</div>
      </div>
    `;
    buttonContainer.innerHTML = buttonHTML.trim();
    document.body.appendChild(buttonContainer);
    const NXL_close_button = document.querySelector('.NXL_close_button');
    const NXL_floating_button = document.querySelector('.NXL_floating_button');
    // 监听鼠标移入事件
    buttonContainer.addEventListener('mouseenter', () => {
      buttonContainer.classList.add('show');
    });
    // 监听鼠标移出事件
    buttonContainer.addEventListener('mouseleave', () => {
      buttonContainer.classList.remove('show');
    });
    NXL_floating_button.addEventListener('click', () => {
      chrome.runtime.sendMessage({ active: "openPopup" });
    });
    // 监听关闭按钮点击事件
    NXL_close_button.addEventListener('click', () => {
      if (buttonContainer) {
        buttonContainer.remove();
        // 获取当前配置
        CacheManager.getStorage('extendedOption',(result)=>{
          if (!result?.extendedConfig) return;
          result.extendedConfig.isFloatingBtn = false
          CacheManager.setStorage('extendedOption', result);
        })
      }
    });
  }
  document.addEventListener('DOMContentLoaded', creatSuspendBtn());
}
function openNumberMatch() {
  const phoneRegex = /^\+?(\d{1,3})?[-.\s]?(\d{1,4})?[-.\s]?(\d{1,4})?[-.\s]?(\d{4,9})$/g;

  function highlightMatches(node) {
    if (
      node.nodeType === Node.TEXT_NODE && node.parentElement &&
      !node.parentElement.classList.contains("telephone")
    ) {
      const text = node.textContent.trim();
      const matches = text.match(phoneRegex);
      if (matches) {
        // 为文本节点添加样式
        node.parentElement.style.cursor = "pointer";
        node.parentElement.classList.add("telephone");
        node.parentElement.removeEventListener("click", handleClick);
        // 添加点击事件到父元素
        node.parentElement.addEventListener("click", handleClick);
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      Array.from(node.childNodes).forEach((childNode) => {
        setTimeout(() => {
          highlightMatches(childNode);
        }, 0);
      });
    }
  }
  function handleClick(event) {
    const text = event.target.textContent.trim();
    console.log(text);
    const obj = {
      type: "callOut",
      content: {
        caller: "",
        callee: text,
        countryCode: "",
        orderId: "",
        params: "",
      },
    };
    chrome.runtime.sendMessage({ active: "callOut", data: obj, numberEntry: "page" });
  } 
  function onMutations(mutations) {
    const addedNodes = [];
    mutations.forEach((mutation) => {
      if (mutation.type == 'characterData') {
        addedNodes.push(mutation.target);
      } else {
        mutation.addedNodes.forEach((node) => {
          addedNodes.push(node);
        });
      }
    });
    addedNodes.forEach((node) => {
      setTimeout(() => {
        highlightMatches(node);
      }, 0);
    });
  }

  setTimeout(() => {
    highlightMatches(document.body);
    const observer = new MutationObserver(onMutations);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }, 0);
}

function getParameterByName(name) {
  url = window.location.href;
  name = name.replace(/[\[\]]/g, '\\$&');
  var regex = new RegExp('[?&]' + name + '(=([^&#]*)|&|#|$)'),
      results = regex.exec(url);
  if (!results) return null;
  if (!results[2]) return '';
  return decodeURIComponent(results[2].replace(/\+/g, ' '));
}
