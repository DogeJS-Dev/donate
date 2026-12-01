"""Writes site/donate/app/index.html: the maker's static markup, with every word taken from the string table
(src/strings.ts, read through dist/index.mjs). Run after `node build.mjs`:  python3 scripts/maker-html.py SITE_DIR STAMP"""
import json, subprocess, sys, html, os, re
here = os.path.dirname(os.path.abspath(__file__))
site = sys.argv[1]; V = '?v=' + sys.argv[2]
EN = json.loads(subprocess.check_output(['node', '-e', "import('./dist/index.mjs').then(m=>process.stdout.write(JSON.stringify(m.EN)))"], cwd=os.path.dirname(here)))
def T(k):
    v = EN[k]; return html.escape(v if isinstance(v, str) else v['other'], quote=False)
def A(k): return html.escape(EN[k], quote=True)
def tx(tag, k, attrs=''): return f'<{tag}{(" " + attrs) if attrs else ""} data-t="{k}">{T(k)}</{tag}>'
GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
cur_opts = ''.join(f'<option value="{c}">{c}</option>' for c in ['DOGE', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'])
amts = ''.join(f'<label class="ap-sr" for="amt{i}">{html.escape(EN["adv.amountN"].replace("{n}", str(i)))}</label><input type="text" id="amt{i}" inputmode="decimal" autocomplete="off">' for i in range(1, 5))
FONTS = '''<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Figtree:wght@400;500;600;700&family=Pixelify+Sans:wght@500;700&family=JetBrains+Mono:wght@400;600&display=swap">'''
out = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Make a donation page | DogeJS</title>
<meta name="description" content="Make a Dogecoin donation page with a live goal bar, a QR poster and a stream overlay. No account, no fees.">
<meta name="theme-color" content="#FDC606">
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="https://dogejs.com/donate/">
<link rel="icon" href="../../images/favicon.png{V}">
<link rel="apple-touch-icon" href="../../images/icon-180.png{V}">
<link rel="manifest" href="../../site.webmanifest">
{FONTS}
<link rel="stylesheet" href="../../styles.css{V}">
<link rel="stylesheet" href="../../ui.css{V}">
<link rel="stylesheet" href="../../docs.css{V}">
<link rel="stylesheet" href="../../apps.css{V}">
<link rel="stylesheet" href="../donate.css{V}">
</head>
<body>

<a class="skip" href="#top">Skip to content</a>
<header class="top" id="site-top"></header>

<main id="top" class="ui">

  <div class="u-wrap pa-apphead ap one">
    {tx('h1', 'mk.title')}
    <a class="pa-about" href="../" data-t="mk.about">{T('mk.about')}</a>
  </div>

  <div class="u-wrap dn-maker" id="make">
    <div class="dn-mk-left">
      <section class="u-card ap-one" aria-label="{A('mk.formLabel')}" data-t-aria="mk.formLabel">
        <div class="ap-field">
          <label class="ap-lab" for="name" data-t="mk.name">{T('mk.name')}</label>
          <input type="text" id="name" class="dn-namein" maxlength="60" autocomplete="off" placeholder="{A('mk.namePh')}" data-t-ph="mk.namePh" aria-describedby="name-state">
          <p class="u-help ap-state" id="name-state" data-t="mk.nameHelp">{T('mk.nameHelp')}</p>
        </div>
        <div class="ap-field">
          <label class="ap-lab" for="addr" data-t="mk.addr">{T('mk.addr')}</label>
          <div class="dn-addrrow">
            <input type="text" id="addr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="D..." aria-describedby="addr-state">
            <button type="button" class="u-btn alt" id="scan" hidden aria-label="{A('mk.scanLabel')}" data-t-aria="mk.scanLabel"><span data-t="mk.scan">{T('mk.scan')}</span></button>
          </div>
          <p class="u-help ap-state" id="addr-state" role="status" aria-live="polite" data-t="mk.addrHelp">{T('mk.addrHelp')}</p>
        </div>
        <div class="ap-field">
          <label class="ap-lab" for="about"><span data-t="mk.desc">{T('mk.desc')}</span> <span class="ap-opt" data-t="mk.optional">{T('mk.optional')}</span> <span class="dn-count" id="about-count" aria-hidden="true">0 / 280</span></label>
          <textarea id="about" class="dn-about-in" maxlength="280" rows="3" placeholder="{A('mk.descPh')}" data-t-ph="mk.descPh"></textarea>
        </div>
        <div class="ap-field">
          <label class="ap-lab" for="goal"><span data-t="mk.goal">{T('mk.goal')}</span> <span class="ap-opt" data-t="mk.optional">{T('mk.optional')}</span></label>
          <div class="dn-goalrow">
            <input type="text" id="goal" inputmode="decimal" autocomplete="off" placeholder="{A('mk.goalPh')}" data-t-ph="mk.goalPh" aria-describedby="goal-state">
            <label class="ap-sr" for="goal-unit" data-t="mk.goalUnit">{T('mk.goalUnit')}</label>
            <select id="goal-unit">{cur_opts}</select>
          </div>
          <p class="u-help ap-state" id="goal-state" data-t="mk.goalHelp">{T('mk.goalHelp')}</p>
        </div>
        <div class="ap-bar">
          <div class="ap-left"><button type="button" class="u-btn" id="create" disabled data-t="mk.create">{T('mk.create')}</button></div>
          <button type="button" class="ap-gear" id="adv-open">{GEAR}<span data-t="adv.open">{T('adv.open')}</span></button>
        </div>
        <p class="dn-edit" id="edit-note" hidden></p>
      </section>

      <section class="u-card ap-result" id="result" aria-labelledby="h-res" hidden>
        <h2 id="h-res"><span class="ap-ck" aria-hidden="true"></span><span data-t="res.title">{T('res.title')}</span></h2>
        <div class="dn-res-grid">
          <div>
            <label class="ap-sr" for="out-url" data-t="res.link">{T('res.link')}</label>
            <input type="text" id="out-url" readonly spellcheck="false" aria-describedby="copied">
            <div class="u-row lk-pad" style="margin-top:12px">
              <button type="button" class="u-btn ap-copy" id="copy" data-t="res.copy">{T('res.copy')}</button>
              <button type="button" class="u-btn alt" id="share" hidden data-t="res.share">{T('res.share')}</button>
            </div>
            <p class="ap-copied" id="copied" role="status" aria-live="polite"></p>
            <div class="dn-acts" role="group" aria-label="{A('res.moreWays')}" data-t-aria="res.moreWays">
              <a class="u-btn alt sm" id="open-page" target="_blank" rel="noopener" data-t="res.open">{T('res.open')}</a>
              <a class="u-btn alt sm" id="send-email" href="#" data-t="res.email">{T('res.email')}</a>
              <a class="u-btn alt sm" id="send-sms" href="#" data-t="res.text">{T('res.text')}</a>
              <a class="u-btn alt sm" id="send-x" href="#" target="_blank" rel="noopener" data-t="res.x">{T('res.x')}</a>
              <button type="button" class="u-btn alt sm" id="qr-png" data-t="res.qrPng">{T('res.qrPng')}</button>
            </div>
            <p class="u-help" id="keep-note"></p>
            <p class="ap-calm" data-t="res.reuse">{T('res.reuse')}</p>
            <p class="ap-calm" id="qr-short" hidden data-t="res.qrShort">{T('res.qrShort')}</p>
          </div>
          <div class="ap-qr" id="qr" role="img" aria-label="{A('res.qr')}" data-t-aria="res.qr"></div>
        </div>
        <div class="dn-more">
          <details id="more-embed">
            <summary data-t="res.embed">{T('res.embed')}</summary>
            <div class="dn-in">
              {tx('h3', 'res.embedFrame')}
              <div class="u-code"><div class="bar"><span>HTML</span></div><pre tabindex="0"><code id="embed-frame"></code></pre></div>
              <p><button type="button" class="u-btn alt sm" id="copy-frame" data-t="res.embedCopy">{T('res.embedCopy')}</button></p>
              {tx('h3', 'res.embedButton')}
              <div class="u-code"><div class="bar"><span>HTML</span></div><pre tabindex="0"><code id="embed-button"></code></pre></div>
              <p><button type="button" class="u-btn alt sm" id="copy-button" data-t="res.embedCopy">{T('res.embedCopy')}</button></p>
            </div>
          </details>
          <details id="more-print">
            <summary data-t="res.print">{T('res.print')}</summary>
            <div class="dn-in">
              {tx('p', 'res.printHelp', 'class="u-help"')}
              <div class="dn-goalrow"><label class="ap-sr" for="paper" data-t="res.paper">{T('res.paper')}</label><select id="paper"><option value="a4" data-t="sheet.a4">{T('sheet.a4')}</option><option value="letter" data-t="sheet.letter">{T('sheet.letter')}</option><option value="card" data-t="sheet.card">{T('sheet.card')}</option></select><button type="button" class="u-btn alt" id="print" data-t="res.printGo">{T('res.printGo')}</button></div>
            </div>
          </details>
          <details id="more-overlay">
            <summary data-t="res.overlay">{T('res.overlay')}</summary>
            <div class="dn-in">
              {tx('p', 'res.overlayHelp', 'class="u-help"')}
              <div class="dn-ovgrid">
                <div><label for="ov-w" data-t="res.overlayWidth">{T('res.overlayWidth')}</label><input type="number" id="ov-w" min="240" max="1920" step="10" inputmode="numeric"></div>
                <div><label for="ov-pos" data-t="res.overlayPos">{T('res.overlayPos')}</label><select id="ov-pos"><option value="bottom" data-t="res.overlayBottom">{T('res.overlayBottom')}</option><option value="top" data-t="res.overlayTop">{T('res.overlayTop')}</option></select></div>
                <div><label for="ov-theme" data-t="res.overlayTheme">{T('res.overlayTheme')}</label><select id="ov-theme"><option value="dark" data-t="res.overlayDark">{T('res.overlayDark')}</option><option value="light" data-t="res.overlayLight">{T('res.overlayLight')}</option><option value="clear" data-t="res.overlayClear">{T('res.overlayClear')}</option></select></div>
              </div>
              <label class="dn-check-row"><input type="checkbox" id="ov-sound"> <span data-t="res.overlaySound">{T('res.overlaySound')}</span></label>
              <label class="dn-check-row"><input type="checkbox" id="ov-motion"> <span data-t="res.overlayMotion">{T('res.overlayMotion')}</span></label>
              <label class="dn-check-row"><input type="checkbox" id="ov-test"> <span data-t="res.overlayTest">{T('res.overlayTest')}</span></label>
              <label class="ap-sr" for="ov-url" data-t="res.overlayLink">{T('res.overlayLink')}</label>
              <input type="text" id="ov-url" readonly spellcheck="false">
              <p class="u-row"><button type="button" class="u-btn alt sm" id="ov-copy" data-t="res.overlayCopy">{T('res.overlayCopy')}</button><a class="u-btn alt sm" id="ov-open" target="_blank" rel="noopener" data-t="res.overlayOpen">{T('res.overlayOpen')}</a></p>
              <p class="u-help"><span data-t="res.overlaySteps">{T('res.overlaySteps')}</span> <a href="../#overlay" data-t="res.overlayGuide">{T('res.overlayGuide')}</a></p>
            </div>
          </details>
        </div>
      </section>
      <p class="ap-quiet"><button type="button" class="ap-textbtn" id="mine-open" data-t="mine.open">{T('mine.open')}</button> &middot; <span data-t="mk.tipsInstead">{T('mk.tipsInstead')}</span> <a href="../../tip/app/" data-t="mk.tipsLink">{T('mk.tipsLink')}</a></p>
    </div>

    <aside class="dn-mk-right" aria-label="{A('mk.preview')}" data-t-aria="mk.preview">
      <p class="dn-prev-l"><span data-t="mk.preview">{T('mk.preview')}</span><span data-t="mk.previewNote">{T('mk.previewNote')}</span></p>
      <div class="dn-prev-frame">
        <div class="dn-prev-empty" id="preview-empty"><img src="../../images/doge-helper.webp{V}" alt="" width="96" height="96"><span data-t="mk.previewEmpty">{T('mk.previewEmpty')}</span></div>
        <div id="preview"></div>
      </div>
    </aside>
  </div>

  <dialog class="u-modal" id="adv-modal" aria-labelledby="adv-title">
    <div class="m-head"><h3 id="adv-title" data-t="adv.title">{T('adv.title')}</h3><button type="button" class="m-x" data-close aria-label="{A('ui.close')}" data-t-aria="ui.close">&times;</button></div>
    <div class="m-body dn-mbody">
      {tx('h4', 'adv.picture')}
      <div class="dn-pic-row">
        <span class="dn-pic-thumb" id="pic-thumb"></span>
        <span class="u-btn alt sm dn-filebtn"><span data-t="adv.pictureChoose">{T('adv.pictureChoose')}</span><input type="file" id="pic-file" accept="image/png,image/jpeg,image/webp" aria-label="{A('adv.pictureChoose')}" data-t-aria="adv.pictureChoose"></span>
        <button type="button" class="ap-textbtn" id="pic-remove" hidden data-t="adv.pictureRemove">{T('adv.pictureRemove')}</button>
      </div>
      <label for="pic-url" style="margin-top:12px" data-t="adv.pictureUrl">{T('adv.pictureUrl')}</label>
      <input type="url" id="pic-url" autocomplete="off" spellcheck="false" placeholder="{A('adv.pictureUrlPh')}" data-t-ph="adv.pictureUrlPh" aria-describedby="pic-state">
      <p class="u-help ap-state" id="pic-state" role="status" aria-live="polite" data-t="adv.pictureHelp">{T('adv.pictureHelp')}</p>

      {tx('h4', 'adv.amounts', 'id="amt-l"')}
      <div class="dn-amts" role="group" aria-labelledby="amt-l">{amts}</div>
      <p class="u-help ap-state" id="amt-state" data-t="adv.amountsHelp">{T('adv.amountsHelp')}</p>

      {tx('h4', 'adv.accent', 'id="pal-l"')}
      <div class="dn-palette"><div class="dn-palette" id="palette" role="radiogroup" aria-labelledby="pal-l"></div><label class="dn-custom" for="accent-custom"><input type="color" id="accent-custom" value="#c98a00"> <span data-t="adv.accentCustom">{T('adv.accentCustom')}</span></label></div>

      {tx('h4', 'adv.thanks')}
      <label class="ap-sr" for="thanks" data-t="adv.thanks">{T('adv.thanks')}</label>
      <input type="text" id="thanks" maxlength="140" autocomplete="off" placeholder="{A('adv.thanksPh')}" data-t-ph="adv.thanksPh" aria-describedby="thanks-help">
      <p class="u-help" id="thanks-help" data-t="adv.thanksHelp">{T('adv.thanksHelp')}</p>

      {tx('h4', 'adv.since')}
      <label class="ap-sr" for="since" data-t="adv.since">{T('adv.since')}</label>
      <input type="date" id="since" class="dn-date" min="2013-01-01" max="2099-12-31" aria-describedby="since-help">
      <p class="u-help" id="since-help" data-t="adv.sinceHelp">{T('adv.sinceHelp')}</p>
      <label class="dn-check-row"><input type="checkbox" id="since-all"> <span data-t="adv.sinceAll">{T('adv.sinceAll')}</span></label>

      {tx('h4', 'adv.theme', 'id="theme-h"')}
      <div class="dn-radios" role="radiogroup" aria-labelledby="theme-h"><label><input type="radio" name="theme" id="theme-l" value="light" checked> <span data-t="adv.themeLight">{T('adv.themeLight')}</span></label><label><input type="radio" name="theme" id="theme-d" value="dark"> <span data-t="adv.themeDark">{T('adv.themeDark')}</span></label></div>

      {tx('h4', 'adv.server')}
      <label class="ap-sr" for="server" data-t="adv.server">{T('adv.server')}</label>
      <input type="url" id="server" autocomplete="off" spellcheck="false" placeholder="{A('adv.serverPh')}" data-t-ph="adv.serverPh" aria-describedby="server-state">
      <p class="u-help ap-state" id="server-state" data-t="adv.serverHelp">{T('adv.serverHelp')}</p>
    </div>
    <div class="m-foot"><button type="button" class="u-btn sm" data-close data-t="adv.done">{T('adv.done')}</button></div>
  </dialog>

  <dialog class="u-modal" id="mine-modal" aria-labelledby="mine-title">
    <div class="m-head"><h3 id="mine-title" data-t="mine.title">{T('mine.title')}</h3><button type="button" class="m-x" data-close aria-label="{A('ui.close')}" data-t-aria="ui.close">&times;</button></div>
    <div class="m-body">
      <p class="u-help" id="mine-empty" data-t="mine.empty">{T('mine.empty')}</p>
      <p class="u-help u-bad" id="mine-warn" hidden data-t="mine.blocked">{T('mine.blocked')}</p>
      <ul class="dn-mine" id="mine-list"></ul>
      <p class="u-help" id="mine-undo" role="status" aria-live="polite"></p>
      <input type="file" id="mine-import-file" accept="application/json,.json" hidden>
    </div>
    <div class="m-foot"><button type="button" class="u-btn alt sm" id="mine-import" data-t="mine.import">{T('mine.import')}</button><button type="button" class="u-btn alt sm" id="mine-export" data-t="mine.export">{T('mine.export')}</button><button type="button" class="u-btn sm" data-close data-t="mine.done">{T('mine.done')}</button></div>
  </dialog>

  <dialog class="u-modal" id="scan-modal" aria-labelledby="scan-title">
    <div class="m-head"><h3 id="scan-title" data-t="mk.scanTitle">{T('mk.scanTitle')}</h3><button type="button" class="m-x" data-close aria-label="{A('ui.close')}" data-t-aria="ui.close">&times;</button></div>
    <div class="m-body"><video id="scan-video" class="dn-scan-v" playsinline muted></video><p class="u-help" id="scan-msg" role="status" aria-live="polite"></p></div>
    <div class="m-foot"><button type="button" class="u-btn alt sm" data-close data-t="mk.scanCancel">{T('mk.scanCancel')}</button></div>
  </dialog>

</main>

<div class="artband" role="presentation"></div>

<footer id="join" class="site-foot"></footer>

<script src="../../site.js{V}" defer></script>
<script src="maker.js{V}" defer></script>
</body>
</html>
'''
p = os.path.join(site, 'donate/app/index.html')
# keep the generated site header/footer if the page already has them
if os.path.exists(p):
    old = open(p).read()
    h = re.search(r'<header class="top".*?</header>', old, re.S); f = re.search(r'<div class="artband".*?</footer>', old, re.S)
    if h: out = re.sub(r'<header class="top".*?</header>', lambda m: h.group(0), out, count=1, flags=re.S)
    if f: out = re.sub(r'<div class="artband".*?</footer>', lambda m: f.group(0), out, count=1, flags=re.S)
open(p, 'w').write(out)
print('wrote', p)
