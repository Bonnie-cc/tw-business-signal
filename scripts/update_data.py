#!/usr/bin/env python3
"""下載國發會公開數據，檢查後寫成 data/data.js。只用 Python 內建套件。

  python3 scripts/update_data.py                          從政府資料開放平臺抓最新檔案
  python3 scripts/update_data.py --zip 檔案 --csv 檔案     改用已下載的檔案

任何一項檢查不過就停止，不會動到現有的 data/data.js。
"""
import argparse, csv, io, json, sys, time, urllib.parse, urllib.request, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT, PARTS = ROOT / "data/data.js", ROOT / "data/components.json"
API = "https://data.gov.tw/api/v2/rest/dataset/"
MAIN = "景氣指標與燈號.csv"
COLS = {"leading": "領先指標不含趨勢指數", "coincident": "同時指標不含趨勢指數", "lagging": "落後指標不含趨勢指數"}
SCORE, LIGHT = "景氣對策信號綜合分數", "景氣對策信號"
BANDS = [(16, "藍"), (22, "黃藍"), (31, "綠"), (37, "黃紅"), (45, "紅")]
PARTS_CSV = {"leading": "領先指標構成項目.csv", "coincident": "同時指標構成項目.csv", "lagging": "落後指標構成項目.csv"}
PREFIX = "window.DATA = "


def need(ok, msg):
    if not ok:
        raise ValueError(msg)


def get(url):
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (tw-business-signal updater)"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except OSError:
            if i == 2:
                raise
            time.sleep(10 * (i + 1))


def download(dataset, fmt):
    """下載網址可能更換，所以每次都先向平臺查最新網址。"""
    info = json.loads(get(f"{API}{dataset}"))
    urls = [d["resourceDownloadUrl"] for d in info["result"]["distribution"] if d["resourceFormat"].upper() == fmt]
    need(urls, f"資料集 {dataset} 找不到 {fmt} 檔")
    p = urllib.parse.urlsplit(urls[0])
    need(p.scheme == "https" and (p.hostname or "").endswith(".gov.tw"), f"下載網址不是政府網站：{urls[0]}")
    return get(urls[0])


def table(raw, cols):
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    need(rows, "檔案沒有內容")
    missing = [c for c in cols if c not in rows[0]]
    need(not missing, f"缺少欄位：{missing}")
    return rows


def series(rows, col, lo, hi, digits):
    """取出一欄；開頭和結尾可以沒有數據，中間不行。"""
    pts = [(r["Date"].strip(), (r[col] or "").strip()) for r in rows]
    blank = ("", "-")
    while pts and pts[0][1] in blank:
        pts.pop(0)
    while pts and pts[-1][1] in blank:
        pts.pop()
    need(pts, f"{col} 沒有數據")
    y, m = int(pts[0][0][:4]), int(pts[0][0][4:])
    values = []
    for i, (d, v) in enumerate(pts):
        k = y * 12 + m - 1 + i
        need(d == f"{k // 12}{k % 12 + 1:02d}", f"{col} 月份不連續：{d}")
        x = float(v)
        need(lo <= x <= hi, f"{col} {d} 數值不合理：{v}")
        values.append(round(x, digits) if digits else int(x))
    return {"start": f"{y}-{m:02d}", "values": values}


def last(s):
    y, m = map(int, s["start"].split("-"))
    k = y * 12 + m - 2 + len(s["values"])
    return f"{k // 12}-{k % 12 + 1:02d}"


def detail(raw, latest):
    """領先、同時、落後指標的構成項目，只留近 5 年。欄名含基期年，會改版，所以不寫死。"""
    rows = table(raw, ["Date"])[-61:]
    out = []
    for col in [c for c in rows[0] if c and c != "Date"]:
        s = series(rows, col, -1e6, 1e13, 3)
        need(int(latest[:4]) * 12 + int(latest[5:]) - int(last(s)[:4]) * 12 - int(last(s)[5:]) <= 6, f"{col} 太久沒更新：{last(s)}")
        out.append({"name": col.rsplit("(", 1)[0], "unit": col.rsplit("(", 1)[1].rstrip(")") if "(" in col else "", **s})
    need(out, "沒有構成項目")
    return out


def build(zip_raw, csv_raw):
    z = zipfile.ZipFile(io.BytesIO(zip_raw))
    main = table(z.read(MAIN), ["Date", SCORE, LIGHT, *COLS.values()])
    pmi = table(csv_raw, ["Date", "PMI", "NMI"])
    for r in main:
        if r[SCORE].strip() not in ("", "-"):
            want = next(n for hi, n in BANDS if int(r[SCORE]) <= hi)
            need(r[LIGHT].strip() == want, f"{r['Date']} 分數 {r[SCORE]} 和燈號 {r[LIGHT]} 不符")
    out = {"score": series(main, SCORE, 9, 45, 0), "series": {k: series(main, c, 50, 150, 2) for k, c in COLS.items()}}
    out["series"]["pmi"] = series(pmi, "PMI", 0, 100, 1)
    out["series"]["nmi"] = series(pmi, "NMI", 0, 100, 1)
    months = {last(out["score"])} | {last(out["series"][k]) for k in COLS}
    need(len(months) == 1, f"景氣指標的最新月份不一致：{sorted(months)}")
    out["detail"] = {k: detail(z.read(f), last(out["score"])) for k, f in PARTS_CSV.items()}
    parts = json.loads(PARTS.read_text("utf-8"))
    out["components"], out["nextSignal"] = {"month": parts["month"], "items": parts["items"]}, parts["nextSignal"]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zip"), ap.add_argument("--csv")
    a = ap.parse_args()
    new = build(Path(a.zip).read_bytes() if a.zip else download(6099, "ZIP"),
                Path(a.csv).read_bytes() if a.csv else download(6100, "CSV"))
    text = PREFIX + json.dumps(new, ensure_ascii=False, separators=(",", ":")).replace('"series":', '\n"series":') + ";\n"
    if OUT.exists():
        old_text = OUT.read_text("utf-8")
        old = json.loads(old_text[len(PREFIX):].rstrip().rstrip(";"))
        for name, o, n in [("分數", old["score"], new["score"])] + [(k, old["series"][k], new["series"][k]) for k in new["series"] if old["series"].get(k)]:
            need(last(n) >= last(o), f"{name} 比現有數據舊：{last(n)} < {last(o)}")
        if text == old_text:
            print("數據沒有變動")
            return
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(text, "utf-8")
    tmp.replace(OUT)
    print(f"已更新：景氣指標到 {last(new['score'])}，PMI 到 {last(new['series']['pmi'])}，NMI 到 {last(new['series']['nmi'])}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        sys.exit(f"更新失敗，保留現有數據：{type(e).__name__}: {e}")
