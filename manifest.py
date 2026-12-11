"""레슨 목록(manifest.js) 만들기: python lessons/manifest.py

이 폴더의 YYYY-MM/*.html 을 훑어 각 페이지의 <meta name="lesson"> 을 모은다.
index.html 은 이 목록을 읽어 월별로 보여 주므로, 레슨 html 을 넣기만 하면 목록에 나온다.
GitHub Pages 배포 때와 tools/lesson.py build 때 실행된다. manifest.js 는 생성물이라 저장소에 넣지 않는다.
"""
import glob
import html
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
META = re.compile(r'<meta name="lesson" content="([^"]*)"')


def build():
    rows = []
    for path in glob.glob(os.path.join(HERE, "[0-9][0-9][0-9][0-9]-[0-9][0-9]", "*.html")):
        with open(path, encoding="utf-8") as f:
            m = META.search(f.read())
        if not m:
            continue
        row = json.loads(html.unescape(m.group(1)))
        row["month"] = os.path.basename(os.path.dirname(path))
        row["path"] = row["month"] + "/" + os.path.basename(path)
        rows.append(row)
    rows.sort(key=lambda r: r["id"])
    with open(os.path.join(HERE, "manifest.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("window.MANIFEST = %s;\n" % json.dumps(rows, ensure_ascii=False, indent=1))
    return rows


if __name__ == "__main__":
    print("-- manifest.js: %d lesson(s)" % len(build()))
