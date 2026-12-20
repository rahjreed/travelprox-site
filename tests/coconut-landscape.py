"""Check phone landscape fitting against the built game in Chromium.

COCONUT_ORIGIN defaults to a local server serving dist on port 4173.
Run with Python Playwright; set CHROMIUM_PATH for a system executable.
"""
import os
from playwright.sync_api import sync_playwright

ORIGIN = os.environ.get("COCONUT_ORIGIN", "http://127.0.0.1:4173").rstrip("/")
GAME = ORIGIN + "/dashboard-preview/studio/coconut-escape/"


def check_landscape(page, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.wait_for_function(
        """() => {
            const root = document.documentElement;
            const maze = document.querySelector('#maze').getBoundingClientRect();
            return root.classList.contains('short-landscape') &&
                maze.height >= visualViewport.height - 80 &&
                Math.abs(maze.width - maze.height) <= 2;
        }"""
    )
    page.evaluate("document.fonts.ready")
    maze = page.locator("#maze").bounding_box()
    assert maze["height"] >= height - 80, maze
    assert abs(maze["width"] - maze["height"]) <= 2, maze
    assert not page.locator("#padDeck").is_visible()
    for selector in [".hud", ".deck", "#powerTools"]:
        box = page.locator(selector).bounding_box()
        assert box["x"] >= maze["x"] + maze["width"], (selector, box, maze)
    for selector in ["#maze", "#sound", "#score", "#best", "#level", "#lives",
                     "#pause", *[f"[data-perk='{perk}']" for perk in
                                  ("teleport", "fireball", "freeze", "cocoBomb")]]:
        box = page.locator(selector).bounding_box()
        assert box and box["width"] > 0 and box["height"] > 0, (selector, box)
        assert box["x"] >= 0 and box["y"] >= 0, (selector, box)
        assert box["x"] + box["width"] <= width + 1, (selector, box)
        assert box["y"] + box["height"] <= height + 1, (selector, box)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#pause").click()
    for selector in ["#pause", "#saveExit", "#restart", "#swapTraveler"]:
        box = page.locator(selector).bounding_box()
        assert box and box["y"] + box["height"] <= height + 1, (selector, box)
    page.locator("#pause").click()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--disable-dev-shm-usage"],
        )
        ctx = browser.new_context(viewport={"width": 393, "height": 873},
                                  is_mobile=True, has_touch=True, device_scale_factor=2)
        page = ctx.new_page()
        page.goto(GAME)
        page.locator("#action").click()
        for width, height in [(800, 300), (844, 390), (667, 260), (932, 430)]:
            check_landscape(page, width, height)
            print(f"{width}x{height}: square maze, side controls and pause menu fit")
        page.set_viewport_size({"width": 393, "height": 873})
        page.wait_for_function("!document.documentElement.classList.contains('touch-landscape')")
        assert page.locator("#padDeck").is_visible()
        ctx.close()
        browser.close()
