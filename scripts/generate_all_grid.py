#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
根据 templates/{book}/pages/1.png ~ 9.png 生成新的 all.png 九宫格预览图，
用于模拟器完成页截图，避免使用旧版含 "宝宝/Babies" 文案的 AI 效果图。
"""

import os
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
BOOKS = ["self_intro", "dream_job", "color_recognition"]


def generate_grid(book_id: str) -> Image.Image:
    pages_dir = os.path.join(TEMPLATES_DIR, book_id, "pages")
    cells = []
    for i in range(1, 10):
        path = os.path.join(pages_dir, f"{i}.png")
        cells.append(Image.open(path).convert("RGBA"))

    # 以第一张小图尺寸为准计算目标尺寸
    cell_w, cell_h = cells[0].size
    target_size = cell_w * 3
    grid = Image.new("RGBA", (target_size, target_size), (255, 255, 255, 255))

    for idx, cell in enumerate(cells):
        row = idx // 3
        col = idx % 3
        x = col * cell_w
        y = row * cell_h
        # 统一缩放到单元格大小（避免单张尺寸不一致导致错位）
        if cell.size != (cell_w, cell_h):
            cell = cell.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        grid.paste(cell, (x, y), cell)

    return grid


def main():
    backup_dir = os.path.join(TEMPLATES_DIR, "_backup")
    os.makedirs(backup_dir, exist_ok=True)

    for book_id in BOOKS:
        output_path = os.path.join(TEMPLATES_DIR, book_id, "all.png")
        if os.path.exists(output_path):
            backup_path = os.path.join(backup_dir, f"{book_id}_all.png")
            if not os.path.exists(backup_path):
                os.rename(output_path, backup_path)
                print(f"已备份: {output_path} -> {backup_path}")

        grid = generate_grid(book_id)
        grid.save(output_path, "PNG")
        print(f"已生成: {output_path} ({grid.size[0]}x{grid.size[1]})")


if __name__ == "__main__":
    main()
