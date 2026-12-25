"""Writes the first state of the course drawings to _includes/courses/<name>.html: what a visitor sees before the
script is there, and without one. Run it after changing a drawing (needs Python with Playwright and Microsoft Edge).

    python _tools/course_stills.py http://localhost:8080/courses/      the address of the running site

The drawings are taken as they stand at rest, then everything that only works with a script is left out.
Two of them have a taller shape for a narrow box: that one is written too, so that nothing jumps when the script starts.
Which of the two is seen is decided in _sass/pages/_courses.scss, at the same width as in the script (wide(el, width, ...)).
"""
import os, re, sys, time
from playwright.sync_api import sync_playwright

url = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "_includes", "courses")
NARROW = ("network", "schedule")
TAKE = """(figure) => {
  const pictures = [...figure.querySelectorAll('canvas')].map((c) => { const s = document.createElement('canvas'); s.width = s.height = 400; const x = s.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, 400, 400); return s.toDataURL('image/webp', .9); });
  const copy = figure.cloneNode(true);
  copy.querySelectorAll('canvas').forEach((c, i) => { const img = document.createElement('img'); img.className = c.className; img.style.cssText = c.style.cssText; img.src = pictures[i]; img.alt = ''; c.replaceWith(img); });
  copy.querySelectorAll('.grip, .vee-step, .machine-tools, input').forEach((e) => e.remove());
  copy.querySelectorAll('button, label').forEach((b) => { const d = document.createElement('div'); d.className = b.className; d.innerHTML = b.innerHTML; if (b.getAttribute('aria-pressed') === 'true') d.dataset.on = ''; b.replaceWith(d); });
  copy.querySelectorAll('path:not([d]), path[d=""], [hidden]').forEach((e) => e.remove());
  return [copy.querySelector('.machine-area').outerHTML, copy.querySelector('.machine-foot').outerHTML].join('\\n');
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page, phone = (browser.new_page(viewport={"width": w, "height": 900}, device_scale_factor=2, reduced_motion="reduce") for w in (1440, 390))
    def take(page, name):
        figure = page.locator(f"[data-figure='course-{name}']")
        figure.scroll_into_view_if_needed()
        page.wait_for_function("(n) => document.querySelector(`[data-figure='course-${n}']`).dataset.live !== undefined", arg=name)
        time.sleep(0.6)
        html = figure.evaluate(TAKE)
        html = re.sub(r'href="[^"]*?(/assets/img/courses/[^"?]+)[^"]*"', r'href="{{ "\1" | relative_url }}"', html)
        html = re.sub(r'(?<=[\d ,LMHVhvC-])(\d+\.\d)\d+', r"\1", html)
        return html
    page.goto(url, wait_until="load")
    phone.goto(url, wait_until="load")
    for name in [f.get_attribute("data-figure").removeprefix("course-") for f in page.locator(".machine").all()]:
        html = take(page, name)
        if name in NARROW:
            drawing = take(phone, name).split('<div class="machine-draw"', 1)[1].split('</div>\n<div class="machine-foot"', 1)[0]
            drawing = '<div class="machine-draw machine-draw--narrow"' + re.sub(r'\b(course-[a-z]+-pic)\b', r'\1-narrow', drawing)
            html = html.replace('</div>\n<div class="machine-foot"', drawing + '</div>\n<div class="machine-foot"', 1)
        with open(os.path.join(out, name + ".html"), "w", encoding="utf-8", newline="\n") as f:
            f.write(html + "\n")
        print(name, len(html))
    browser.close()
