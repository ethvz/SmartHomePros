#!/usr/bin/env python3
"""Render Fast Recruit's shareable stories (Shareable content > Recruiting) from tools/stories/story.html.

Each story is 1080x1920: an 8 second video (.mp4) and a picture (.jpg), plus the library's thumbnails
(-thumb.jpg from the picture, -vthumb.jpg from the video). The background is the matching Opportunity section's own
tall clip (recruit/vid_bg_<key>_p.mp4), slowed down to fill the 8 seconds.
Writes connect/social/fr_<key>.* (the Shareable content library) and recruit/social_<key>.* (recruit/social.html).

  ~/.shp-sweep/bin/python tools/stories/render.py              # every story
  ~/.shp-sweep/bin/python tools/stories/render.py averages     # one or more by key
  ~/.shp-sweep/bin/python tools/stories/render.py --still      # pictures only (quick look)
Needs ffmpeg and Playwright's Chromium. Serve nothing: it starts its own server on a free port.
"""
import functools, http.server, os, shutil, socketserver, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); import silent   # (no sound)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FPS, SECS, SLOW = 30, 8, 0.6          # the background clip plays at 0.6x speed
VTHUMB_T = 2.4                        # the video thumbnail: a frame with the card filled in


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Q, directory=ROOT)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, s.server_address[1]


def bg_frames(key, tmp):
    """the section's tall clip, slowed, as 30 fps JPEG frames (blended so the slow motion stays smooth)"""
    src = os.path.join(ROOT, 'recruit', 'vid_bg_%s_p.mp4' % key)
    d = os.path.join(tmp, key); os.makedirs(d, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', 'setpts=PTS/%s,framerate=fps=%d' % (SLOW, FPS), '-q:v', '2',
                    '-frames:v', str(FPS * SECS + 1), os.path.join(d, 'f%04d.jpg')], check=True)
    fr = sorted(os.listdir(d))
    return [os.path.join(d, f) for f in fr]


def thumb(src, dst):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', 'scale=360:640:flags=lanczos', '-q:v', '3', dst], check=True)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    still = '--still' in sys.argv
    srv, port = serve()
    tmp = tempfile.mkdtemp(prefix='shp-stories-')
    out_dirs = [(os.path.join(ROOT, 'connect', 'social'), 'fr_'), (os.path.join(ROOT, 'recruit'), 'social_')]
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch()
            ctx = b.new_context(viewport={'width': 540, 'height': 960}, device_scale_factor=2)
            pg = ctx.new_page()
            frames = {}
            pg.route('**/__bg/**', lambda r: r.fulfill(path=frames[r.request.url.rsplit('/', 1)[1]], content_type='image/jpeg'))
            pg.goto('http://127.0.0.1:%d/tools/stories/story.html' % port)
            keys = args or pg.evaluate('STORIES')
            for key in keys:
                print('story', key, flush=True)
                fr = bg_frames(key, tmp)
                frames.clear(); frames.update({'%d.jpg' % i: f for i, f in enumerate(fr)})
                pg.goto('http://127.0.0.1:%d/tools/stories/story.html?k=%s' % (port, key))
                pg.evaluate("document.fonts.ready")
                base = os.path.join(tmp, 'out_' + key); os.makedirs(base, exist_ok=True)

                def shot(i, t, path):
                    pg.evaluate('async ([u, t]) => { await setBg(u); draw(t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }',
                                ['/__bg/%d.jpg' % min(i, len(fr) - 1), t])
                    pg.screenshot(path=path, type='png')

                pic = os.path.join(base, 'pic.png'); shot(len(fr) - 1, SECS, pic)
                vid = None
                if not still:
                    for i in range(FPS * SECS):
                        shot(i, i / FPS, os.path.join(base, 'v%04d.png' % i))
                    vid = os.path.join(base, 'v.mp4')
                    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(base, 'v%04d.png'),
                                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
                                    '-movflags', '+faststart', '-an', vid], check=True)
                for d, pre in out_dirs:
                    stem = os.path.join(d, pre + key)
                    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', pic, '-q:v', '2', stem + '.jpg'], check=True)
                    thumb(stem + '.jpg', stem + '-thumb.jpg')
                    if vid:
                        shutil.copyfile(vid, stem + '.mp4')
                        vt = os.path.join(base, 'v%04d.png' % int(VTHUMB_T * FPS)); thumb(vt, stem + '-vthumb.jpg')
            b.close()
    finally:
        srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
