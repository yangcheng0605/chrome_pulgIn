import axios from "./utils/https.js";

const {
    get,
    deleteReq,
    post_sass,
    put,
    delete_sass
} = axios;

const saas_plat = process.env.VUE_APP_BASE_PLAT_PREFIX;
const cc_api = process.env.VUE_APP_BASE_CC_PREFIX;
const omni_api = process.env.VUE_APP_BASE_OMNI_PREFIX;
export function getLoginOrigin() {
    const serviceAddress = localStorage.getItem('serviceAddress')
    return serviceAddress && serviceAddress != 'all' ? serviceAddress : process.env.VUE_APP_BASE_PLAT
}
const makeRequest = async (method, url, data) => {
    const baseURL = getLoginOrigin();
    switch (method) {
        case 'get':
            return get(`${baseURL}${url}`, data);
        case 'post_sass':
            return post_sass(`${baseURL}${url}`, data);
        case 'put':
            return put(`${baseURL}${url}`, data);
        case 'deleteReq':
            return deleteReq(`${baseURL}${url}`, data);
        case 'delete_sass':
            return delete_sass(`${baseURL}${url}`, data);
        default:
            throw new Error('Unsupported method');
    }
};




// 用户登录
export const login = data => makeRequest('put', `${saas_plat}/user/login`, data);
export const completeMfaOnboarding = (origin, data) =>
    post_sass(origin + saas_plat + "/user/mfa/onboarding", data);
export function loginMfaRequest(origin, prefix, step, data) {
    if (!["/user/mfa/login", "/user/mfa/legacy-login"].includes(prefix) ||
        !["tenant", "verify", "enrollment", "enrollment/confirm", "cancel"].includes(step)) {
        throw new Error("Invalid MFA login endpoint");
    }
    return post_sass(origin + saas_plat + prefix + "/" + step, data);
}
// 查询已登录设备
export const loginDevices = data => makeRequest('put', `${saas_plat}/devices`, data);
// 开启图形验证码
export const imageVerify = data => makeRequest('get', `${saas_plat}/captcha/start_image_verify`, data);
// 验证手机/邮箱接口是否已注册
export const contactVerification = data => makeRequest('post_sass', `${saas_plat}/user/contact_verification`, data);
// 谷歌登录判断企业域是否存在
export const getCompanyDomain = data => makeRequest('get', `${saas_plat}/sso_config/is_exist?company_domain=${data.company_domain}`);
// 校验登录态--获取用户信息
export const getUserInfo = data => makeRequest('put', `${saas_plat}/user/is_login`, data);

// 切换坐席状态
export const changeSeatStatus = data => makeRequest('post_sass', `${cc_api}/fs/ccAgent/status/change`, data);
// 拨号盘获取外呼显号
export const getDidExternal = data => makeRequest('post_sass', `${cc_api}/api/ccDidNumber/v/myUsefulNumber`, data);
// 获取当前账号已开通国家
export const getOpenCountry = data => makeRequest('post_sass', `${cc_api}/api/ccCountry/v/allForMe`, data);
// 获取注册信息
export const getLogInfo = data => makeRequest('post_sass', `${cc_api}/api/fs/webCall/register`, data);
// 清除logout
export const exitLogin = data => makeRequest('put', `${saas_plat}/user/logout`, data);
// 切换语言
export const switchLanguage = data => makeRequest('post_sass', `${saas_plat}/user/switch_language`, data, { options: 'json' });
// 用户登录
export const loginCc = data => makeRequest('put', `${saas_plat}/user/login`, data);
// 获取信息
export const getSpeechTime = data => makeRequest('post_sass', `${cc_api}/api/ccConfig/v1/infoMap`, data);
// 通话记录
export const workbenchRecord = data => makeRequest('post_sass', `${cc_api}/api/ccCdr/v1/recent`, data);
// 校验token
export const checkToken = data => makeRequest('post_sass', `${cc_api}/api/fs/webCall/checkToken`, data);
// 提交话后整理开始结束时间
export const putAftCallTims = data => makeRequest('post_sass', `${cc_api}/api/ccACW/v1/save`, data);
// 用户登录通知
export const loginNotice = data => makeRequest('post_sass', `${cc_api}/api/fs/ccAgent/v1/login/notice`, data);
// 用户登出通知
export const logoutNotice = data => makeRequest('post_sass', `${cc_api}/api/ccAgent/logout/notice`, data);
// 获取脱敏设置
export const getDesensitize = data => makeRequest('post_sass', `${cc_api}/api/ccConfig/v1/queryDesensitization`, data);
// 获取脱敏号码
export const getDesensitizeNumber = data => makeRequest('post_sass', `${cc_api}/api/ccConfig/v1/queryEncryptAndDesensitizeInfo`, data);
// 保存通话监控数据
export const postCallMonitor = data => makeRequest('post_sass', `${cc_api}/api/ccCallMonitorData/v1/save`, data);
// 提取号码国码
export const getCountryCode = data => makeRequest('get', `${cc_api}/api/fs/webCall/getCountryCode`, data);

// 获取云平台国家信息
export const getCountry = data => makeRequest('get', `${saas_plat}/nx_cloud/country`, data);

// 获取活动管理信息
export const getActivityInfo = data => makeRequest('post_sass', `${cc_api}/api/ccIvrAllocationManager/attribute`, data);
// 获取活动管理信息
export const queryActivityInfo = data => makeRequest('post_sass', `${cc_api}/api/ccIvrAllocationManager/queryDetailByAttrValue`, data);// 获取坐席组
// 获取坐席组
export const queryAgentGroup = data => makeRequest('post_sass', `${cc_api}/api/callcentre/cc/queryAgentGroup`, data);
// 获取配置中心 默认国码
export const queryCallOutDefaultCountry = data => makeRequest('post_sass', `${cc_api}/api/ccCountry/v1/queryCallOutDefaultCountry`, data);


/* 设备列表 */
export const getEquipment = data => makeRequest('get', `${saas_plat}/devices`, data);
// 移除设备
export const removeEquipment = data => makeRequest('deleteReq', `${saas_plat}/devices`, data);
// 获取当前在线设备
export const getOnlineEquipment = data => makeRequest('post_sass', `${cc_api}/api/ccAgent/v1/registerDeviceList`, data);
// 注册前获取asmip
export const getAsmIpInfo = data => makeRequest('post_sass', `${cc_api}/api/fs/asm/ws/getEndpoint`, data);
// 通话保持取回
export const callHoldSet = data => makeRequest('post_sass', `${cc_api}/api/fs/agent/v1/call/holdOrUnhold`, data);
// 转交坐席组
export const transmitGroup = data => makeRequest('post_sass', `${cc_api}/api/fs/agent/v1/transfer/group`, data);
// 手动满意度挂断
export const satisfiedHangup = data => makeRequest('post_sass', `${cc_api}/api/fs/agent/v1/satisfaction/survey`, data);
// 获取所有时区
export const getTimeZone = data => makeRequest('get', `${saas_plat}/timeZone`, data);
/* AI外呼 */
export const tasklist = data => makeRequest('post_sass', `${cc_api}/api/callcentre/cc/tasklist`, data);
// 坐席状态列表
export const getMonitorList = data => makeRequest('post_sass', `${cc_api}/api/web/monitor/v1/agent/statistics`, data);
// 任务订阅开关
export const taskStatusSwitch = data => makeRequest('post_sass', `${cc_api}/api/callcentre/cc/taskSubscribe`, data);
// 批量移除设备
export const batchRemoveEquipment = data => makeRequest('delete_sass', `${saas_plat}/devices/batch`, data);
// 批量通知退出
export const batchNotice = data => makeRequest('post_sass', `${cc_api}/api/ccAgent/logout/notice/batch`, data);
// 查询坐席下全部did号码
export const getAgentDidNumber = data => makeRequest('post_sass', `${cc_api}/api/ccDidNumber/v1/myUsefulDidNumber`, data);
// 留言列表接口
export const messageList = data => makeRequest('post_sass', `${cc_api}/api/ccCdr/v1/leavemsg/page`, data);
// 转接获取在线坐席
export const getIdleAgent = data => makeRequest('post_sass', `${cc_api}/api/fs/agent/v1/getIdleStatusByGroup`, data);

// 获取context变量
export const getContextInfo = data => makeRequest('get', `${omni_api}/contexts/${data.context_id||''}`, {});
