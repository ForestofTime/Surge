/**
 * 京东开屏配置清理。参考 fmz200/wool_scripts 的 start.images/showTimesDaily
 * 及 zbsdsb/loon-adblock-plugins 的明文/Base64 双协议处理。
 * 兼容 Loon basicConfig 配置；页面接口与字段参考 Hey-sayiwanna/JDPure v23。
 * https://github.com/Hey-sayiwanna/Surge-Modules/blob/22c8c8e927752912fd85ab953fb3a00776eab769/JD/JDPure.v23.js
 */
(function () {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function encode(text) {
    const bytes = unescape(encodeURIComponent(text));
    let result = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes.charCodeAt(i);
      const b = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) : 0;
      const c = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) : 0;
      result += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)]
        + (i + 1 < bytes.length ? alphabet[((b & 15) << 2) | (c >> 6)] : '=')
        + (i + 2 < bytes.length ? alphabet[c & 63] : '=');
    }
    return result;
  }
  function decode(text) {
    if (!text || text.length % 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text)) {
      throw new Error('Invalid Base64');
    }
    let bytes = '', bits = 0, buffer = 0;
    for (const char of text.replace(/=+$/, '')) {
      buffer = (buffer << 6) | alphabet.indexOf(char);
      bits += 6;
      if (bits >= 8) { bits -= 8; bytes += String.fromCharCode((buffer >>> bits) & 255); }
    }
    const decoded = decodeURIComponent(escape(bytes));
    if (encode(decoded) !== text) throw new Error('Noncanonical Base64');
    return decoded;
  }
  function plainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }
  function promotionalFullscreenLayer(layer) {
    if (!plainObject(layer) || typeof layer.name !== 'string') return false;
    if (layer.name.includes('多买多返')) return true;
    if (/登录|隐私|协议|支付|订单|物流|认证|安全/.test(layer.name)) return false;
    if (!/红包|优惠券|弹窗|推广|权益|CPS|新客|拉新|新人/.test(layer.name)) return false;
    const layout = layer.layout;
    if (Number(layer.renderType) !== 6 || !plainObject(layout) || !plainObject(layer.renderData)) return false;
    const w = Number(layout.screenWidth), h = Number(layout.screenHeight);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return false;
    return Number(layout.width) >= w * 0.9 && Number(layout.height) >= h * 0.9
      && /^https:\/\/storage\.360buyimg\.com\/xview\//i.test(String(layer.renderData.url || ''));
  }
  function homeEnabled() {
    const value = typeof $persistentStore !== 'undefined' && $persistentStore.read('ForestofTime.JD.homeClean');
    return value === '1' || (value !== '0' && typeof $argument === 'string' && $argument === 'true');
  }
  function addSettings(obj) {
    if (!Array.isArray(obj.floors)) return;
    const menus = obj.floors.filter(f => f && f.data && Array.isArray(f.data.nodes));
    if (menus.some(f => f.data.nodes.some(n => n && n.functionId === 'forestAdSettings'))) return;
    const general = n => n && n.functionId === 'tongyong';
    const menu = menus.find(f => f.data.nodes.some(general)) ||
      menus.find(f => f.tnConfig && /setting_menu/.test(f.tnConfig.templateId));
    if (!menu) return;
    const nodes = menu.data.nodes;
    const ref = nodes.find(general) || nodes[0] || {};
    nodes.unshift({
      functionId: 'forestAdSettings', icon: ref.icon || '', iconDark: ref.iconDark || ref.icon || '',
      title: { value: '去广告设置', color: '#2e2e2e' },
      subtitle: { value: '首页精简', color: '#848484' },
      showRedDot: 0, redDotType: 0, updateRedDotTime: 0, jumpStyle: 1,
      jumpInfo: { jumpType: 1, needLogin: 0, jumpUrl: 'https://pro.m.jd.com/forestoftime-jd/settings' },
    });
  }
  function cleanMine(obj) {
    const promos = new Set(['recommendfloor', 'recommendFloor', 'recommendFloorTN', 'buyOften',
      'behaviorFloor', 'behaviorFloor_v26', 'jdmine_behavior_move', 'bigSaleFloor', 'conciseBigSaleFloor',
      'conciseBigSaleTNFloor', 'conciseBigSaleFloorTNLarge', 'newBigSaleFloor', 'newBigSaleFloorTN', 'actionTNFloor']);
    for (const page of [obj, obj.others]) {
      if (!page || !Array.isArray(page.floors)) continue;
      page.floors = page.floors.filter(f => !f || (!promos.has(f.mId) && !promos.has(f.refId)));
      for (const floor of page.floors) {
        const tn = floor && floor.data && floor.data.tnData;
        if (plainObject(tn)) {
          for (const k of ['bigSaleFloor', 'newBigSaleFloor', 'conciseBigSaleFloor', 'bannerList']) delete tn[k];
        }
      }
    }
  }
  function adCard(item) {
    if (!plainObject(item)) return false;
    return [item.isAd, item.adFlag, item.isMonetized].some(x => /^(?:1|true)$/i.test(String(x))) ||
      !!(item.ad_info || item.adInfo || item.advertInfo || item.adSource) ||
      /^https?:\/\/(?:jzt\.jd|img-x\.jd|c-nfa\.jd|cm\.jd|bdsp(?:-x)?\.jd|dsp-x\.jd|ad\.3)\.(?:com|cn)\//i.test(item.clickUrl) ||
      /^recommend_(?:ad_\w+|surveyPositive|surveyProfile|JDUR_interactive)$/i.test(item.templateId || item.mId || item.refId);
  }
  function cleanHome(obj, enabled) {
    // 后台预下载与可见的首页精简开关分离。
    if (Array.isArray(obj.futureFloorList)) obj.futureFloorList = [];
    if (!enabled) return;
    for (const k of ['promotionTabs', 'calender', 'floatLayer', 'topBgImgBig', 'pullDownFloor', 'skinConfig', 'searchIcon']) delete obj[k];
    if (Array.isArray(obj.webViewFloorList)) obj.webViewFloorList = [];
    const tabs = obj.multipleTabs && obj.multipleTabs.content;
    if (tabs && Array.isArray(tabs.data)) {
      const keep = tabs.data.filter(t => t && (String(t.tabType) === '0' || ['首页', '秒送', '特价'].includes(t.tabName)));
      if (keep.some(t => t.tabName === '首页' || String(t.tabType) === '0')) tabs.data = keep;
    }
    const hidden = new Set(['hybrid', 'dynamicIcon', 'bottomXview', 'float', 'photoCeiling', 'ruleFloat',
      'searchIcon', 'topRotate', 'tabBarAtmosphere', 'xview', 'popWindow', 'appcenter', 'kingkong',
      'categoryTab', 'category', 'subTab', 'navTab', 'topTab', 'headTab', 'multiTab']);
    if (Array.isArray(obj.floorList)) {
      const keep = obj.floorList.filter(f => !f || (!hidden.has(f.type) && !adCard(f)));
      if (keep.length) obj.floorList = keep;
    }
  }
  function cleanPage(obj, fid, enabled) {
    if (fid === 'myjdSetBusiness') return addSettings(obj);
    if (fid === 'personinfoBusiness') return cleanMine(obj);
    if (fid === 'welcomeHome') return cleanHome(obj, enabled);
    if (fid === 'cart' && plainObject(obj.cartInfo)) {
      delete obj.emptyCartRecommendFloor;
      if (obj.cartInfo.isShieldBottomRecommFlag === false) obj.cartInfo.isShieldBottomRecommFlag = true;
    }
    if (fid === 'uniformRecommend6' && Array.isArray(obj.wareInfoList)) {
      obj.wareInfoList = [];
      obj.hasNext = false;
      for (const k of ['title', 'dmTitle']) if (k in obj) obj[k] = '';
    }
    if (enabled && /^uniformRecommend9[a-z]?$/.test(fid) && Array.isArray(obj.wareInfoList)) {
      const keep = obj.wareInfoList.filter(x => !x || (!adCard(x) && String(x.itemType) !== '66' && String(x.isStoreGoods) !== '1'));
      if (keep.length) obj.wareInfoList = keep;
    }
  }
  try {
    const url = String($request.url || '');
    if (!/^https?:\/\/(?:(?:beta-)?api\.m\.jd\.com|api-ai\.jd\.com|color\.jddj\.com)\/(?:client\.action|api)?(?:\?|$)/i.test(url)) return $done({});
    if ($response.status != null && Number($response.status) !== 200) return $done({});
    const body = $response.body;
    if (typeof body !== 'string' || !body || body.length > 2000000) return $done({});
    const match = url.match(/[?&]functionId=([^&]*)/i);
    let functionId = match ? decodeURIComponent(match[1]) : '';
    if (!match && String($request.method || '').toUpperCase() === 'POST' && typeof $request.body === 'string') {
      const requestBody = $request.body;
      if (/^\s*\{/.test(requestBody)) {
        const requestData = JSON.parse(requestBody);
        if (plainObject(requestData) && typeof requestData.functionId === 'string') functionId = requestData.functionId;
      } else {
        const bodyMatch = requestBody.match(/(?:^|&)functionId=([^&]*)/);
        if (bodyMatch) functionId = decodeURIComponent(bodyMatch[1].replace(/\+/g, ' '));
      }
    }
    if (!functionId && !/^https?:\/\/api\.m\.jd\.com\/client\.action(?:\?|$)/i.test(url)) return $done({});
    const page = /^(?:myjdSetBusiness|personinfoBusiness|cart|uniformRecommend6|welcomeHome|uniformRecommend9[a-z]?)$/.test(functionId);
    if (functionId && !page && !['start', 'startup', 'queryMaterialAdverts', 'basicConfig', 'xview2Config'].includes(functionId)) return $done({});
    const enabled = /^(?:welcomeHome|uniformRecommend9)/.test(functionId) && homeEnabled();
    if (!enabled && /^uniformRecommend9/.test(functionId)) return $done({});
    let payload, encoded = false;
    try { payload = JSON.parse(body); }
    catch (_) { payload = JSON.parse(decode(body)); encoded = true; }
    if (!plainObject(payload)) return $done({});
    if (page) {
      const before = JSON.stringify(payload);
      cleanPage(payload, functionId, enabled);
      const result = JSON.stringify(payload);
      return $done(before === result ? {} : { body: encoded ? encode(result) : result });
    }
    if (functionId === 'xview2Config') {
      // 用户接受过滤疑似组合开屏：按全屏布局、资源包及促销标记判定，保留业务层。
      if (!plainObject(payload.data) || !Array.isArray(payload.data.targets)) return $done({});
      let changed = false;
      for (const target of payload.data.targets) {
        if (!plainObject(target) || !Array.isArray(target.layers)) continue;
        const remaining = target.layers.filter(layer => !promotionalFullscreenLayer(layer));
        if (remaining.length !== target.layers.length) { target.layers = remaining; changed = true; }
      }
      if (!changed) return $done({});
      const result = JSON.stringify(payload);
      return $done({ body: encoded ? encode(result) : result });
    }
    if (functionId === 'basicConfig') {
      const d = payload.data;
      if (!plainObject(d)) return $done({});
      let changed = false;
      function setExisting(parent, key, value) {
        if (plainObject(parent) && Object.prototype.hasOwnProperty.call(parent, key) && parent[key] !== value) {
          parent[key] = value;
          changed = true;
        }
      }
      const socket = d.JDMessage && d.JDMessage.socketmonitor;
      setExisting(socket, 'isSocketEstablishedAhead', 0);
      setExisting(socket, 'isSocketReport', 0);
      const toolkit = d.JDHttpToolKit || {};
      setExisting(toolkit.httpdns, 'httpdns', 0);
      setExisting(toolkit.httpdns, 'dnsvip', '');
      setExisting(toolkit.dnsvipV6, 'dnsvip_v6', '');
      setExisting(d.JDReact && d.JDReact.JDReactDNS, 'switch', '0');
      setExisting(d.JDXView && d.JDXView.xviewLaunchReqOptA2, 'close', 1);
      setExisting(d.JDMyJd && d.JDMyJd.recommendPreloadSwitchV15110, 'value', '0');
      // 关闭私有通道名单，不改登录、搜索或支付的全局加密设置。
      for (const key of ['enc_switch', 'enc_businessTask']) {
        if (plainObject(d.JDCronet) && key in d.JDCronet) {
          delete d.JDCronet[key];
          changed = true;
        }
      }
      if (!changed) return $done({});
      const result = JSON.stringify(payload);
      return $done({ body: encoded ? encode(result) : result });
    }
    const target = plainObject(payload.data) && Array.isArray(payload.data.images) ? payload.data : payload;
    const startList = functionId === 'start' && Array.isArray(payload.data);
    const hasImages = Array.isArray(target.images);
    if (!hasImages && !startList) return $done({});
    if (!functionId) {
      // POST 函数不在 URL 时，只接受完整开屏结构；不把普通商品图片列表当开屏。
      if (String($request.method || '').toUpperCase() !== 'POST'
        || !Object.prototype.hasOwnProperty.call(target, 'showTimesDaily')
        || typeof target.showTimesDaily !== 'number'
        || !target.images.every(item => plainObject(item)
          && ['image', 'imageUrl', 'imgUrl', 'url', 'videoUrl'].some(key => typeof item[key] === 'string' && item[key]))) {
        return $done({});
      }
    }
    let changed = (hasImages && target.images.length > 0) || (startList && payload.data.length > 0);
    if (hasImages) target.images = [];
    if (startList) payload.data = [];
    if (Object.prototype.hasOwnProperty.call(target, 'showTimesDaily') && target.showTimesDaily !== 0) {
      target.showTimesDaily = 0;
      changed = true;
    }
    // images 已为空时也必须清理容器控制，不能把透明素材等同于关闭开屏。
    // 仅在已确认的开屏列表结构中处理现有字段，不触碰普通启动/订单配置。
    const presentation = {
      countdown: 0, dynamicDisplay: 0, firework: 0,
      saoasaoSwitch: 0, isNewCarousel: 0, saoasaoUrl: '', callback: '',
    };
    for (const key of Object.keys(presentation)) {
      if (!Object.prototype.hasOwnProperty.call(target, key) || target[key] === presentation[key]) continue;
      target[key] = presentation[key];
      changed = true;
    }
    for (const key of ['controlMaterials', 'layOut']) {
      if (!Object.prototype.hasOwnProperty.call(target, key)) continue;
      const value = target[key];
      const empty = typeof value === 'string' ? (key === 'controlMaterials' ? 'null' : '{}')
        : Array.isArray(value) ? [] : plainObject(value) ? {} : null;
      if (JSON.stringify(value) === JSON.stringify(empty)) continue;
      target[key] = empty;
      changed = true;
    }
    if (!changed) return $done({});
    const result = JSON.stringify(payload);
    return $done({ body: encoded ? encode(result) : result });
  } catch (_) {
    // 不打印请求或响应，避免带出账户、设备与认证数据。
    return $done({});
  }
}());
