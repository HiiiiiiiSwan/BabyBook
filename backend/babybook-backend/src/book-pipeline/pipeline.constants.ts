// 绘本模板 v2 管线常量（移植自 templates_v2/scripts，参数均为沙盒验收定稿值）

// AI 竖版九宫格画布（0.6882，豆包实测稳定）
export const GRID_WIDTH = 1602;
export const GRID_HEIGHT = 2328;
export const CELL_W = GRID_WIDTH / 3; // 534
export const CELL_H = GRID_HEIGHT / 3; // 776

// 裁格内缩：AI 画布边缘常有渐变/暗角带（dj3 实测顶部灰带 >10px），18px 裁净
export const INSET = 18;

// 分隔线检测：白色 12px 线，颜色连续性扫描 ±40px
export const SCAN_RANGE = 40;
export const LINE_TOL = 22;
export const MIN_LINE_SCORE = 0.8;

// 多线扫描：期望 4 线之外的横贯白线（得分>0.7 连续≥3 采样点≈6px，距期望线 >60px）
export const EXTRA_LINE_SCORE = 0.7;
export const EXTRA_LINE_MIN_RUN = 3;
export const EXTRA_LINE_MIN_DIST = 60;

// 网格结构自动重试次数（缺线/多线 → 重新生成）
export const MAX_STRUCT_RETRY = 2;

// 「AI生成」徽章药丸矩形（1602×2328 全图坐标，实测固定 1290,2155 起 260×110，外扩安全边距）
export const PILL = { x: 1288, y: 2148, w: 264, h: 122 } as const;
export const WATERMARK_FEATHER = 10;

// 设计稿（2508×2508）与页图网格（836 = 2508/3，按标准网格硬切）
export const TEMPLATE_SIZE = 2508;
export const PAGE_WINDOW = TEMPLATE_SIZE / 3;

// 产物 JPEG 质量（服务器上行带宽 ~4.4Mbps，PNG 整图 8.5MB 下载 25s 不可接受：
// 页图 q90 各 ~200KB 供 PDF/打印；compat q88 ~2MB 供展示与保存相册；full.png 仅留档母版）
export const PAGE_JPEG_QUALITY = 90;
export const COMPAT_JPEG_QUALITY = 88;

// 合成自检：残留纯红像素占比告警阈值（%，超过说明有槽位没贴上）
export const RED_WARN_PCT = 0.5;

// 产物保留时长（小时），env BOOKS_RETENTION_HOURS 可覆盖
export const DEFAULT_BOOKS_RETENTION_HOURS = 72;
