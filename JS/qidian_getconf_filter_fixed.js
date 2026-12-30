// 起点 iOS 页面推广与配置过滤。书架刷新和书单不做处理。
(function () {
  'use strict';

  const url = $request.url;

  // 安全获取响应体
  let body;
  try {
    body = JSON.parse($response.body);
  } catch (e) {
    return $done({});
  }

  if (!body || !body.Data) {
    console.log("[Qidian] No Data field in response");
    return $done({});
  }

  // 屏蔽关键词定义 - 扩展匹配范围
  const BLACKLIST_KEYWORDS = [
    "每日导读", "签到", "福利", "猜你喜欢", "推荐", "发现你喜欢",
    "导读", "每日推荐", "为你推荐", "精选推荐", "热门推荐"
  ];

  const BLACKLIST_RE = new RegExp(BLACKLIST_KEYWORDS.join('|'));

  // 辅助函数：检查对象是否包含黑名单关键词
  const containsBlacklisted = (obj) => {
    if (!obj) return false;
    const str = JSON.stringify(obj);
    return BLACKLIST_RE.test(str);
  };

  try {
    const path = url.split("?")[0];
    if (/\/bookshelf\/(refresh|getBookshelf)$/.test(path)) return $done({});
    if (["Code", "Result"].some(key => key in body && ![0, "0"].includes(body[key]))) return $done({});
    // ========== 3. 我的页面清理 ==========
    if (path.includes("user/getaccountpage") ||
        path.includes("getaccountpage")) {
      console.log("[Qidian] Processing account page");

      if (body.Data.BenefitButtonList) {
        console.log("[Qidian] Clearing BenefitButtonList");
        body.Data.BenefitButtonList = [];
      }
      if (body.Data.FunctionButtonList) {
        console.log("[Qidian] Clearing FunctionButtonList");
        body.Data.FunctionButtonList = [];
      }
      if (body.Data.BottomButtonList) {
        console.log("[Qidian] Clearing BottomButtonList");
        body.Data.BottomButtonList = [];
      }
      if (body.Data.Member) {
        console.log("[Qidian] Removing Member");
        body.Data.Member = null;
      }
      if (body.Data.AccountBalance && body.Data.AccountBalance.Hints) {
        body.Data.AccountBalance.Hints = [];
      }
    }

    // ========== 4. 配置下发清理 ==========
    if (path.includes("client/getconf") ||
        path.includes("getconf")) {
      if ($request.method !== "POST" || Number($response.status) !== 200 ||
          ![0, "0"].includes(body.Result)) return $done({});
      console.log("[Qidian] Processing getconf");

      // 5.9.490 App Store 版书架用全局游客登录配置决定整栏隐藏和高度。
      // 仅显式开启时覆盖已下发的 0，关闭后由下一次 getconf 恢复服务端值。
      const cloud = body.Data.CloudSetting;
      if (typeof $argument === "string" && $argument === "hideShelf=1" &&
          path === "https://magev6.if.qidian.com/argus/api/v1/client/getconf" &&
          cloud && [0, "0"].includes(cloud.EnableVisitorLogin)) {
        cloud.EnableVisitorLogin = cloud.EnableVisitorLogin === "0" ? "1" : 1;
      }

      // 导读内容配置
      for (const key of ["DailyRecommendGray", "EnableDailyRecommend", "ShowDailyRecommend"]) {
        if (key in body.Data) body.Data[key] = 0;
      }

      // 活动弹窗
      if (body.Data.ActivityPopup) {
        body.Data.ActivityPopup = null;
      }

      // 书架悬浮图标
      if (body.Data.ActivityIcon) {
        body.Data.ActivityIcon = null;
      }

      // 底部找书入口
      if (body.Data.BookShelfBottomIcons) {
        body.Data.BookShelfBottomIcons = [];
      }

      // 其他推荐相关配置
      if (body.Data.RecommendConfig) {
        body.Data.RecommendConfig = null;
      }
    }

    // ========== 5. 开屏清理 ==========
    if (path.includes("client/getsplashscreen") ||
        path.includes("splashscreen")) {
      console.log("[Qidian] Processing splashscreen");

      if (body.Data) {
        if (body.Data.List) body.Data.List = null;
        if (body.Data.Items) body.Data.Items = [];
        body.Data.EnableGDT = 0;
        body.Data.EnableSplash = 0;
      }
    }

    // ========== 6. 悬浮广告清理 ==========
    if (path.includes("bookshelf/getHoverAdv") ||
        path.includes("getHoverAdv")) {
      console.log("[Qidian] Processing hover adv");
      body.Data = null;
    }

    // ========== 7. Tab 广告清理 ==========
    if (path.includes("adv/getadvlistbatch") ||
        path.includes("getadvlistbatch")) {
      console.log("[Qidian] Processing adv list");
      if (body.Data) {
        for (let key in body.Data) {
          if (Array.isArray(body.Data[key])) {
            body.Data[key] = [];
          }
        }
      }
    }

    // ========== 8. Toolbar 清理 ==========
    if (path.includes("assembly/toolbar") ||
        path.includes("toolbar")) {
      console.log("[Qidian] Processing toolbar");
      if (body.Data && Array.isArray(body.Data.Items)) {
        body.Data.Items = body.Data.Items.filter(item => !containsBlacklisted(item));
      }
    }

    console.log("[Qidian] Processing completed");
    $done({ body: JSON.stringify(body) });
  } catch (e) {
    console.log("[Qidian] Error: " + e.message);
    $done({});
  }
})();
