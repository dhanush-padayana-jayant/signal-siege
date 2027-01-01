from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1180, "height": 840}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.goto("file:///home/claude/ss/index.html?seed=1"); pg.wait_for_timeout(500)
    box = pg.locator("#c").bounding_box(); f = box["width"] / 400
    def click(x, y): pg.mouse.click(box["x"] + x * f, box["y"] + (400 - y) * f); pg.wait_for_timeout(120)
    for x, y in ((120, 80), (280, 160), (200, 320)): click(x, y)
    pg.keyboard.press("u"); pg.wait_for_timeout(300)
    pg.click("[data-sp='4']"); pg.keyboard.press("Space"); pg.wait_for_timeout(9000)
    pg.screenshot(path="screenshot.png")
    st = pg.evaluate("(()=>{const g=window.__game();return {wave:g.wave,phase:g.phase,sites:g.sites.length,users:g.users.length,money:Math.round(g.money),lives:g.lives}})()")
    print(st, "errors:", errs); b.close()
