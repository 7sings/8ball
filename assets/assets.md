// === asset_plan.md ===
# Asset Plan / 资产规划

> Source: https://game.kg.qq.com/walle-img-gen/output/7Sqzdvhj1W2ipJQ5q8cJj.png
> Background: https://game.kg.qq.com/walle-img-gen/output/0CUJzi0HmK5Dpn2e6NpmU.png
> Page Type: ui_hud
> Strategy: 球桌固定整图，球具与控件按生命周期拆分

## Generated Images / 生成产物

- background.png → https://game.kg.qq.com/walle-img-gen/output/0CUJzi0HmK5Dpn2e6NpmU.png
- groups/hud_frames.png → https://game.kg.qq.com/walle-img-gen/output/jaD6xmg_W40ubNQtM2a5j.png
- groups/avatars.png → https://game.kg.qq.com/walle-img-gen/output/A2Bmb3rqO2cXeGQTOyj2i.png
- groups/table.png → https://game.kg.qq.com/walle-img-gen/output/C7vh1tcNg4p6jL8Jpj8sv.png
- groups/pool_items.png → https://game.kg.qq.com/walle-img-gen/output/9rwhJeuM_xjk7AKu2ekyC.png
- groups/control_icons.png → https://game.kg.qq.com/walle-img-gen/output/Jj8AxtkSHAPBPWbtcRLF2.png
- groups/button_skins.png → https://game.kg.qq.com/walle-img-gen/output/ELeRS0-OvkTr88A1zQ7Xc.png
- groups/rank_badges.png → https://game.kg.qq.com/walle-img-gen/output/RXSzh_BEI3crPyHOxONM7.png
- groups/cue_controls.png → https://game.kg.qq.com/walle-img-gen/output/IwYFXHfsHu2YQgeqrPsjb.png
- groups/result_icons.png → https://game.kg.qq.com/walle-img-gen/output/WWkBri3q6i4D1Iv5zwhhO.png

## Visual Assets / 图片素材清单

| ID | Name | Delivery | Group | Lifecycle | Notes |
|---|---|---|---|---|---|
| asset_01 | player_header_frames | atlas_subimage | hud_frames | independent | 玩家名称、分数和头像均不烘焙 |
| asset_02 | default_player_avatars | atlas_subimage | avatars | independent | 运行时使用圆角遮罩裁入头像框 |
| asset_03 | pool_table_base | standalone_image | table | merged | 不支持主题换肤或非等比拉伸 |
| asset_04 | pool_ball_and_play_atlas | atlas_subimage | pool_items | independent | 三角球阵由单球实例排列生成 |
| asset_05 | top_control_skins_icons | atlas_subimage | control_icons | independent | 按钮标签使用运行时文字 |
| asset_06 | action_button_skins | 9-slice | button_skins | independent | 建议九宫格边距为左右24、上下18 |
| asset_07 | rank_badge_atlas | atlas_subimage | rank_badges | independent | 徽章飘带保留，名称运行时覆盖 |
| asset_08 | cue_equipment_controls | atlas_subimage | cue_controls | independent | 力度填充程序绘制并由槽体裁切 |
| asset_09 | result_feedback_icons | atlas_subimage | result_icons | independent | 赛果标题与说明文字运行时生成 |

## Runtime Elements / 运行时元素

- 玩家名称、分数和回合提示
- 按钮标签与段位名称
- 瞄准线、方向线和落点标记
- 球体坐标、旋转及选择高亮
- 力度条填充与旋转向量
- 赛果标题和反馈说明

## Runtime Crops / 运行时裁切素材

| File | Source | Strategy | Usage |
|---|---|---|---|
| `player-avatar-1.png` | `all-assets.png` 左上蓝色玩家头像 | 原图可见元素裁切 | 玩家 1 与大厅身份预览 |
| `player-avatar-2.png` | `all-assets.png` 顶部红色玩家头像 | 原图可见元素裁切 | 玩家 2 |
| `table-frame.png` | `groups/table.png` 独立球桌产物 | 原图木框/袋口保留，示例球具所在台呢区域透明化，顶部被球杆遮挡框体由对称边框修复；袋口仅保留本体范围，排除原图台呢暗晕 | Canvas 球桌前景框架；动态台呢、球、瞄准线在下层绘制 |
| `cue.png` | `all-assets.png` 底部第一根经典木质球杆 | 原图可见元素裁切 + 暗色背景抠除 | Canvas 瞄准球杆，保持原始长宽比 |
| `power-gradient.png` | `all-assets.png` 底部力度条彩色分段 | 原图可见元素裁切并旋转为竖向 | 右侧下拉力度条动态填充 |
| `spin-dial.png` | `all-assets.png` 底部 SPIN 刻度盘 | 原图可见元素裁切 | 母球击点刻度外圈与视觉底盘 |
| `control-sound.png` | `all-assets.png` 右上 SOUND 按钮 | 原图可见元素裁切 | 声音开关按钮 |
| `control-menu.png` | `all-assets.png` 右上 MENU 按钮 | 原图可见元素裁切 | 规则入口按钮 |
| `control-exit.png` | `all-assets.png` 右侧 EXIT 按钮 | 原图可见元素裁切 | 返回大厅按钮 |

## Not Extracted / 不作为图片输出的内容

- 全屏暗色渐变背景
- 回合提示简单底板
- 瞄准与落点辅助线
- 台面中心辅助线
- 力度条动态色块
- 所有可变文字


// === generation_prompt.md ===
# Material Generation Prompt / 素材生成提示词

## background

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出背景图。

## group:hud_frames

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 玩家信息框架（玩家名称、分数和头像均不烘焙）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:avatars

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 玩家头像（运行时使用圆角遮罩裁入头像框）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:table

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 台球桌主体（不支持主题换肤或非等比拉伸）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:pool_items

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 对局球体与球杆、编号球选择控件（三角球阵由单球实例排列生成）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:control_icons

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 顶部功能控件（按钮标签使用运行时文字）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:button_skins

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 主操作按钮与切换器（建议九宫格边距为左右24、上下18）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:rank_badges

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 段位徽章（徽章飘带保留，名称运行时覆盖）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:cue_controls

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 球杆装备与击球控制（力度填充程序绘制并由槽体裁切）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

## group:result_icons

你是一名web前端切图仔，负责把设计稿转成html，现在你的任务是，从这个图中切出以下元素。
- 赛果反馈组件（赛果标题与说明文字运行时生成）

将他们陈列在纯黑色背景的画布上, 不要在画布上展示文字序号和描述文字等信息。

// === manifest.json ===
{
  "generator": "walle-img-gen-asset-disassembly",
  "workflow": "material-generation-batches",
  "model": "gpt-image-2",
  "pageType": "ui_hud",
  "sourceImageUrl": "https://game.kg.qq.com/walle-img-gen/output/7Sqzdvhj1W2ipJQ5q8cJj.png",
  "sourceImageSize": {
    "width": 1672,
    "height": 941
  },
  "output": {
    "background": {
      "name": "background.png",
      "url": "https://game.kg.qq.com/walle-img-gen/output/0CUJzi0HmK5Dpn2e6NpmU.png",
      "width": 1672,
      "height": 941,
      "batchKey": "background",
      "spriteGroup": null,
      "assetIds": [
        "asset_01",
        "asset_02",
        "asset_03",
        "asset_04",
        "asset_05",
        "asset_06",
        "asset_07",
        "asset_08",
        "asset_09"
      ]
    },
    "groupSheets": [
      {
        "name": "groups/hud_frames.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/jaD6xmg_W40ubNQtM2a5j.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:hud_frames",
        "spriteGroup": "hud_frames",
        "assetIds": [
          "asset_01"
        ]
      },
      {
        "name": "groups/avatars.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/A2Bmb3rqO2cXeGQTOyj2i.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:avatars",
        "spriteGroup": "avatars",
        "assetIds": [
          "asset_02"
        ]
      },
      {
        "name": "groups/table.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/C7vh1tcNg4p6jL8Jpj8sv.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:table",
        "spriteGroup": "table",
        "assetIds": [
          "asset_03"
        ]
      },
      {
        "name": "groups/pool_items.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/9rwhJeuM_xjk7AKu2ekyC.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:pool_items",
        "spriteGroup": "pool_items",
        "assetIds": [
          "asset_04"
        ]
      },
      {
        "name": "groups/control_icons.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/Jj8AxtkSHAPBPWbtcRLF2.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:control_icons",
        "spriteGroup": "control_icons",
        "assetIds": [
          "asset_05"
        ]
      },
      {
        "name": "groups/button_skins.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/ELeRS0-OvkTr88A1zQ7Xc.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:button_skins",
        "spriteGroup": "button_skins",
        "assetIds": [
          "asset_06"
        ]
      },
      {
        "name": "groups/rank_badges.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/RXSzh_BEI3crPyHOxONM7.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:rank_badges",
        "spriteGroup": "rank_badges",
        "assetIds": [
          "asset_07"
        ]
      },
      {
        "name": "groups/cue_controls.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/IwYFXHfsHu2YQgeqrPsjb.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:cue_controls",
        "spriteGroup": "cue_controls",
        "assetIds": [
          "asset_08"
        ]
      },
      {
        "name": "groups/result_icons.png",
        "url": "https://game.kg.qq.com/walle-img-gen/output/WWkBri3q6i4D1Iv5zwhhO.png",
        "width": 1672,
        "height": 941,
        "batchKey": "group:result_icons",
        "spriteGroup": "result_icons",
        "assetIds": [
          "asset_09"
        ]
      }
    ],
    "sceneDraftBackgroundColor": "#0B0912"
  },
  "visualAssetCount": 9,
  "runtimeElementCount": 6
}
