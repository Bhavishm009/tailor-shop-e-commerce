import subprocess, sys, xml.etree.ElementTree as ET, re, time
def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, encoding="utf-8", errors="replace")
def tree():
    adb("shell", "uiautomator", "dump", "/sdcard/window.xml")
    raw=adb("shell", "cat", "/sdcard/window.xml")
    return ET.fromstring(raw)
root=tree()
if len(sys.argv)==1:
    for n in root.iter("node"):
        a=n.attrib
        if a.get("text") or a.get("content-desc"):
            print(a.get("bounds"), a.get("text") or a.get("content-desc"))
else:
    term=sys.argv[1].lower()
    matches=[n for n in root.iter("node") if (n.get("text","").lower()==term or n.get("content-desc","").lower()==term)]
    if not matches:
        print("No exact match",term); sys.exit(1)
    a=matches[0].attrib
    x1,y1,x2,y2=map(int,re.findall(r"\d+",a["bounds"]))
    if x2 <= x1 or y2 <= y1:
        print("Element is outside the visible screen", term); sys.exit(1)
    adb("shell","input","tap",str((x1+x2)//2),str((y1+y2)//2))
    if len(sys.argv) > 2:
        adb("shell","input","text",sys.argv[2].replace(" ", "%s"))
        adb("shell","input","keyevent","4")
    print("Tapped",term)
