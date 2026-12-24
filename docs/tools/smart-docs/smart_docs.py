#!/usr/bin/env python3
"""FAMILY SMART DOCS ENGINE 1.0 ECO — offline, Python stdlib only."""
import argparse
import hashlib
import json
import re
from pathlib import Path

SHA = re.compile(r"[0-9a-f]{40}")
NUMBER = re.compile(rb"^#{1,6} (?:\xc2\xa7(\d+)\s+|(?:(\d+)\. ))")
SEP = b"\n---\n\n"
CHECKPOINT = re.compile(r"docs/checkpoints/[A-Za-z0-9_-]+\.md")

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha256(data):
    return hashlib.sha256(data).hexdigest()

def blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode()+data).hexdigest()

def index(data):
    data.decode("utf-8")
    end = data.find(SEP)
    require(data.startswith(b"# Aktualny stan projektu") and end > 0,
            "Nieznany format aktywnego nagłówka")
    entries = []
    pos = 0
    fence = None
    for line in data.splitlines(keepends=True):
        stripped = line.lstrip()
        match = re.match(rb"^(`{3,}|~{3,})(.*)$", stripped.rstrip())
        if match:
            marker, tail = match.groups()
            if fence is None:
                fence = marker
            elif marker[:1] == fence[:1] and len(marker) >= len(fence) and not tail.strip():
                fence = None
        elif fence is None:
            m = NUMBER.match(line)
            if m:
                entries.append({"n": int(m.group(1) or m.group(2)), "start": pos,
                                "title": line.decode().strip()})
        pos += len(line)
    require(entries, "Brak rozpoznanych sekcji")
    numbers = [x["n"] for x in entries]
    require(len(numbers) == len(set(numbers)), "Powielony numer sekcji — ręczna analiza")
    for i, item in enumerate(entries):
        item["end"] = entries[i+1]["start"] if i+1 < len(entries) else len(data)
    return {"sha256": sha256(data), "bytes": len(data), "header_end": end,
            "sections": entries, "last": max(numbers),
            "missing": sorted(set(range(1, max(numbers)+1))-set(numbers))}

def deltas(manifest):
    base, head, cmp = (manifest[k] for k in ("base","head","compare"))
    require(SHA.fullmatch(base) and SHA.fullmatch(head), "Nieprawidłowy SHA")
    require(cmp["base"] == base and cmp["head"] == head
            and cmp["merge_base_commit"]["sha"] == base
            and cmp["status"] in ("ahead","identical") and cmp["behind_by"] == 0
            and not cmp.get("too_large"), "Niepełne/rozbieżne porównanie Git")
    # GitHub compare caps file list at 300: fail closed.
    files = cmp["files"]
    require(len(files) < 300, "Możliwa obcięta lista zmian")
    expected = {}
    for f in files:
        p = f["filename"]
        require(CHECKPOINT.fullmatch(p) and p not in expected
                and f["status"] in ("modified","added") and f["deletions"] == 0,
                f"Zmiana nietypowa: {p}; wymagana ręczna analiza")
        expected[p] = f["status"]
    supplied = manifest["files"]
    require(len(supplied)==len(expected) and set(f["path"] for f in supplied)==set(expected),
            "Brak/nadmiar checkpointów")
    result = []
    for f in sorted(supplied,key=lambda x:x["path"]):
        p = f["path"]
        old,new = f["old"].encode(), f["new"].encode()
        if expected[p] == "added":
            require(not old and f["old_sha"] is None, "Nowy plik z istniejącą bazą")
        else:
            require(blob(old)==f["old_sha"], f"Niezgodny stary blob: {p}")
        require(blob(new)==f["new_sha"] and new.startswith(old) and new!=old,
                f"Nieprawidłowy blob lub historia nie jest append-only: {p}")
        delta = new[len(old):]
        require(not new.lstrip().startswith((b"undefined",b"null")), "Uszkodzony checkpoint")
        result.append({"path":p,"old_sha":f["old_sha"],"new_sha":f["new_sha"],
                       "delta_sha256":sha256(delta),"delta_bytes":len(delta),
                       "delta":delta.decode()})
    return result

def review(master, manifest):
    info, changes = index(master), deltas(manifest)
    return {"master_sha256": info["sha256"],"base":manifest["base"],"head":manifest["head"],
            "next_section":info["last"]+1,
            "changes":[{**{k:v for k,v in c.items() if k!="delta"},
                        "decision":"pending","reason":""} for c in changes]}

def assemble(master, manifest, plan, header, section):
    expected = review(master,manifest)
    require(all(plan.get(k)==expected[k] for k in ("master_sha256","base","head","next_section")),
            "Nieaktualny plan/baza")
    actual = plan["changes"]
    require(len(actual)==len(expected["changes"]), "Niekompletny plan")
    for got,want in zip(actual,expected["changes"]):
        require(all(got.get(k)==v for k,v in want.items() if k not in ("decision","reason")),
                "Plan nie odpowiada dokładnemu diffowi")
        require(got.get("decision") in ("included","deferred") and isinstance(got.get("reason"),str)
                and got["reason"].strip(), "Brak jawnej decyzji dla zmiany")
    require(header.startswith(b"# Aktualny stan projektu") and SEP not in header
            and len(header.strip().splitlines())>=2, "Niepoprawny nowy nagłówek")
    require(section.startswith(f"## {expected['next_section']}. ".encode()),
            "Niepoprawny numer/nagłówek nowej sekcji")
    require(len(section.strip().splitlines())>=2, "Pusta sekcja")
    # Binding provenance to the exact input; semantic completeness still requires human/AI review.
    provenance = ["", "### SMART DOCS — ślad źródeł",
                  f"- MASTER_CONTEXT SHA256: {expected['master_sha256']}",
                  f"- Docs: {expected['base']} → {expected['head']}"]
    for c in actual:
        reason = " ".join(c["reason"].split())
        provenance.append(f"- {c['path']} ({c['new_sha']}; delta SHA256 {c['delta_sha256']}): {c['decision']} — {reason}")
    out = header.rstrip()+SEP+master+b"\n\n"+section.rstrip()+b"\n"+"\n".join(provenance).encode()+b"\n"
    start = len(header.rstrip()+SEP)
    require(out[start:start+len(master)]==master and out.count(master)==1,"Historia zmieniona/powielona")
    after = index(out)
    before = index(master)
    require([x["n"] for x in after["sections"]]==[x["n"] for x in before["sections"]]+[expected["next_section"]],
            "Usunięto/powielono sekcję")
    require(not after["missing"] or after["missing"]==before["missing"],"Powstała luka w indeksie")
    return out

def write_new(path, data):
    with Path(path).open("xb") as f:
        f.write(data)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="cmd", required=True)
    for cmd in ("inspect","prepare","assemble"):
        sp = sub.add_parser(cmd)
        sp.add_argument("master",type=Path)
        if cmd!="inspect":
            sp.add_argument("manifest",type=Path)
        if cmd=="prepare":
            sp.add_argument("output_dir",type=Path)
        if cmd=="assemble":
            for a in ("plan","header","section","output"):
                sp.add_argument(a,type=Path)
        if cmd=="inspect":
            sp.add_argument("--section",type=int)
            sp.add_argument("--header",action="store_true")
    a = p.parse_args()
    master=a.master.read_bytes()
    if a.cmd=="inspect":
        info=index(master)
        if a.header:
            print(master[:info["header_end"]].decode())
        elif a.section is not None:
            hits=[x for x in info["sections"] if x["n"]==a.section]
            require(len(hits)==1,"Nieznana sekcja")
            x=hits[0]; print(master[x["start"]:x["end"]].decode())
        else:
            print(json.dumps(info,ensure_ascii=False,indent=2))
    else:
        manifest=json.loads(a.manifest.read_text())
        if a.cmd=="prepare":
            plan=review(master,manifest)
            changes=deltas(manifest)
            a.output_dir.mkdir(exist_ok=False)
            write_new(a.output_dir/"review.json",json.dumps(plan,ensure_ascii=False,indent=2).encode())
            for i,c in enumerate(changes,1):
                write_new(a.output_dir/f"{i:02d}-{Path(c['path']).stem}.delta.md",c["delta"].encode())
            print(f"PASS: {len(changes)} checkpointów, {sum(c['delta_bytes'] for c in changes)} B nowych treści; decyzje oczekują")
        else:
            result=assemble(master,manifest,json.loads(a.plan.read_text()),a.header.read_bytes(),a.section.read_bytes())
            write_new(a.output,result)
            print(f"PASS: {len(master)} B historii bez zmian; wynik {len(result)} B SHA256 {sha256(result)}")

if __name__=="__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as exc:
        raise SystemExit(f"STOP: {exc}")
