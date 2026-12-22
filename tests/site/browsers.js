/* Starts the browsers for browser_check.js and makes sure none are left running, however the run ends.
 *
 * Puppeteer's own signal and exit handling skips some browsers when there are several (it edits its
 * list of listeners while walking it), so launch with handleSIGINT, handleSIGTERM and handleSIGHUP
 * all false and let this do it.
 */

// SIGKILL for the browser and its helper processes: on Mac and Linux puppeteer starts each browser in its own process group.
function killBrowser(browser, send = process.kill.bind(process), platform = process.platform) {
  const child = browser.process();
  if (!child || !child.pid || child.exitCode !== null || child.signalCode !== null) return;   // already gone
  try {
    if (platform === "win32") child.kill("SIGKILL");
    else send(-child.pid, "SIGKILL");
  } catch (e) {
    if (e.code !== "ESRCH") console.error(e);   // ESRCH: already gone
  }
}

function startBrowsers({ count, launch, kill = (b) => killBrowser(b), proc = process, log = console.error }) {
  const browsers = [];
  let stopping = false;
  const launches = Array.from({ length: count }, () => launch().then((b) => { browsers.push(b); return b; }));
  // allSettled, so one failed launch doesn't report back while others are still starting
  const settled = Promise.allSettled(launches);
  const ready = settled.then((all) => {
    const failed = all.find((l) => l.status === "rejected");
    if (failed) throw failed.reason;
    return browsers;
  });
  const close = async () => { await settled; await Promise.allSettled(browsers.map((b) => b.close())); };

  // first, ahead of puppeteer's listeners: whatever ends the process, nothing is left behind
  proc.prependListener("exit", () => browsers.forEach(kill));
  const stop = (code) => {
    // Asked twice: don't wait for closing, only for launches, since a browser can't be killed until it has started.
    if (stopping) return settled.then(() => proc.exit(code));
    stopping = true;
    close().then(() => proc.exit(code));
  };
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) proc.on(signal, () => stop(code));
  proc.on("uncaughtException", (e) => { log(e); stop(2); });

  return { ready, close, stopping: () => stopping };
}

module.exports = { startBrowsers, killBrowser };
