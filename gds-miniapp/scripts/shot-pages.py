# -*- coding: utf-8 -*-
"""用 playwright 截 H5 dev server 各页面（手机视口 390x844），输出到 gds-miniapp/shots/"""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173/#"
OUT = os.path.join(os.path.dirname(__file__), "..", "shots")
os.makedirs(OUT, exist_ok=True)

CHROME = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium-1243\chrome-win64\chrome.exe"
)

PAGES = [
    ("home", "/pages/index/index"),
    ("plaza", "/pages/plaza/plaza"),
    ("food", "/pages/food/index/food-index"),
    ("food-detail", "/pages/food/detail/food-detail?id=f3001"),
    ("yard", "/pages/yard/index/yard-index"),
    ("yard-immersive", "/pages/yard/immersive/yard-immersive?id=y4001"),
    ("order-list", "/pages/order/list/order-list"),
    ("mine", "/pages/mine/mine"),
    ("cs-chat", "/pages/cs/chat/cs-chat"),
    ("search", "/pages/search/search"),
    ("message", "/pages/message/message"),
    ("rank", "/pages/rank/rank"),
    ("space", "/pages/space/space"),
    ("mgmt-dashboard", "/pages/mgmt/dashboard/mgmt-dashboard"),
    ("mgmt-analytics", "/pages/mgmt/analytics/mgmt-analytics"),
]


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME, headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
            locale="zh-CN",
        )
        page = ctx.new_page()
        for name, path in PAGES:
            url = BASE + path
            try:
                page.goto(url, wait_until="load", timeout=20000)
                page.wait_for_timeout(2500)
                fp = os.path.join(OUT, f"{name}.png")
                page.screenshot(path=fp)
                print(f"OK {name} -> {fp}")
            except Exception as e:
                print(f"FAIL {name}: {e}")
        browser.close()


if __name__ == "__main__":
    main()
