"""Run python3 -m unittest discover -s docs/tools/smart-docs -v (synthetic fixtures)."""
import copy
import unittest
from smart_docs import index, deltas, review, assemble, blob, SEP

B,H="a"*40,"b"*40
MASTER=b"# Aktualny stan projektu test\n\nStan.\n"+SEP+b"# 0. Start\nContent\n# \xc2\xa71 rozdzial\n## 2. Last\n"
HEADER=b"# Aktualny stan projektu test 2\n\nNowy stan."
SECTION=b"## 3. Pilot\nTest."
PATH="docs/checkpoints/TEST.md"
def fixture():
    old,new=b"# Test\n",b"# Test\nNowa informacja\n"
    return {"base":B,"head":H,"compare":{"base":B,"head":H,"merge_base_commit":{"sha":B},
        "status":"ahead","behind_by":0,"files":[{"filename":PATH,"status":"modified","deletions":0}]},
        "files":[{"path":PATH,"old":old.decode(),"new":new.decode(),"old_sha":blob(old),"new_sha":blob(new)}]}
def approved(master=MASTER,m=None):
    m=m or fixture(); r=review(master,m)
    for c in r["changes"]: c.update(decision="included",reason="Test reviewed")
    return r
class SmartDocs(unittest.TestCase):
    def test_index_variants(self):
        self.assertEqual([x["n"] for x in index(MASTER)["sections"]],[0,1,2])
    def test_fenced_heading_ignored(self):
        self.assertEqual(index(MASTER+b"\n```\n## 50. fake\n```\n")["last"],2)
    def test_duplicate(self):
        with self.assertRaises(ValueError): index(MASTER+b"\n# 2. duplicate\n")
    def test_unknown_header(self):
        with self.assertRaises(ValueError): index(b"bad")
    def test_delta(self):
        self.assertEqual(deltas(fixture())[0]["delta"],"Nowa informacja\n")
    def test_missing(self):
        m=fixture();m["files"]=[]
        with self.assertRaises(ValueError): deltas(m)
    def test_wrong_blob(self):
        m=fixture();m["files"][0]["new_sha"]="f"*40
        with self.assertRaises(ValueError): deltas(m)
    def test_edit_history(self):
        m=fixture();m["files"][0].update(new="replaced",new_sha=blob(b"replaced"))
        with self.assertRaises(ValueError): deltas(m)
    def test_diverged(self):
        m=fixture();m["compare"]["behind_by"]=1
        with self.assertRaises(ValueError): deltas(m)
    def test_delete(self):
        m=fixture();m["compare"]["files"][0]["deletions"]=1
        with self.assertRaises(ValueError): deltas(m)
    def test_rename(self):
        m=fixture();m["compare"]["files"][0]["status"]="renamed"
        with self.assertRaises(ValueError): deltas(m)
    def test_unknown_path(self):
        m=fixture();m["compare"]["files"][0]["filename"]="src/App.js"
        with self.assertRaises(ValueError): deltas(m)
    def test_truncated(self):
        m=fixture();m["compare"]["too_large"]=True
        with self.assertRaises(ValueError): deltas(m)
    def test_preserve_exact(self):
        result=assemble(MASTER,fixture(),approved(),HEADER,SECTION)
        self.assertEqual(result.count(MASTER),1)
        self.assertEqual(index(result)["last"],3)
    def test_unreviewed(self):
        m=fixture()
        with self.assertRaises(ValueError): assemble(MASTER,m,review(MASTER,m),HEADER,SECTION)
    def test_stale_master(self):
        with self.assertRaises(ValueError): assemble(MASTER+b"\n",fixture(),approved(),HEADER,SECTION)
    def test_wrong_section(self):
        with self.assertRaises(ValueError): assemble(MASTER,fixture(),approved(),HEADER,b"## 2. Wrong\nTest.")
    def test_injected_section(self):
        with self.assertRaises(ValueError): assemble(MASTER,fixture(),approved(),HEADER,SECTION+b"\n## 9. Unexpected\n")
    def test_changed_plan(self):
        r=approved();r["changes"][0]["delta_sha256"]="0"*64
        with self.assertRaises(ValueError): assemble(MASTER,fixture(),r,HEADER,SECTION)
    def test_deferred_with_reason(self):
        r=approved();r["changes"][0].update(decision="deferred",reason="Final meter; next normal documentation")
        self.assertIn(b"deferred",assemble(MASTER,fixture(),r,HEADER,SECTION))
    def test_deferred_no_reason(self):
        r=approved();r["changes"][0].update(decision="deferred",reason="")
        with self.assertRaises(ValueError): assemble(MASTER,fixture(),r,HEADER,SECTION)
    def test_new_checkpoint(self):
        m=fixture();m["compare"]["files"][0]["status"]="added";m["files"][0].update(old="",old_sha=None)
        self.assertEqual(deltas(m)[0]["delta"],m["files"][0]["new"])
if __name__=="__main__": unittest.main()
