#!/usr/bin/env python3
"""Produce one viral video: Fish TTS -> Whisper -> timeline -> bake blur clips -> Remotion render -> verify.
Usage: python3 scripts/produce.py <slug> [--skip-render]
Serial by design (limited CPU). Resumable: existing voice/captions/baked clips are reused.
"""
import json, os, re, shutil, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path.home() / "workspace/remotion"
HOME = Path.home()
VOICE_ID = "9e717d27976549d29ebffd40f26ea322"
FISH = HOME / "workspace/custom-connectors/custom.fish-audio/bin/fish_audio.py"

def run(cmd, **kw):
    print("+", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)

def norm(w):
    w = unicodedata.normalize("NFKD", w.lower())
    w = "".join(c for c in w if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9ñ]", "", w)

def pascal(slug):
    return "".join(p.capitalize() for p in slug.split("-"))

def main():
    slug = sys.argv[1]
    skip_render = "--skip-render" in sys.argv
    proj = ROOT / "projects" / slug
    manifest = json.loads((proj / "manifest.json").read_text())
    voz_txt = (proj / "voz.txt").read_text().strip()
    words = voz_txt.split()
    print(f"[{slug}] narration words: {len(words)}")
    assert 180 <= len(words) <= 300, "narration word count out of range"

    # 1) Voice
    voice_proj = proj / "voz.mp3"
    voice_pub = ROOT / "public" / f"voice-{slug}.mp3"
    if not voice_proj.exists() or voice_proj.stat().st_size < 10000:
        run(["python3", FISH, "tts", "--text-file", proj / "voz.txt",
             "--reference-id", VOICE_ID, "--model", "s2.1-pro-free",
             "--language", "es", "--format", "mp3", "--output", voice_proj])
    shutil.copy(voice_proj, voice_pub)

    # 2) Whisper word captions
    cap_base = ROOT / "public/captions" / slug
    cap_json = Path(str(cap_base) + ".captions.json")
    if not cap_json.exists() or cap_json.stat().st_mtime < voice_proj.stat().st_mtime:
        env = dict(os.environ, WHISPER_MODEL="medium")
        run(["npm", "run", "transcribe", "--", f"public/voice-{slug}.mp3", f"public/captions/{slug}"],
            cwd=ROOT, env=env)
    captions = json.loads(cap_json.read_text())
    print(f"[{slug}] whisper words: {len(captions)} first={captions[0]} last={captions[-1]}")

    # Caption text fixes: numbers + manifest nameFixes
    fixes = {"10": "DIEZ", "19": "19"}
    fixes.update(manifest.get("nameFixes", {}))
    for c in captions:
        if c["text"] in fixes:
            c["text"] = fixes[c["text"]]

    # 3) Bake segment clips: full clip centred over blurred same-video background (720x1280)
    clips_pub = ROOT / "public" / f"clips-{slug}"
    clips_pub.mkdir(parents=True, exist_ok=True)
    needed = [f"c{i}-{k}" for i in range(1, 6) for k in ("solo", "vs", "incident", "incident2", "consequence")]
    for name in needed:
        src = proj / "clips-cut" / f"{name}.mp4"
        dst = clips_pub / f"{name}.mp4"
        if not src.exists():
            raise SystemExit(f"MISSING CLIP {src}")
        if dst.exists() and dst.stat().st_mtime > src.stat().st_mtime:
            continue
        vf = ("[0:v]split=2[bg][fg];"
              "[bg]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,"
              "boxblur=28:2,eq=brightness=-0.14:saturation=1.25[bgb];"
              "[fg]scale=720:1280:force_original_aspect_ratio=decrease[fgs];"
              "[bgb][fgs]overlay=(W-w)/2:(H-h)/2,fps=30,format=yuv420p[v]")
        run(["ffmpeg", "-y", "-v", "error", "-stream_loop", "-1", "-i", src, "-t", "8", "-filter_complex", vf,
             "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", dst])

    # 4) Timeline from caption cues
    config = build_timeline(slug, manifest, captions)
    (ROOT / "src/videos").mkdir(exist_ok=True)
    (ROOT / "src/videos" / f"{slug}.json").write_text(json.dumps(config, ensure_ascii=False, indent=1))
    regen_registry()
    print(f"[{slug}] duration {config['durationSec']:.1f}s segments {len(config['segments'])}")

    if skip_render:
        return

    # 5) Render
    out = ROOT / "out" / f"{slug}.mp4"
    out.parent.mkdir(exist_ok=True)
    run(["npx", "remotion", "render", "src/index.ts", pascal(slug), str(out),
         "--codec=h264", "--crf=18", "--log=error", "--concurrency=1"], cwd=ROOT)

    # 6) Deliver + verify
    dest = HOME / "workspace/your_files" / slug
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copy(out, dest / f"{slug}.mp4")
    shutil.copy(str(cap_base) + ".words.srt", dest / f"{slug}-palabra-por-palabra.srt")
    if (proj / "guion.md").exists():
        shutil.copy(proj / "guion.md", dest / "guion.md")
    probe = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration,size",
         "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate",
         "-of", "default=noprint_wrappers=1", str(dest / f"{slug}.mp4")], text=True)
    print(probe)
    # verification frames: first frame, hook, case1 solo, case3 incident, close
    frames_dir = dest / "verificacion"
    frames_dir.mkdir(exist_ok=True)
    times = [0, 2.0]
    for b in config["blocks"][1:]:
        times.append(round(b["start"] + 1.0, 2))
    times.append(round(config["durationSec"] - 1.5, 2))
    imgs = []
    for i, t in enumerate(times):
        img = frames_dir / f"f{i}-{t}s.png"
        run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", dest / f"{slug}.mp4",
             "-frames:v", "1", "-vf", "scale=216:384", img])
        imgs.append(img)
    run(["ffmpeg", "-y", "-v", "error", "-pattern_type", "glob", "-i", str(frames_dir / "f*.png"),
         "-vf", f"tile={len(imgs)}x1:padding=4:margin=4", "-frames:v", "1", frames_dir / "contact.jpg"])
    print(f"[{slug}] DONE -> {dest / (slug + '.mp4')}")

def regen_registry():
    vids = sorted((ROOT / "src/videos").glob("*.json"))
    lines = ['import type {ViralConfig} from "../ViralVideo";',
             "// Generated by scripts/produce.py — do not edit by hand."]
    entries = []
    for v in vids:
        var = pascal(v.stem)
        lines.append(f'import {var}Config from "./{v.name}";')
        entries.append(f'  {{id: "{var}", config: {var}Config as unknown as ViralConfig}},')
    lines.append("export const VIDEOS: {id: string; config: ViralConfig}[] = [")
    lines += entries
    lines.append("];")
    (ROOT / "src/videos/registry.ts").write_text("\n".join(lines) + "\n")

def build_timeline(slug, manifest, captions):
    n = len(captions)
    norms = [norm(c["text"]) for c in captions]
    starts = [c["startMs"] / 1000 for c in captions]
    ends = [c["endMs"] / 1000 for c in captions]
    total = ends[-1] + 0.7

    def find(word, after=0):
        for i in range(after, n):
            if norms[i] == word:
                return i
        return None

    case_idx = []
    pos = 0
    for w in ("primero", "segundo", "tercero", "cuarto"):
        i = find(w, pos)
        assert i is not None, f"cue {w} not found in captions: {norms}"
        case_idx.append(i); pos = i + 1
    i = find("peor", pos)
    assert i is not None, "cue peor not found"
    if i > 0 and norms[i - 1] in ("la", "el") and i > 1 and norms[i - 2] == "y":
        i -= 2
    elif i > 0 and norms[i - 1] == "y":
        i -= 1
    case_idx.append(i)

    # close: last "ahora" after case 5 start, else first question word near the end
    close_idx = None
    for i in range(n - 1, case_idx[4], -1):
        if norms[i] == "ahora":
            close_idx = i; break
    if close_idx is None:
        for i in range(case_idx[4] + 8, n):
            if "¿" in captions[i]["text"] or norms[i] in ("cual", "quien"):
                close_idx = max(case_idx[4] + 8, i - 3); break
    if close_idx is None:
        close_idx = n - 8

    bounds = [starts[i] for i in case_idx] + [starts[close_idx], total]
    cases = manifest["cases"]
    assert len(cases) == 5
    blocks = [{"id": "hook", "start": 0, "end": bounds[0],
               "title": manifest["hookTitle"], "sub": manifest["hookSub"],
               "color": "#ff2a2a", "emoji": manifest.get("hookEmoji", "scream")}]
    segments, sfx = [], [{"at": 0, "file": "vine-boom.wav", "volume": 0.45}]

    # Hook montage: 5 incident clips
    hook_dur = bounds[0]
    for k in range(5):
        segments.append({"start": round(hook_dur * k / 5, 2), "end": round(hook_dur * (k + 1) / 5, 2),
                         "clip": f"c{k+1}-incident", "color": "#ff2a2a"})

    for ci, case in enumerate(cases):
        cs, ce = bounds[ci], bounds[ci + 1]
        blocks.append({"id": f"case{ci+1}", "start": cs, "end": ce,
                       "title": case["title"], "sub": case["sub"],
                       "color": case["color"], "emoji": case["emoji"]})
        sfx.append({"at": round(cs, 2), "file": "whoosh.wav", "volume": 0.4})
        i0 = case_idx[ci]
        i1 = (case_idx[ci + 1] if ci < 4 else close_idx)
        # sentence boundaries inside the case (caption ending with . ! ?)
        sent_ends = [j for j in range(i0, i1) if re.search(r"[.!?]$", captions[j]["text"])]
        contra = None
        for j in range(i0, min(i0 + 10, i1)):
            if norms[j] == "contra":
                contra = j; break
        intro_end_idx = sent_ends[0] if sent_ends else min(i0 + 6, i1 - 1)
        intro_end = ends[intro_end_idx]
        if contra is not None and starts[contra] > cs + 0.4:
            segments.append({"start": cs, "end": starts[contra], "clip": f"c{ci+1}-solo",
                             "label": case.get("soloLabel"), "color": case["color"]})
            segments.append({"start": starts[contra], "end": intro_end, "clip": f"c{ci+1}-vs",
                             "label": case.get("vsLabel"), "color": case["color"]})
        else:
            mid = cs + (intro_end - cs) * 0.55
            segments.append({"start": cs, "end": round(mid, 2), "clip": f"c{ci+1}-solo",
                             "label": case.get("soloLabel"), "color": case["color"]})
            segments.append({"start": round(mid, 2), "end": intro_end, "clip": f"c{ci+1}-vs",
                             "label": case.get("vsLabel"), "color": case["color"]})
        # rest: hecho (incident + incident2) then consecuencia
        rest_start = intro_end
        if len(sent_ends) >= 3:
            cons_start = ends[sent_ends[-2]]
        elif len(sent_ends) == 2:
            cons_start = rest_start + (ce - rest_start) * 0.62
        else:
            cons_start = rest_start + (ce - rest_start) * 0.6
        hecho_mid = rest_start + (cons_start - rest_start) * 0.5
        sfx.append({"at": round(rest_start, 2), "file": "whip.wav" if ci % 2 == 0 else "bruh.wav", "volume": 0.38})
        segments.append({"start": rest_start, "end": round(hecho_mid, 2), "clip": f"c{ci+1}-incident",
                         "label": case.get("incidentLabel"), "color": case["color"]})
        segments.append({"start": round(hecho_mid, 2), "end": round(cons_start, 2),
                         "clip": f"c{ci+1}-incident2", "color": case["color"]})
        if ce - cons_start > 3.6:
            cmid = cons_start + (ce - cons_start) * 0.55
            segments.append({"start": round(cons_start, 2), "end": round(cmid, 2),
                             "clip": f"c{ci+1}-consequence", "label": case.get("consequenceLabel"),
                             "color": case["color"]})
            segments.append({"start": round(cmid, 2), "end": ce, "clip": f"c{ci+1}-solo",
                             "color": case["color"]})
        else:
            segments.append({"start": round(cons_start, 2), "end": ce,
                             "clip": f"c{ci+1}-consequence", "label": case.get("consequenceLabel"),
                             "color": case["color"]})

    blocks.append({"id": "close", "start": bounds[5], "end": total,
                   "title": manifest.get("closeTitle", "¿CUÁL FUE LA PEOR?"),
                   "sub": manifest.get("closeSub", "DILO EN COMENTARIOS"),
                   "color": "#ff2a2a", "emoji": "thinking"})
    sfx.append({"at": round(bounds[5], 2), "file": "whoosh.wav", "volume": 0.4})
    close_clips = ["c5-consequence", "c1-incident", "c3-consequence"]
    cd = total - bounds[5]
    for k, clip in enumerate(close_clips):
        segments.append({"start": round(bounds[5] + cd * k / 3, 2),
                         "end": round(bounds[5] + cd * (k + 1) / 3, 2),
                         "clip": clip, "color": "#ff2a2a"})

    # drop labels that are empty, sort, fix tiny gaps/overlaps
    segments = [{k: v for k, v in s.items() if v not in (None, "")} for s in segments]
    segments.sort(key=lambda s: s["start"])
    for a, b in zip(segments, segments[1:]):
        if a["end"] > b["start"]:
            a["end"] = b["start"]
    segments = [s for s in segments if s["end"] - s["start"] >= 0.25]

    keywords = {"PELEAS": "#ff2a2a", "FAMOSOS": "#ffe600", "POLÉMICA": "#ff2a2a",
                "ESCÁNDALO": "#ffe600", "CANCELADO": "#ff2a2a", "CANCELADA": "#ff2a2a",
                "INFIEL": "#ff2a7a", "RIDÍCULO": "#ffe600", "ERROR": "#ff2a2a",
                "CARRERA": "#b6ff00", "PEOR": "#ff2a2a", "NUNCA": "#ff2a2a",
                "MILLONES": "#b6ff00", "DINERO": "#b6ff00"}
    palette = ["#ffe600", "#00e5ff", "#b6ff00", "#ff2a7a", "#ffb300"]
    for ci, case in enumerate(cases):
        for label in (case.get("soloLabel"), case.get("vsLabel")):
            if label:
                for w in re.split(r"[^A-ZÁÉÍÓÚÑ]+", label.upper()):
                    if len(w) > 2 and w not in ("VS", "CONTRA"):
                        keywords.setdefault(w, palette[ci % len(palette)])

    return {"slug": slug, "audio": f"voice-{slug}.mp3", "clipsDir": f"clips-{slug}",
            "durationSec": round(total, 2),
            "captions": [{"text": c["text"], "startMs": c["startMs"], "endMs": c["endMs"]} for c in captions],
            "keywords": keywords, "blocks": blocks, "segments": segments, "sfx": sfx}

if __name__ == "__main__":
    main()
