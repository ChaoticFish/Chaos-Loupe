#!/usr/bin/env python3
"""Chaos Loupe package builder.

  python3 build.py [--no-minify] [--no-release]

Reads the version from pkg_chaosloupe.xml, checks it is the same in every
manifest, asset file and source header (and has a README changelog entry),
checks CSS property order, builds the two child zips, the package zip and a
source zip into dist/, then, if the cfd-updates folder is present, calls
cfd_update.release() to write the update-server XML.

cfd-updates is found through $CFD_UPDATES, else the sibling folder ../cfd-updates.
Writes .min.css / .min.js next to the system plugin's CSS and JS (needs: pip install rjsmin rcssmin);
Joomla serves them when debug is off. --no-minify skips that.
"""
import os, re, sys, zipfile, argparse, importlib.util
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
PKG = "pkg_chaosloupe"
CHILDREN = [
    ("plg_system_chaosloupe", "chaosloupe.xml"),
    ("plg_editors-xtd_chaosloupe", "chaosloupe.xml"),
]
# Files whose header must carry "@version X" (or, for the manifests, <version>).
HEADER_EXT = {".php", ".js", ".css"}
SKIP_DIRS = {"dist", "fonts", "__pycache__"}
# CSS that must keep properties sorted a-z. The button CSS is rewritten in Stage 3, so it only warns.
CSS_STRICT = ["plg_system_chaosloupe/media/css/chaosloupe.css"]
CSS_WARN = []
POPUP_JS = "plg_editors-xtd_chaosloupe/media/js/insert-image.js"
MINIFY = ["plg_system_chaosloupe/media/css/chaosloupe.css", "plg_system_chaosloupe/media/js/chaosloupe.js"]
errors, warnings = [], []


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def manifest_version(p):
    return (ET.fromstring(read(p).encode("utf-8")).findtext("version") or "").strip()


def check_versions():
    version = manifest_version(PKG + ".xml")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        errors.append(f"{PKG}.xml: bad version {version!r}")
        return version
    for child, xml in CHILDREN:
        v = manifest_version(f"{child}/{xml}")
        if v != version:
            errors.append(f"{child}/{xml}: version {v}, package is {version}")
    for base in [""] + [c for c, _ in CHILDREN]:
        for dp, dns, fns in os.walk(os.path.join(ROOT, base) if base else ROOT):
            rel_dp = os.path.relpath(dp, ROOT)
            if not base and rel_dp != ".":
                dns[:] = []                      # top level only for the package itself
            dns[:] = [d for d in dns if d not in SKIP_DIRS]
            for fn in fns:
                ext = os.path.splitext(fn)[1]
                rel = os.path.normpath(os.path.join(rel_dp, fn))
                if fn.endswith((".min.js", ".min.css")):
                    continue
                if ext in HEADER_EXT or rel.endswith("media/demo/index.html"):
                    m = re.search(r"@version\s+(\S+)", read(rel))
                    if not m:
                        errors.append(f"{rel}: no @version in the header")
                    elif m.group(1) != version:
                        errors.append(f"{rel}: header says {m.group(1)}, release is {version}")
    for rel in ("README.md",):
        if not re.search(rf"^#+\s*{re.escape(version)}\b", read(rel), re.M):
            errors.append(f"{rel}: no changelog entry for {version}")
    return version


def check_css():
    for group, sink in ((CSS_STRICT, errors), (CSS_WARN, warnings)):
        for rel in group:
            txt = re.sub(r"/\*.*?\*/", "", read(rel), flags=re.S)
            for sel, body in re.findall(r"(?m)^([^{}@\n][^{}]*)\{([^{}]*)\}", txt):
                props = [d.split(":", 1)[0].strip() for d in body.split(";") if ":" in d]
                props = [p for p in props if not p.startswith("--")]
                if props != sorted(props):
                    sink.append(f"{rel}: properties out of order in {sel.strip()[:50]}")
                    break


def check_popup_css():
    m = re.search(r"const CSS = `\n(.*?)`;", read(POPUP_JS), re.S)
    if not m:
        errors.append(f"{POPUP_JS}: embedded CSS block not found")
        return
    txt = re.sub(r"/\*.*?\*/", "", m.group(1), flags=re.S)
    for sel, body in re.findall(r"(?m)^([^{}@\n][^{}]*)\{([^{}]*)\}", txt):
        props = [d.split(":", 1)[0].strip() for d in body.split(";") if ":" in d]
        props = [p for p in props if not p.startswith("--")]
        if props != sorted(props):
            errors.append(f"{POPUP_JS}: embedded CSS properties out of order in {sel.strip()[:50]}")
            break


def minify(version):
    try:
        import rjsmin, rcssmin
    except ImportError:
        errors.append("minify needs: pip install rjsmin rcssmin (or run with --no-minify)")
        return
    for rel in MINIFY:
        src = os.path.join(ROOT, rel)
        out = re.sub(r"\.(css|js)$", r".min.\1", src)
        data = read(rel)
        mini = (rcssmin.cssmin if rel.endswith(".css") else rjsmin.jsmin)(data)
        banner = f"/*! Chaos Loupe {version} | GPL-2.0-or-later | https://chaoticfishdesign.com */\n"
        with open(out, "w", encoding="utf-8", newline="\n") as f:
            f.write(banner + mini.strip() + "\n")


def add_tree(z, base, prefix="", skip=()):
    for dp, dns, fns in os.walk(base):
        dns[:] = sorted(d for d in dns if d not in ("dist", "__pycache__"))
        for fn in sorted(fns):
            full = os.path.join(dp, fn)
            rel = os.path.relpath(full, base).replace(os.sep, "/")
            if rel in skip:
                continue
            z.write(full, prefix + rel)


def build_zips(version):
    os.makedirs(DIST, exist_ok=True)
    pk = os.path.join(ROOT, "_packages")
    os.makedirs(pk, exist_ok=True)
    for child, _ in CHILDREN:
        with zipfile.ZipFile(os.path.join(pk, child + ".zip"), "w", zipfile.ZIP_DEFLATED) as z:
            add_tree(z, os.path.join(ROOT, child), skip=("README.md",))
    pkg_zip = os.path.join(DIST, f"{PKG}-{version}.zip")
    with zipfile.ZipFile(pkg_zip, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(ROOT, PKG + ".xml"), PKG + ".xml")
        z.write(os.path.join(ROOT, "script.php"), "script.php")
        add_tree(z, os.path.join(ROOT, "language"), "language/")
        for child, _ in CHILDREN:
            z.write(os.path.join(pk, child + ".zip"), f"packages/{child}.zip")
    src_zip = os.path.join(DIST, f"{PKG}-{version}-source.zip")
    with zipfile.ZipFile(src_zip, "w", zipfile.ZIP_DEFLATED) as z:
        for dp, dns, fns in os.walk(ROOT):
            dns[:] = sorted(d for d in dns if d not in ("dist", "__pycache__", "_packages", ".git", "docs"))
            for fn in sorted(fns):
                full = os.path.join(dp, fn)
                z.write(full, os.path.join(PKG, os.path.relpath(full, ROOT)))
    return pkg_zip, src_zip


def release(pkg_zip):
    folder = os.environ.get("CFD_UPDATES") or os.path.join(os.path.dirname(ROOT), "cfd-updates")
    script = os.path.join(folder, "cfd_update.py")
    if not os.path.isfile(script):
        print(f"cfd-updates not found at {folder}; skipped the update-server XML.")
        return
    spec = importlib.util.spec_from_file_location("cfd_update", script)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    try:
        out, sha, stability, n = mod.release(PKG, pkg_zip)
        print(f"update XML: {out}/{PKG}.xml ({stability}, sha256 {sha[:12]}...); cfd.xml lists {n}")
    except mod.Fail as e:
        print(f"update server: {e}", file=sys.stderr)
        errors.append("cfd_update.release failed (the package zip itself was built)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--no-minify", action="store_true")
    ap.add_argument("--no-release", action="store_true")
    a = ap.parse_args()
    version = check_versions()
    check_css()
    check_popup_css()
    for w in warnings:
        print("warning:", w)
    if errors:
        print("\n".join("error: " + e for e in errors), file=sys.stderr)
        return 1
    if not a.no_minify:
        minify(version)
        if errors:
            print("\n".join("error: " + e for e in errors), file=sys.stderr)
            return 1
    pkg_zip, src_zip = build_zips(version)
    print(f"{PKG} {version}")
    for p in (pkg_zip, src_zip):
        print(f"  {os.path.relpath(p, ROOT)}  {os.path.getsize(p) / 1024:.1f} KB")
    print("Requirements: Joomla 5 or 6, PHP 8.2+")
    if not a.no_release:
        release(pkg_zip)
    if errors:
        print("\n".join("error: " + e for e in errors), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
