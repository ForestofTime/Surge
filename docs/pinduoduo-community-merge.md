# 拼多多 v24 社区规则合并

主模块 `PinduoduoNative.sgmodule` 保留 v23 的业务保护。`PinduoduoTitanExperiment.sgmodule` 仅供短时对照，不是主模块依赖，不建议常开。

| 来源 | 合并到主模块 | 保留或分开处理 |
| --- | --- | --- |
| [QingRex / 可莉 Surge 版](https://github.com/QingRex/LoonKissSurge/blob/main/Surge/拼多多去广告.sgmodule)、[怎么肥事旧版 QX](https://github.com/ZenmoFeiShi/Qx/blob/4c7a0f95d1652bd8513885d8d13b6fddc52b9ec1/Pinduoduo.snippet) | 合并重复的聊天、个人中心专用推广接口，接受精确路径的有查询和无查询形式；保持已有 `{}` 成功空响应。 | 不恢复首页、订单角标、详情及物流的宽改写，不封 Meta 网关。 |
| [怎么肥事 8.29.0 QX](https://github.com/ZenmoFeiShi/Qx/blob/baa022c0db9d63ae8247ee66160b1de62931b305/Pinduoduo.snippet)、[响应脚本](https://github.com/ZenmoFeiShi/Qx/blob/main/Pinduoduo.js) | 在已识别的弹窗路径，仅清空顶层的列表；不改其它响应字段。 | 底栏裁剪不影响目标商品列表，不并入。额外的 Titan 域名和 IP 放入独立诊断模块。 |
| [树先生 Loon](https://github.com/aoomee/Loon-Adblock-Plugins/blob/main/plugins/pdd.lpx)、[zirawell Surge](https://github.com/zirawell/R-Store/blob/main/Rule/Surge/Adblock/App/P/拼多多/pdd.sgmodule) | 补专用开屏配置；只为聊天、个人中心的 `caterham` 专用接口兼容多版本。 | 不合入会清理正常搜索、店铺、用户活动、订单页或整个业务域的规则。 |

## 真机对照

拼多多 8.33.0 的两次复现没有出现旧版两页推荐接口；QX 8.29.0 的公开 IP 清单也没有命中这两次连接。单独限制首次连接后，App 改连备用地址，页面商品卡仍在。不能据此确定这些连接是否承载推荐配置。

如需继续对照，保留主模块，单独启用 Titan 诊断模块后强退重开 App。检查首页下拉、交易通知、物流和订单角标，再看聊天、个人中心商品区是否消失。发现消息收取延迟、首页加载故障或推送异常时立即停用；测试完成也应停用。诊断只加精确域名及 IPv4 字面目标的 TCP 规则，不改 MITM、DNS、首页商品流或共享 CDN。
