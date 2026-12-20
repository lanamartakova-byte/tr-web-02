(function () {
  "use strict";
  var boot = window.tenseRushBoot;
  if (boot.started) return;
  boot.started = true;
  if (typeof URL !== "function" || typeof Promise !== "function" || typeof Map !== "function") {
    boot.show("This game requires a current browser with WebGL 2 support.", boot.retry);
    return;
  }
  var script = document.currentScript;
  var gameURL = new URL("game.js", script.src).href;
  var entryURL = new URL("./", location.href);
  var current = document.documentElement.getAttribute("data-release");
  var checkerTimer, checking = false, failures = 0;
  function schedule() {
    clearTimeout(checkerTimer);
    checkerTimer = setTimeout(check, Math.min(300000, 60000 * Math.pow(2, failures)));
  }
  function check() {
    if (checking || document.hidden) { schedule(); return; }
    checking = true;
    var xhr = new XMLHttpRequest();
    xhr.open("GET", new URL("release.json?t=" + Date.now(), entryURL).href);
    xhr.timeout = 5000;
    var finished = false;
    function finish(ok) {
      if (finished) return;
      finished = true; checking = false;
      failures = ok ? 0 : Math.min(3, failures + 1);
      schedule();
    }
    xhr.onload = function () {
      try {
        if (xhr.status !== 200) throw new Error("Manifest unavailable");
        var release = JSON.parse(xhr.responseText);
        if (!/^tr02-[a-f0-9]{16}$/.test(release.id)) throw new Error("Invalid release");
        if (release.id !== current && boot.safeToUpdate && boot.safeToUpdate()) {
          // One attempt per target release, including when a stale entry survives reload.
          var key = "tr02-update-" + release.id;
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            var next = new URL(location.href);
            next.searchParams.set("tr_release", release.id);
            location.replace(next.href);
          }
        }
        finish(true);
      } catch (error) { finish(false); }
    };
    xhr.onerror = xhr.ontimeout = function () { finish(false); };
    xhr.send();
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { clearTimeout(checkerTimer); check(); }
  });
  try {
    var canvas = document.querySelector("#world");
    var context = canvas.getContext("webgl2", { alpha: true, antialias: true });
    if (!context) throw new Error("WebGL 2 unavailable");
    // Function construction keeps the readable recovery UI available in older parsers.
    var importModule = new Function("url", "return import(url)");
    importModule(gameURL).then(function () { schedule(); }, function (error) {
      boot.show("The game could not start. Check your connection and retry. This game requires WebGL 2 and a current browser.", boot.retry);
      console.error(error);
    });
  } catch (error) {
    boot.show("This game needs WebGL 2 and a current browser. Enable hardware acceleration or try another supported browser, then retry.", boot.retry);
  }
}());
