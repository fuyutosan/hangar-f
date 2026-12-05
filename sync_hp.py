# シロタの公式HP（shirota-hp）に出た お知らせ と 新しい作品 を ササノハランドへ写す道具。
# HPを公開する道具（shirota-hp/deploy.py）の終わりから自動で呼ばれる。手で動かしてもよい。
#
# 使い方: python -X utf8 sync_hp.py          読む → news.json と works.json を直す → 変わっていれば公開（git push）
#         python -X utf8 sync_hp.py --dry    何が変わるかを出すだけ（書かない・公開しない）
#         python -X utf8 sync_hp.py --local  書くが 公開はしない
#
# 決まり：
# - お知らせ：HPの News の一覧をそのまま news.json に写す（HP側で出せない言葉の検品が済んでいるもの）。
# - 作品：HPの Works にあって園に無いものだけ、仮の建物として works.json に足す（置き場所・色は仮。あとで人が整える）。
#   園から外すと決めた作品（SKIP）は足さない。いまある作品の文や並びは触らない。
# - 触るのは news.json・works.json・assets/shots/ の絵だけ。プログラムは触らない。
import datetime
import html as htmllib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import urllib.parse

HERE = pathlib.Path(__file__).parent
HP = HERE.parent / "shirota-hp"
HP_URL = "https://shirota.pages.dev/"
WORKS, NEWS = HERE / "works.json", HERE / "news.json"
SKIP = {"pandasanpet.pages.dev", "fable5-torisetsu.pages.dev"}   # 園から外した作品（ころころ・Fable 5のトリセツ）
N_NEWS = 6
JST = datetime.timezone(datetime.timedelta(hours=9))


def text(s):
    return htmllib.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def key(url):
    u = urllib.parse.urlsplit(urllib.parse.urljoin(HP_URL, url))
    return (u.netloc + u.path).rstrip("/").removesuffix("/index.html")


def read_hp():
    html = (HP / "index.html").read_text(encoding="utf-8")
    news = []
    sec = re.search(r'<section[^>]*id="news".*?</section>', html, re.S)
    for m in re.finditer(r'<li[^>]*><a href="([^"]+)"[^>]*><time datetime="(\d{4}-\d{2}-\d{2})">[^<]*</time><span>(.*?)</span></a></li>', sec.group(0) if sec else "", re.S):
        body = re.sub(r'<em class="new".*?</em>', "", m.group(3))
        news.append({"date": m.group(2), "url": urllib.parse.urljoin(HP_URL, htmllib.unescape(m.group(1))), "text": text(body), "new": 'class="new"' in m.group(3)})
    works = []
    for m in re.finditer(r'<li class="work"[^>]*><a href="([^"]+)"[^>]*><img src="([^"]+)"[^>]*>\s*<span class="work__name"[^>]*>(.*?)</span>\s*<span class="work__one"[^>]*>(.*?)</span>', html, re.S):
        name = text(re.sub(r'<em class="new".*?</em>', "", m.group(3)))
        works.append({"url": urllib.parse.urljoin(HP_URL, htmllib.unescape(m.group(1))), "img": m.group(2), "name": name, "one": text(m.group(4))})
    return news, works


def main():
    dry, local = "--dry" in sys.argv, "--local" in sys.argv
    if not (HP / "index.html").exists():
        print("公式HPのフォルダが見つからないので何もしません")
        return 0
    news, hp_works = read_hp()
    # ほかの作業の書きかけ・まだ出していないコミットを巻きこんで公開しない（そのときは書くだけ）
    st = subprocess.run(["git", "-C", str(HERE), "status", "--porcelain", "-b", "--", "works.json", "news.json"], capture_output=True, text=True).stdout.splitlines()
    busy = [l for l in st[1:] if not l.endswith("news.json") or not l.startswith("??")] or not st or subprocess.run(["git", "-C", str(HERE), "rev-list", "--count", "origin/main..HEAD"], capture_output=True, text=True).stdout.strip() != "0"
    if not news and not hp_works:
        print("公式HPから何も読めなかったので何もしません（HPの作りが変わったかも）")
        return 1
    news.sort(key=lambda n: (n["new"], n["date"]), reverse=True)
    new_news = json.dumps({"from": HP_URL, "items": news[:N_NEWS]}, ensure_ascii=False, indent=1) + "\n"

    data = json.loads(WORKS.read_text(encoding="utf-8"))
    have = {key(w["url"]) for w in data["works"]} | {key(data["park"]["url"])}
    ids = {w["id"] for w in data["works"]}
    today = datetime.datetime.now(JST).date().isoformat()
    added = []
    for h in hp_works:
        k = key(h["url"])
        if k in have or k.split("/")[0] in SKIP or not re.match(r"https://", h["url"]):
            continue
        wid = re.sub(r"[^a-z0-9]+", "-", k.split("/", 1)[-1].replace(".pages.dev", "").lower()).strip("-") or "hp-work"
        while wid in ids:
            wid += "-2"
        src = (HP / h["img"]).resolve()
        shot = ""
        if src.is_file() and HP.resolve() in src.parents and re.fullmatch(r"[\w.-]+\.(webp|jpg|png)", src.name):
            shot = f"assets/shots/{src.name}"
            if not dry:
                shutil.copyfile(src, HERE / shot)
        w = {"id": wid, "name": h["name"], "land": "play", "kind": "app", "icon": "★", "color": "#ff9a3c", "date": today, "url": h["url"],
             "go": "見にいく", "one": h["one"], "desc": h["one"], "short": h["name"][:8], "push": 2, "auto": True}
        if shot:
            w["shot"] = shot
        data["works"].append(w); ids.add(wid); have.add(k); added.append(w)

    changed = []
    if not NEWS.exists() or NEWS.read_text(encoding="utf-8") != new_news:
        changed.append("news.json")
        if not dry:
            NEWS.write_text(new_news, encoding="utf-8", newline="\n")
    if added:
        changed.append("works.json")
        if not dry:
            WORKS.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print("お知らせ:", len(news[:N_NEWS]), "件 ／ 足した作品:", [w["name"] for w in added] or "なし", "／ 変わったもの:", changed or "なし")
    if added:
        print("※ 足した作品は仮の建物（遊ぶ・オレンジ・公開日はきょう）。置き場所・色・公開日は works.json で整えてね")
    if dry or local or not changed:
        return 0
    if busy:
        print("手元に書きかけか まだ出していない変更があるので 公開はしません（次に園を公開するときにいっしょに出ます）")
        return 0
    git = lambda *a: subprocess.run(["git", "-C", str(HERE), *a])
    git("add", "news.json", "works.json", "assets/shots")
    if git("diff", "--cached", "--quiet").returncode == 0:
        return 0
    msg = "公式HPのお知らせを写す" + ("（作品を追加: " + "・".join(w["name"] for w in added) + "）" if added else "")
    if git("commit", "-m", msg, "--", "news.json", "works.json", "assets/shots").returncode:
        return 1
    if git("push", "origin", "HEAD:main").returncode == 0:
        return 0
    # GitHub側に先の更新があると弾かれる（整備記録の自動転記など）。取りこんでから1回だけ出し直す
    if git("pull", "--rebase", "--autostash", "origin", "main").returncode:
        git("rebase", "--abort")
        return 1
    return git("push", "origin", "HEAD:main").returncode


if __name__ == "__main__":
    sys.exit(main())
