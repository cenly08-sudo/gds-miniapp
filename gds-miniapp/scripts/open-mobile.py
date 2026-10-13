# -*- coding: utf-8 -*-
"""以手机尺寸窗口打开耕读社 H5（headful），用户直接看效果；关窗即退出。"""
import os
import time
from playwright.sync_api import sync_playwright

CHROME = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium-1243\chrome-win64\chrome.exe"
)
URL = "http://localhost:5173/#/pages/index/index"

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=CHROME,
        headless=False,
        args=["--window-size=430,920", "--window-position=240,40"],
    )
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
        locale="zh-CN",
    )
    page = ctx.new_page()
    page.goto(URL, wait_until="load", timeout=30000)
    print("mobile window opened, waiting for user to close...")
    try:
        while browser.is_connected():
            time.sleep(2)
    except Exception:
        pass
    print("window closed, exit.")
