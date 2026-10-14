# -*- coding: utf-8 -*-
"""验证小院搜索跳转：yard-index 点搜索栏 -> search?tab=yard，再带关键词搜一次。"""
import os
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/#"
OUT = os.path.join(os.path.dirname(__file__), "..", "shots")
CHROME = os.path.expandvars(r"%LOCALAPPDATA%\ms-playwright\chromium-1243\chrome-win64\chrome.exe")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True,
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale="zh-CN")
    page = ctx.new_page()

    # 1) 直达搜索页（带 tab=yard），模拟从小院页跳入
    page.goto(BASE + "/pages/search/search?tab=yard", wait_until="load", timeout=20000)
    page.wait_for_timeout(2000)
    page.screenshot(path=os.path.join(OUT, "verify-yard-search-entry.png"))
    print("OK entry")

    # 2) 输入「书院」并搜索
    page.fill("input", "书院")
    page.keyboard.press("Enter")
    page.wait_for_timeout(2500)
    page.screenshot(path=os.path.join(OUT, "verify-yard-search-shuyuan.png"))
    print("OK search 书院")

    browser.close()
