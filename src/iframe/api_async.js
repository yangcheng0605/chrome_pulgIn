import axios from "./utils/https.js";
const {
    get,
    deleteReq,
    post_sass,
    put,
} = axios;

let baseURL = ''
let baseURL_oss = process.env.VUE_APP_BASE_PLAT_OSS
const saas_plat = process.env.VUE_APP_BASE_PLAT_PREFIX;
const cc_api = process.env.VUE_APP_BASE_CC_PREFIX;

const chromeStorageGet = () => {
    return new Promise((resolve, reject) => {
        chrome.storage.local.get('extendedOption', (result) => {
            const config = result.extendedOption && result.extendedOption.extendedConfig;
            if (config && config.serviceAddress) {
                baseURL = config.serviceAddress;
            } else {
                baseURL = process.env.VUE_APP_BASE_PLAT;
            }
            resolve();
        });
    });
};
const makeRequest = async (method, url, data) => {
    await chromeStorageGet();
    switch (method) {
        case 'get':
            return get(`${baseURL}${url}`, data);
        case 'post_sass':
            return post_sass(`${baseURL}${url}`, data);
        case 'put':
            return put(`${baseURL}${url}`, data);
        default:
            throw new Error('Unsupported method');
    }
};

// 用户登录
export const login = async (data) => makeRequest('put', `${saas_plat}/user/login`, data);
// 查询已登录设备
export const loginDevices = async (data) => makeRequest('put', `${saas_plat}/devices`, data);
// 开启图形验证码
export const imageVerify = async (data) => makeRequest('get', `${saas_plat}/captcha/start_image_verify`, data);

// 验证手机/邮箱接口是否已注册
export const contactVerification = async (data) => makeRequest('post_sass',`${saas_plat}/user/contact_verification`, data);
// 谷歌登录判断企业域是否存在
export const getCompanyDomain = async (data) => makeRequest('get',`${saas_plat}/sso_config/is_exist?company_domain=${data.company_domain}`);


// 切换坐席状态
export const changeSeatStatus = async (data) => makeRequest('post_sass',`${cc_api}/fs/ccAgent/status/change`, data);
// 拨号盘获取外呼显号
export const getDidExternal = async (data) => makeRequest('post_sass',`${cc_api}/api/ccDidNumber/v/myUsefulNumber`, data);
// 获取当前账号已开通国家
export const getOpenCountry = async (data) => makeRequest('post_sass',`${cc_api}/api/ccCountry/v/allForMe`, data);
// 获取注册信息
export const getLogInfo = async (data) => makeRequest('post_sass',`${cc_api}/api/fs/webCall/register`, data);
// 清除logout
export const exitLogin = async (data) => makeRequest('put',`${saas_plat}/user/logout`, data);
// 切换语言
export const switchLanguage = async (data) => makeRequest('post_sass',`${saas_plat}/user/switch_language`, data,{options: 'json'});
// 用户登录
export const loginCc = async (data) => makeRequest('put',`${saas_plat}/user/login`, data);
// 获取信息
export const getSpeechTime = async (data) => makeRequest('post_sass',`${cc_api}/api/ccConfig/v1/infoMap`, data);
// 通话记录
export const workbenchRecord = async (data) => makeRequest('post_sass',`${cc_api}/api/ccCdr/v1/recent`, data);
// 校验token
export const checkToken = async (data) => makeRequest('post_sass',`${cc_api}/api/fs/webCall/checkToken`, data);
// 提交话后整理开始结束时间
export const putAftCallTims = async (data) => makeRequest('post_sass',`${cc_api}/api/ccACW/v1/save`, data);
// 用户登录通知
export const loginNotice = async (data) => makeRequest('post_sass',`${cc_api}/api/ccAgent/v1/login/notice`, data);
// 用户登出通知
export const logoutNotice = async (data) => makeRequest('post_sass',`${cc_api}/api/ccAgent/logout/notice`, data);
// 获取脱敏设置
export const getDesensitize = async (data) => makeRequest('post_sass',`${cc_api}/api/ccConfig/v1/queryDesensitization`, data);
// 获取脱敏号码
export const getDesensitizeNumber = async (data) => makeRequest('post_sass',`${cc_api}/api/ccConfig/v1/queryEncryptAndDesensitizeInfo`, data);
// 保存通话监控数据
export const postCallMonitor = async (data) => makeRequest('post_sass',`${cc_api}/api/ccCallMonitorData/v1/save`, data);
// 提取号码国码
export const getCountryCode = async (data) => makeRequest('post_sass',`${cc_api}/api/fs/webCall/getCountryCode`, data);

// 获取云平台国家信息
export const getCountry = async (data) => makeRequest('get',`${saas_plat}/nx_cloud/country`, data)

// 获取活动管理信息
export const getActivityInfo = async (data) => makeRequest('post_sass',`${cc_api}/api/ccIvrAllocationManager/attribute`, data);
// 获取活动管理信息
export const queryActivityInfo = async (data) => makeRequest('post_sass',`${cc_api}/api/ccIvrAllocationManager/queryDetailByAttrValue`, data);// 获取坐席组
// 获取坐席组
export const queryAgentGroup = async (data) => makeRequest('post_sass',`${cc_api}/api/callcentre/cc/queryAgentGroup`, data);
// 获取配置中心 默认国码
export const queryCallOutDefaultCountry = async (data) => makeRequest('post_sass',`${cc_api}/api/ccCountry/v1/queryCallOutDefaultCountry`, data);