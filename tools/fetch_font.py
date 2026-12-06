import io, os, sys, tarfile, urllib.request
root = r"E:/users/桌面/桌面文件夹/个人/个人网站/caelus-site"
out = os.path.join(root, "public", "fonts", "anton-latin-400-normal.woff2")
os.makedirs(os.path.dirname(out), exist_ok=True)
urls = [
    "https://registry.npmmirror.com/@fontsource/anton/-/anton-5.0.8.tgz",
    "https://registry.npmjs.org/@fontsource/anton/-/anton-5.0.8.tgz",
]
for u in urls:
    try:
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(req, timeout=60).read()
        tf = tarfile.open(fileobj=io.BytesIO(data), mode="r:gz")
        member = [m for m in tf.getmembers() if m.name.endswith("anton-latin-400-normal.woff2")][0]
        blob = tf.extractfile(member).read()
        if blob[:4] != b"wOF2":
            print("BAD SIGNATURE", u); continue
        open(out, "wb").write(blob)
        print("OK", u, len(blob), "bytes ->", out)
        break
    except Exception as e:
        print("FAIL", u, repr(e))
