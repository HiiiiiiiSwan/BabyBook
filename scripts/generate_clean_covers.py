#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成去儿童导向文案的绘本封面

原封面包含 "0-3岁适用"、"for Babies"、"0-3岁宝宝启蒙认知" 等明显面向儿童的文案，
App Store 审核 2.3.8 会被判定为面向儿童应用。此脚本生成不含上述文案的临时封面，
用于审核通过；后续可替换为设计师精修版本。
"""

import os
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")

# 品牌色
BRAND_ORANGE = "#F28C28"
BRAND_BG = "#FFF9F2"
BRAND_TEXT = "#222222"
BRAND_SUBTEXT = "#666666"
BRAND_ACCENT = "#F5F0E8"

# 封面配置：中文书名、英文书名、装饰主色、装饰元素描述
BOOKS = {
    "self_intro": {
        "zh": "《这是我》",
        "en": "This Is Me",
        "sub_zh": "身体认知绘本",
        "sub_en": "A Book of Body Parts",
        "accent": "#FFE4C2",
        "icon": "body",
    },
    "dream_job": {
        "zh": "《我长大想做什么》",
        "en": "My Dream Job",
        "sub_zh": "职业想象绘本",
        "sub_en": "A Book of Future Careers",
        "accent": "#D4E9FF",
        "icon": "job",
    },
    "color_recognition": {
        "zh": "《认识颜色》",
        "en": "My First Colors",
        "sub_zh": "颜色认知绘本",
        "sub_en": "A Book of Colors",
        "accent": "#FFF0C2",
        "icon": "color",
    },
}

SIZE = 1254


def get_font(size: int) -> ImageFont.FreeTypeFont:
    """获取支持中文的字体，按优先级尝试。"""
    candidates = [
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/STHeiti Light.ttc",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


def draw_rounded_rect(draw: ImageDraw.Draw, xy, radius, fill):
    """绘制圆角矩形。"""
    draw.rounded_rectangle(xy, radius=radius, fill=fill)


def draw_star(draw: ImageDraw.Draw, center, radius, fill, points=5):
    """绘制五角星。"""
    import math

    cx, cy = center
    polygon = []
    for i in range(points * 2):
        angle = math.pi / 2 + i * math.pi / points
        r = radius if i % 2 == 0 else radius / 2
        polygon.append((cx + r * math.cos(angle), cy - r * math.sin(angle)))
    draw.polygon(polygon, fill=fill)


def draw_body_icon(draw: ImageDraw.Draw, cx: int, cy: int):
    """绘制简单的身体认知主题装饰。"""
    # 头部
    draw.ellipse([cx - 60, cy - 90, cx + 60, cy + 10], fill="#FFD8B8", outline=BRAND_ORANGE, width=4)
    # 眼睛
    draw.ellipse([cx - 25, cy - 45, cx - 5, cy - 25], fill=BRAND_TEXT)
    draw.ellipse([cx + 5, cy - 45, cx + 25, cy - 25], fill=BRAND_TEXT)
    # 微笑
    draw.arc([cx - 20, cy - 20, cx + 20, cy + 10], start=0, end=180, fill=BRAND_ORANGE, width=4)
    # 身体
    draw.ellipse([cx - 90, cy + 20, cx + 90, cy + 140], fill=BRAND_ORANGE)
    # 手
    draw.ellipse([cx - 130, cy + 40, cx - 80, cy + 90], fill="#FFD8B8")
    draw.ellipse([cx + 80, cy + 40, cx + 130, cy + 90], fill="#FFD8B8")


def draw_job_icon(draw: ImageDraw.Draw, cx: int, cy: int):
    """绘制简单的职业主题装饰：火箭。"""
    # 火箭主体
    draw.ellipse([cx - 50, cy - 90, cx + 50, cy + 60], fill="#E8F4FF", outline=BRAND_ORANGE, width=4)
    # 窗户
    draw.ellipse([cx - 25, cy - 50, cx + 25, cy - 5], fill="#BFE0FF", outline=BRAND_ORANGE, width=3)
    # 尾翼
    draw.polygon([(cx - 50, cy + 30), (cx - 90, cy + 90), (cx - 50, cy + 70)], fill=BRAND_ORANGE)
    draw.polygon([(cx + 50, cy + 30), (cx + 90, cy + 90), (cx + 50, cy + 70)], fill=BRAND_ORANGE)
    # 火焰
    draw.polygon([(cx - 20, cy + 60), (cx + 20, cy + 60), (cx, cy + 120)], fill="#FFAA55")


def draw_color_icon(draw: ImageDraw.Draw, cx: int, cy: int):
    """绘制颜色主题装饰：调色盘。"""
    # 外圈
    draw.ellipse([cx - 110, cy - 110, cx + 110, cy + 110], fill="#FFFFFF", outline=BRAND_ACCENT, width=4)
    # 彩色扇形（用椭圆+遮罩简化）
    colors = ["#FF6B6B", "#FFB347", "#FFD700", "#90EE90", "#87CEEB", "#DDA0DD"]
    import math

    for i, color in enumerate(colors):
        angle_start = -90 + i * (360 / len(colors))
        angle_end = -90 + (i + 1) * (360 / len(colors))
        # 绘制扇形近似：使用多边形
        polygon = [(cx, cy)]
        for j in range(int(angle_start), int(angle_end) + 1, 3):
            rad = math.radians(j)
            polygon.append((cx + 95 * math.cos(rad), cy + 95 * math.sin(rad)))
        polygon.append((cx, cy))
        draw.polygon(polygon, fill=color)
    # 内圈白色
    draw.ellipse([cx - 35, cy - 35, cx + 35, cy + 35], fill="#FFFFFF", outline=BRAND_ACCENT, width=3)
    # 画笔
    draw.rounded_rectangle([cx + 40, cy - 100, cx + 60, cy - 20], radius=8, fill="#F28C28")
    draw.ellipse([cx + 35, cy - 115, cx + 65, cy - 85], fill="#FFE4C2", outline=BRAND_ORANGE, width=2)


def generate_cover(book_id: str, config: dict) -> Image.Image:
    """生成单本绘本封面。"""
    img = Image.new("RGB", (SIZE, SIZE), BRAND_BG)
    draw = ImageDraw.Draw(img)

    # 顶部装饰带
    draw_rounded_rect(draw, [0, 0, SIZE, 220], radius=0, fill=config["accent"])
    # 底部装饰带
    draw_rounded_rect(draw, [0, SIZE - 120, SIZE, SIZE], radius=0, fill=config["accent"])

    # 装饰星星
    draw_star(draw, (120, 120), 24, BRAND_ORANGE)
    draw_star(draw, (SIZE - 120, 150), 18, BRAND_ORANGE)
    draw_star(draw, (180, SIZE - 80), 16, BRAND_ORANGE)
    draw_star(draw, (SIZE - 180, SIZE - 70), 20, BRAND_ORANGE)

    # 字体
    font_zh = get_font(110)
    font_en = get_font(48)
    font_sub_zh = get_font(42)
    font_sub_en = get_font(32)

    # 中文书名
    zh_text = config["zh"]
    bbox = draw.textbbox((0, 0), zh_text, font=font_zh)
    zh_w = bbox[2] - bbox[0]
    draw.text(((SIZE - zh_w) / 2, 300), zh_text, font=font_zh, fill=BRAND_TEXT)

    # 英文书名
    en_text = config["en"]
    bbox = draw.textbbox((0, 0), en_text, font=font_en)
    en_w = bbox[2] - bbox[0]
    draw.text(((SIZE - en_w) / 2, 430), en_text, font=font_en, fill=BRAND_SUBTEXT)

    # 装饰分隔线
    line_y = 510
    draw.rounded_rectangle([SIZE / 2 - 120, line_y, SIZE / 2 + 120, line_y + 4], radius=2, fill=BRAND_ORANGE)

    # 中文副标题
    sub_zh = config["sub_zh"]
    bbox = draw.textbbox((0, 0), sub_zh, font=font_sub_zh)
    sub_zh_w = bbox[2] - bbox[0]
    draw.text(((SIZE - sub_zh_w) / 2, 560), sub_zh, font=font_sub_zh, fill=BRAND_TEXT)

    # 英文副标题
    sub_en = config["sub_en"]
    bbox = draw.textbbox((0, 0), sub_en, font=font_sub_en)
    sub_en_w = bbox[2] - bbox[0]
    draw.text(((SIZE - sub_en_w) / 2, 620), sub_en, font=font_sub_en, fill=BRAND_SUBTEXT)

    # 主题图标
    icon = config["icon"]
    if icon == "body":
        draw_body_icon(draw, SIZE // 2, 840)
    elif icon == "job":
        draw_job_icon(draw, SIZE // 2, 840)
    elif icon == "color":
        draw_color_icon(draw, SIZE // 2, 840)

    # 底部品牌标识
    font_brand = get_font(28)
    brand_text = "BabyBook · AI 专属定制"
    bbox = draw.textbbox((0, 0), brand_text, font=font_brand)
    brand_w = bbox[2] - bbox[0]
    draw.text(((SIZE - brand_w) / 2, SIZE - 80), brand_text, font=font_brand, fill=BRAND_SUBTEXT)

    return img


def main():
    os.makedirs(os.path.join(TEMPLATES_DIR, "_backup"), exist_ok=True)

    for book_id, config in BOOKS.items():
        book_dir = os.path.join(TEMPLATES_DIR, book_id)
        pages_dir = os.path.join(book_dir, "pages")
        os.makedirs(pages_dir, exist_ok=True)

        # 备份原封面
        for filename in ["cover.png", "pages/0_cover.png"]:
            src = os.path.join(book_dir, filename)
            if os.path.exists(src):
                backup_name = f"{book_id}_{os.path.basename(filename)}"
                backup_path = os.path.join(TEMPLATES_DIR, "_backup", backup_name)
                if not os.path.exists(backup_path):
                    os.rename(src, backup_path)
                    print(f"已备份: {src} -> {backup_path}")

        # 生成新封面
        img = generate_cover(book_id, config)
        img.save(os.path.join(book_dir, "cover.png"), "PNG")
        img.save(os.path.join(pages_dir, "0_cover.png"), "PNG")
        print(f"已生成: {book_id}/cover.png 和 {book_id}/pages/0_cover.png")


if __name__ == "__main__":
    main()
