import { getCountry,getTimeZone } from "../api";
import { nextTick } from "vue";
let countryDict = [];
let timeZoneDict = [];
/**
 * 获取国家信息
 * @returns List
 */
export const initDict = async() => {
  if (!countryDict.length) {
    await getCountry().then((res) => {
      // !countryDict.length需再次判断，防止有页面同时请求两次接口造成数据重复
      if (res.data.code === 0 && !countryDict.length) {
        const data = res.data.data || [];
        data.forEach((item) => {
          if (item.iso2) {
            countryDict.push({
              value: item.iso2,
              label: item.name,
              extendLabel:  `+${item.code}/${item.name}`,
              extendValue:  parseInt(item.code),
              labelProp: `+${item.code}`,
            })
          }
        })
      }
    });
  }
  return countryDict;
};
/**
 * 获取时区信息
 * @returns List
 */
export const initTimeZone = async() => {
  console.log(timeZoneDict,timeZoneDict.length)
  if (!timeZoneDict.length) {
    await getTimeZone().then((res) => {
      console.log(res)
      if (res.data.code === 0 && !timeZoneDict.length) {
        const data = res.data.data || [];
        data.forEach((item) => {
          timeZoneDict.push({
            value: item.id,
            offset: item.offset,
            label: `(${item.time_zone}) ${item.area}`,
            timeZone: item.time_zone
          })
        })
      }
    });
  }
  return timeZoneDict;
};
/**
 * 获取浏览器信息
 * @returns List
 */
export const getBrowserInfo = async () => {
  const userAgent = navigator.userAgent;
  let browserName, browserVersion;
  // 检测 Chrome
  if (/Chrome\/(\S+)/.test(userAgent)) {
    const match = userAgent.match(/Chrome\/(\S+)/);
    browserName = 'Chrome';
    browserVersion = match[1];
  }
  // 检测 Firefox
  else if (/Firefox\/(\S+)/.test(userAgent)) {
    const match = userAgent.match(/Firefox\/(\S+)/);
    browserName = 'Firefox';
    browserVersion = match[1];
  }
  // 检测 Safari
  else if (/Safari\/(\S+)/.test(userAgent)) {
    const match = userAgent.match(/Version\/(\S+)/);
    browserName = 'Safari';
    browserVersion = match[1];
  }
  // 检测 Edge
  else if (/Edg\/(\S+)/.test(userAgent)) {
    const match = userAgent.match(/Edg\/(\S+)/);
    browserName = 'Edge';
    browserVersion = match[1];
  }
  // 检测 Internet Explorer
  else if (/MSIE (\S+);/.test(userAgent)) {
    const match = userAgent.match(/MSIE (\S+);/);
    browserName = 'Internet Explorer';
    browserVersion = match[1];
  }
  // 默认情况下，返回未知浏览器
  else {
    browserName = 'Unknown';
    browserVersion = 'Unknown';
  }

  return {
    deviceType: 'Browser Extension',
    name: browserName,
    version: browserVersion
  };
}