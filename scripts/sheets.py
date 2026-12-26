"""Puts the main review pictures side by side. Run after `pnpm review`. Needs ffmpeg."""
import subprocess, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../review-pack"))
def sheet(out, files, flt, layout):
    n = len(files)
    graph = "".join(f"[{i}]{flt}[v{i}];" for i in range(n)) + "".join(f"[v{i}]" for i in range(n)) + layout
    subprocess.run(["ffmpeg", "-v", "error", "-y", *[a for f in files for a in ("-i", f + ".jpg")], "-filter_complex", graph, "-frames:v", "1", out], check=True)
sheet("phone-screens.png", ["posts-phone-light", "lead-phone-dark", "staff-phone-light", "ask-phone-light", "post-failed-phone-light", "landing-phone-light"], "crop=390:'min(ih,1300)':0:0,pad=390:1300:0:0:white", "hstack=6")
sheet("desktop-screens.png", ["home-desktop-light", "lead-desktop-light", "staff-desktop-dark", "start-desktop-light"], "scale=900:-2,crop=900:'min(ih,720)':0:0,pad=900:720:0:0:white", "xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0")
sheet("walkthrough.png", [f"tour-phone-{i}" for i in range(1, 6)], "null", "hstack=5")
sheet("admin-phone.png", ["sign-in-phone-light", "admin-phone-light", "admin-businesses-phone-light", "admin-business-phone-dark", "admin-settings-phone-light"], "crop=390:'min(ih,1300)':0:0,pad=390:1300:0:0:white", "hstack=5")
sheet("admin-desktop.png", ["admin-desktop-light", "admin-businesses-desktop-light", "admin-business-desktop-light", "admin-history-desktop-dark"], "scale=900:-2,crop=900:'min(ih,720)':0:0,pad=900:720:0:0:white", "xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0")
