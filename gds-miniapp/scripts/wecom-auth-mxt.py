# -*- coding: utf-8 -*-
"""用伪终端跑 wecom-cli auth init --manual，自动录入 Bot ID / Secret 到独立配置目录。"""
import os, time, sys
from winpty import PtyProcess

env = os.environ.copy()
env["WECOM_CLI_CONFIG_DIR"] = r"C:\Users\Lenovo\.config\wecom-mxt"

p = PtyProcess.spawn(["wecom-cli", "auth", "init", "--manual"], env=env)
BOT_ID = "aibMmNvLMP2UAAm0CoiuyHerQBX9sN2mil8"
SECRET = "l6guzplttAepktsl9jfNBQ8bSEDWyaarsMM8btOAGRl"

buf = ""
answers = [BOT_ID, SECRET]
sent = 0
deadline = time.time() + 60
while time.time() < deadline and p.isalive():
    try:
        chunk = p.read(4096)
    except EOFError:
        break
    except Exception:
        time.sleep(0.2)
        continue
    if chunk:
        buf += chunk
        # 每出现一个提示符类输出就送下一行答案
        if sent < len(answers) and (":" in chunk or "?" in chunk or "ID" in chunk or "Secret" in chunk):
            p.write(answers[sent] + "\r\n")
            sent += 1
    else:
        time.sleep(0.2)
# 收尾读
time.sleep(2)
try:
    rest = p.read(4096)
    buf += rest
except Exception:
    pass
print(buf[-3000:])
print("--- exit:", p.exitstatus if not p.isalive() else "still alive")
