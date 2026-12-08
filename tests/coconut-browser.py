"""Run against a built Preview with Python Playwright and Chromium.

COCONUT_ORIGIN defaults to a local HTTP server serving dist on port 4173.
Set CHROMIUM_PATH to use a system Chromium installation.
"""
import os
from playwright.sync_api import sync_playwright

origin = os.environ.get("COCONUT_ORIGIN", "http://127.0.0.1:4173").rstrip("/")
studio = origin + "/dashboard-preview/studio/"


def swipe(client, page, dx, dy):
    box = page.locator("#maze").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    for kind, points in [
        ("touchStart", [{"x": x, "y": y}]),
        ("touchMove", [{"x": x + dx, "y": y + dy}]),
        ("touchEnd", []),
    ]:
        client.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})


def exercise(browser, device, width, height, mobile):
    ctx = browser.new_context(viewport={"width": width, "height": height},
                              device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
    page = ctx.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: requests.append(req.url))
    page.goto(studio)
    assert not any("/coconut-escape/" in url for url in requests), requests
    page.get_by_role("link", name="Coconut Escape", exact=False).click()
    page.wait_for_url("**/coconut-escape/**")
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("#maze").bounding_box()["width"] >= min(width - 44, 360)
    # Observe the running production instance without shipping a debug hook.
    # Drive its regular animation callback with an exact display clock.
    page.evaluate("""async () => {
        const {Game} = await import('./engine.js');
        const {ArcadeAudio} = await import('./audio.js');
        const sync = ArcadeAudio.prototype.sync;
        ArcadeAudio.prototype.sync = function(game) { window.sessionAudio = this; sync.call(this,game); };
        const step = Game.prototype.step;
        Game.prototype.step = function() { window.sessionGame = this; step.call(this); };
        window.nextFrame = null;
        window.requestAnimationFrame = cb => { nextFrame = cb; return 0; };
    }""")
    page.wait_for_function("!!window.nextFrame", polling=20)
    page.evaluate("""() => {
        let time = performance.now();
        window.framesFor = (n, hz=60) => {
            for(let i=0;i<n;i++){ time+=1000/hz; nextFrame(time); }
        };
    }""")
    page.evaluate("""() => {
        window.actorPixels = (actor, top=-14, height=26) => {
            const x=Math.round((actor.x+.5)*16), y=Math.round((actor.y+.5)*16);
            return document.querySelector('#maze').getContext('2d')
                .getImageData(x-13,y+top,26,height).data;
        };
        window.hasColor = (pixels, r, g, b) => pixels.some((value,i) =>
            i%4===0 && value===r && pixels[i+1]===g && pixels[i+2]===b);
    }""")
    assert page.locator("#music").count() == 0
    if page.locator("#sound").get_attribute("aria-pressed") == "true":
        page.locator("#sound").click()
    page.locator("#sound").click()
    page.wait_for_function("window.sessionAudio?.ctx?.state === 'running'", polling=20)
    # Exercise the page's real controller polling loop with a virtual device.
    page.evaluate("""() => {
        window.testPad={index:2,connected:true,mapping:'standard',axes:[0,0],
            buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
        window.pads=[null,null,testPad];
        Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pads});
        window.press=(index,held=true)=>{
            testPad.buttons[index]={pressed:held,value:Number(held)};
            framesFor(1);
        };
        window.tap=index=>{press(index);press(index,false);};
        framesFor(1);
    }""")
    assert page.locator("#controllerStatus").inner_text() == "Controller connected"
    page.evaluate("tap(15)")
    assert page.locator('[data-style="woman"]').get_attribute("aria-pressed") == "true"
    page.evaluate("tap(14);tap(0);framesFor(92)")
    assert page.evaluate("!sessionAudio.siren && !sessionAudio.cue")
    assert page.evaluate("hasColor(actorPixels(sessionGame.player),182,106,62)")
    assert page.evaluate("hasColor(actorPixels(sessionGame.player),245,67,68)")
    page.evaluate("testPad.axes=[.2,-.15];framesFor(1)")
    assert page.evaluate("sessionGame.player.dir==='left' && !sessionGame.player.want")
    page.evaluate("testPad.axes=[.9,.1];framesFor(2);testPad.axes=[0,0];framesFor(2)")
    assert page.evaluate("sessionGame.player.dir==='right'")
    page.evaluate("tap(14);tap(12)")
    assert page.evaluate("sessionGame.player.want==='up'")
    page.evaluate("framesFor(30)")
    assert page.evaluate("sessionGame.player.dir==='up' && sessionGame.player.y<17")
    page.evaluate("press(9);framesFor(60)")
    assert page.evaluate("sessionGame.phase==='paused'")
    page.evaluate("press(9,false);tap(9);framesFor(2)")
    assert page.evaluate("sessionGame.phase==='play'")
    page.evaluate("pads[2]=null;framesFor(1)")
    assert page.evaluate("sessionGame.phase==='paused'")
    page.evaluate("pads[2]=testPad;framesFor(4)")
    assert page.evaluate("sessionGame.phase==='paused'")
    page.evaluate("tap(0);framesFor(1)")
    assert page.evaluate("sessionGame.phase==='play'")
    # Finish the last life, then select Maya and replay from Vacation over.
    page.evaluate("""() => {
        const g=sessionGame;g.lives=1;
        Object.assign(g.bosses[0],{x:g.player.x,y:g.player.y,state:'active',scared:false});
        framesFor(80);
    }""")
    assert page.evaluate("sessionGame.phase==='over'")
    page.evaluate("tap(15);tap(9)")
    assert page.locator('[data-style="woman"]').get_attribute("aria-pressed") == "true"
    page.locator("#pause").click()
    page.locator("#restart").click()
    page.evaluate("framesFor(91)")
    assert page.evaluate("sessionGame.phase") == "play"
    page.evaluate("framesFor(1)")
    assert 10 < page.evaluate("sessionGame.player.x") < 11
    assert page.evaluate("hasColor(actorPixels(sessionGame.player),237,162,95)")  # Maya's face
    assert page.evaluate("hasColor(actorPixels(sessionGame.player),255,68,150)")  # Maya's flower
    assert page.evaluate("""() => {
        const shoes = () => {
            const pixels=actorPixels(sessionGame.player,6,6);
            return Array.from(pixels,(value,i) =>
                i%4===0 && value===255 && pixels[i+1]===243 && pixels[i+2]===228);
        };
        const still=shoes();
        framesFor(5);
        const stride=shoes();
        return still.some(Boolean) && stride.some(Boolean) && still.some((pixel,i)=>pixel!==stride[i]);
    }""")
    page.evaluate("sessionGame.start();framesFor(91)")
    if not mobile:
        # Feed the real rAF adapter two seconds at four display refresh rates.
        states = page.evaluate("""() => [30,60,120,144].map(hz=>{
            sessionGame.start();
            framesFor(hz*2,hz);
            const g=sessionGame;
            return [g.age,g.score,g.player.x,g.player.y,g.bosses[0].x,g.bosses[0].y];
        })""")
        assert all(state == states[0] for state in states), states
        page.evaluate("sessionGame.start();framesFor(91)")
    client = ctx.new_cdp_session(page)
    scroll = page.evaluate("scrollY")

    def direction(key, dx, dy):
        if mobile:
            swipe(client, page, dx, dy)
        else:
            page.keyboard.press(key)

    direction("ArrowRight", 50, 0)
    page.evaluate("framesFor(1)")
    assert page.evaluate("sessionGame.player.dir") == "right"
    direction("a", -50, 0)
    page.evaluate("framesFor(1)")
    assert page.evaluate("sessionGame.player.dir") == "left"
    direction("ArrowUp", 0, -50)
    page.evaluate("framesFor(1)")
    assert page.evaluate("sessionGame.player.want") == "up"
    page.evaluate("framesFor(24)")
    assert page.evaluate("sessionGame.player.dir === 'up' && sessionGame.player.y < 17")
    assert int(page.locator("#score").inner_text()) > 0
    assert page.evaluate("sessionAudio.cue?.priority === 0")
    direction("s", 0, 50)
    page.evaluate("framesFor(3)")
    assert page.evaluate("sessionGame.player.dir") == "down"
    assert page.evaluate("scrollY") == scroll
    # Cover later game states without requiring a perfectly played board.
    page.evaluate("""() => {
        const g=sessionGame;
        Object.assign(g.player,{x:1,y:1,dir:'left',align:null,want:null,delay:0});framesFor(1);
    }""")
    assert page.evaluate("sessionGame.power===600")
    assert page.evaluate("""() => {
        const a=sessionAudio, drink=a.cue;
        a.effect('nut');
        return a.cue===drink && drink.priority===1 && a.siren.warning===false;
    }""")
    page.wait_for_function("sessionAudio.siren.pulse.frequency.value === 3", polling=20)
    page.locator("#sound").click()
    assert page.evaluate("!sessionAudio.siren && !sessionAudio.cue")
    page.locator("#sound").click()
    page.wait_for_function("sessionAudio.siren?.warning === false", polling=20)
    page.locator("#pause").click()
    assert page.evaluate("!sessionAudio.siren")
    page.locator("#action").click()
    page.wait_for_function("sessionAudio.siren?.warning === false", polling=20)
    page.evaluate("framesFor(1)")
    assert page.evaluate("""() => {
        const boss=sessionGame.bosses[0];
        const pixels=actorPixels(boss);
        return boss.scared && hasColor(pixels,81,103,209) && hasColor(pixels,100,237,255);
    }""")
    old_score = int(page.locator("#score").inner_text())
    page.evaluate("""() => {
        for(const b of sessionGame.bosses){
            Object.assign(b,{x:1,y:1,state:'active',dir:'right',scared:true});
            framesFor(1);framesFor(36);
            if(sessionAudio.cue?.priority!==2) throw Error('missing capture cue');
        }
    }""")
    assert int(page.locator("#score").inner_text()) == old_score + 3000
    page.evaluate("""() => {
        // Park the revived bosses so the only changes are to the power clock.
        const g=sessionGame;
        for(const b of g.bosses) Object.assign(b,{state:'waiting',release:Infinity});
        Object.assign(g.bosses[0],{x:11,y:9,scared:true});
        window.waveBefore=g.waveTime;
        framesFor(g.power-181);
    }""")
    assert page.evaluate("sessionGame.power === 181 && sessionAudio.siren.warning === false")
    assert page.evaluate("hasColor(actorPixels(sessionGame.bosses[0]),81,103,209)")
    page.evaluate("framesFor(1)")
    assert page.evaluate("sessionGame.power === 180 && sessionAudio.siren.warning === true")
    assert page.evaluate("hasColor(actorPixels(sessionGame.bosses[0]),237,227,255)")
    page.wait_for_function("sessionAudio.siren.pulse.frequency.value === 8", polling=20)
    page.evaluate("""() => {
        const pulse=sessionAudio.siren.pulse;
        pulse.onended=()=>window.sirenStopped=true;
        framesFor(179);
        if (!sessionAudio.siren) throw Error('siren stopped early');
        framesFor(1);
    }""")
    assert page.evaluate("sessionGame.power === 0 && sessionGame.waveTime === waveBefore && !sessionAudio.siren")
    page.wait_for_function("window.sirenStopped", polling=20)
    page.locator("#pause").click()
    frozen = page.evaluate("sessionGame.age")
    page.evaluate("framesFor(120)")
    assert frozen == page.evaluate("sessionGame.age")
    page.locator("#action").click()
    page.evaluate("""() => {
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
    }""")
    assert page.evaluate("sessionGame.phase") == "paused"
    page.locator("#action").click()
    page.evaluate("""() => {
        const g=sessionGame;Object.assign(g.bosses[0],g.player,{state:'active',scared:false});
        framesFor(2);
    }""")
    assert page.locator("#lives").inner_text() == "2"
    assert page.evaluate("sessionGame.phase") == "death", page.evaluate("sessionGame.phase")
    assert page.evaluate("sessionAudio.cue?.osc.type === 'sawtooth'")
    page.evaluate("""() => {
        framesFor(164);
        const g=sessionGame;g.items.clear();g.items.set(17*23+11,'.');framesFor(1);
    }""")
    assert page.evaluate("sessionGame.phase") == "clear"
    assert page.evaluate("sessionAudio.cue?.osc.type === 'triangle' && sessionAudio.cue.priority === 3")
    page.evaluate("framesFor(108)")
    assert page.locator("#level").inner_text() == "02"
    best = page.locator("#best").inner_text()
    page.reload()
    page.wait_for_function("document.querySelector('#best').textContent!=='000000'")
    assert page.locator("#best").inner_text() == best
    assert not errors, errors
    print(f"{device} {width}x{height} passed: simulated controller, keyboard/swipes, sprites, sound, warning flash and siren expiry, pauses, progression, persistence.")
    ctx.close()


def offline_controller(browser):
    ctx = browser.new_context()
    page = ctx.new_page()
    page.goto(origin + "/coconut-escape/")
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    page.reload()
    page.evaluate("""() => {
        const buttons = Array.from({length:17},()=>({pressed:false}));
        window.controllerButtons = buttons;
        Object.defineProperty(navigator,'getGamepads',{value:()=>[
            {index:0,connected:true,buttons,axes:[0,0],mapping:'standard'}
        ]});
        buttons[9].pressed = true;
    }""")
    page.wait_for_function("document.querySelector('#banner').textContent==='Ready!'")
    page.evaluate("controllerButtons[9].pressed=false;controllerButtons[15].pressed=true")
    page.wait_for_function("Number(document.querySelector('#score').textContent)>0")
    print("Standalone offline reload passed: controller start and movement.")
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),
                                             args=["--disable-dev-shm-usage"])
        for config in [("Desktop", 1280, 900, False), ("Android portrait", 393, 873, True),
                       ("iPhone portrait", 390, 844, True)]:
            exercise(browser, *config)
        offline_controller(browser)
        browser.close()
