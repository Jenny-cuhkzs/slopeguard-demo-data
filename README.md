# 坡安云 SlopeGuard AI Web Demo

滑坡泥石流灾前风险专题服务 Demo。页面围绕项目书主线展示：

```text
加载香港样区数据 -> 运行风险计算 -> 查看四层风险图层 -> AI 解释当前点位 -> 输出巡查清单和 24 小时研判报告
```

## 本地运行

推荐用本地 HTTP 服务运行：

```powershell
cd "D:\1 3rd postoral innovation\坡安云-Web-Demo"
python -m http.server 8000
```

打开：

```text
http://localhost:8000
```

双击 `index.html` 也能显示页面；如果浏览器禁止本地 `fetch()`，页面会自动使用内置备用数据，不会空白。

## v2 数据包

当前主数据包：

```text
data/hk_slopeguard_v2/
```

由以下本地香港数据整理：

- `D:\1Hongkong landslide\outputs`
- `D:\1Hongkong landslide\files-mentioned-by-the-user-hk`

主要文件：

- `manifest.json`
- `study_area.geojson`
- `risk_cells.geojson`
- `risk_points_top20.geojson`
- `rainfall_event.json`
- `exposure_assets.geojson`
- `model_evidence.json`
- `case_library.json`
- `report_templates.json`

数据内容：

- 香港清水湾-西贡 2023 黑雨小样区
- 360 个 50 m 风险单元
- Top 20 巡查候选点
- LiDAR/DTM 派生地形因子
- 2023 黑雨 24h/72h 降雨 proxy
- 人口、建筑、道路、行人网络暴露
- 香港研究证据和历史案例库

## 风险计算

前端按项目书四层逻辑计算：

```text
S_static：静态易发性
H_trigger：降雨触发危险度
E_exposure：承灾体暴露
IR_impact：综合影响风险
```

Demo 使用轻量公式和小样区展示归一化。生产部署需要训练好的 GeoAI 模型、授权 LiDAR/DTM、边坡台账、雨量站、雷达外推、预报和现场巡查校准。

## 保留按钮

首屏只保留能产生明显反馈的按钮：

- 一键演示全流程
- 加载香港样区数据
- 运行风险计算
- 静态易发性
- 降雨触发危险度
- 承灾体暴露
- 综合影响风险
- 治理优先区
- AI 解释当前点位
- 生成巡查清单
- 生成 24 小时研判报告
- 导出报告

底部折叠区保留数据资源目录、香港研究证据、历史灾害案例库和数据真实性声明。

## 边界声明

这是创新赛展示 Demo。香港样区用于技术验证，点位不是官方隐患点；平台输出用于风险研判和巡查优先级，不替代官方预警、工程勘察和现场处置决策。
