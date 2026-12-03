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
def ASK(k): return f'data-fx-step data-fx-ask="{A('ask.' + k)}" data-t-ask="ask.{k}" data-fx-yay="{A('yay.' + k)}" data-t-yay="yay.{k}"'
FLOWKEYS = ['modeLabel', 'simple', 'advanced', 'next', 'back', 'skip', 'finish', 'step', 'count', 'progress', 'ok', 'more', 'moreGo', 'change', 'fixAdv', 'yays', 'ready', 'readySay']
FLOWJSON = json.dumps({k: EN['flow.' + k] for k in FLOWKEYS}, ensure_ascii=False).replace('</', '<\\/')
GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
cur_opts = ''.join(f'<option value="{c}">{c}</option>' for c in ['DOGE', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'])
amts = ''.join(f'<div class="fx-control"><label class="ap-sr" for="amt{i}">{html.escape(EN["adv.amountN"].replace("{n}", str(i)))}</label><input type="text" id="amt{i}" inputmode="decimal" autocomplete="off"></div>' for i in range(1, 5))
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

<main id="top" class="ui" data-fx-flow="donate" data-fx-go="create" data-fx-done="result" data-fx-inline="adv-modal" data-fx-doge="../../images/doge-helper.webp{V}">
  <script type="application/json" data-fx-strings>{FLOWJSON}</script>

  <div class="u-wrap fx-head">
    <div>
      {tx('h1', 'mk.title')}
      {tx('p', 'mk.sub', 'class="fx-head-sub"')}
    </div>
    <a class="pa-about" href="../" data-t="mk.about">{T('mk.about')}</a>
  </div>

  <div class="u-wrap fx-app" id="make">
    <div class="fx-split dn-maker" data-fx-view="form">
    <div class="fx-main dn-mk-left">
      <div class="fx-modebar" data-fx-modebar></div>
      <div class="fx-tabs" role="group" aria-label="{A('mk.viewLabel')}" data-t-aria="mk.viewLabel"><button type="button" class="fx-tab" data-i="form" data-fx-show="form" aria-pressed="true" data-t="mk.tabForm">{T('mk.tabForm')}</button><button type="button" class="fx-tab" data-i="eye" data-fx-show="preview" aria-pressed="false" data-t="mk.tabPreview">{T('mk.tabPreview')}</button></div>
      <section class="u-card ap-one fx-card" aria-label="{A('mk.formLabel')}" data-t-aria="mk.formLabel">
        <div class="fx-sec">
          <h2 class="fx-sec-h"><span class="fx-num" aria-hidden="true">1</span><span data-t="mk.sec1">{T('mk.sec1')}</span></h2>
          <div class="fx-field ap-field" {ASK('name')}>
            <label class="fx-lab ap-lab" for="name" data-t="mk.name">{T('mk.name')}</label>
            <div class="fx-control is-big" data-i="heart"><input type="text" id="name" class="dn-namein" maxlength="60" data-fx-count="{A('mk.left')}" autocomplete="off" placeholder="{A('mk.namePh')}" data-t-ph="mk.namePh" aria-describedby="name-state"></div>
            <p class="u-help ap-state" id="name-state" data-t="mk.nameHelp">{T('mk.nameHelp')}</p>
          </div>
          <div class="fx-field ap-field" data-fx-optional {ASK('about')}>
            <label class="fx-lab ap-lab" for="about"><span data-t="mk.desc">{T('mk.desc')}</span> <span class="fx-opt ap-opt" data-t="mk.optional">{T('mk.optional')}</span><span class="dn-count" id="about-count" hidden>0 / 280</span></label>
            <div class="fx-control" data-i="text"><textarea id="about" class="dn-about-in" maxlength="280" data-fx-count="{A('mk.left')}" rows="3" placeholder="{A('mk.descPh')}" data-t-ph="mk.descPh"></textarea></div>
          </div>
        </div>
        <div class="fx-sec">
          <h2 class="fx-sec-h"><span class="fx-num" aria-hidden="true">2</span><span data-t="mk.sec2">{T('mk.sec2')}</span></h2>
          <div class="fx-field ap-field" data-fx-addr {ASK('addr')}>
            <label class="fx-lab ap-lab" for="addr" data-t="mk.addr">{T('mk.addr')}</label>
            <div class="fx-control" data-i="wallet">
              <input type="text" id="addr" class="fx-mono" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="{A('mk.addrPh')}" data-t-ph="mk.addrPh" aria-describedby="addr-state">
              <span class="fx-tools"><button type="button" class="fx-tool" data-i="paste" data-fx-paste hidden aria-label="{A('mk.pasteLabel')}" data-t-aria="mk.pasteLabel" data-fx-paste-fail="{A('mk.pasteFail')}"><span class="fx-tl" data-t="mk.paste">{T('mk.paste')}</span></button><button type="button" class="fx-tool" data-i="scan" id="scan" hidden aria-label="{A('mk.scanLabel')}" data-t-aria="mk.scanLabel"><span class="fx-tl" data-t="mk.scan">{T('mk.scan')}</span></button></span>
              <span class="fx-mark" aria-hidden="true"></span>
            </div>
            <p class="u-help ap-state" id="addr-state" role="status" aria-live="polite" data-t="mk.addrHelp">{T('mk.addrHelp')}</p>
          </div>
        </div>
        <div class="fx-sec">
          <h2 class="fx-sec-h"><span class="fx-num" aria-hidden="true">3</span><span data-t="mk.sec3">{T('mk.sec3')}</span> <span class="fx-sec-opt" data-t="mk.optional">{T('mk.optional')}</span></h2>
          <div class="fx-simple-only" data-fx-step data-fx-ask="{A('ask.goalPick')}" data-t-ask="ask.goalPick">
            <div class="fx-cards" data-fx-choice="goal" data-fx-derive="goal" aria-label="{A('mk.goalPick')}" data-t-aria="mk.goalPick">
              <button type="button" class="fx-pick" data-fx-pick="yes" data-i="target"><b data-t="mk.goalYes">{T('mk.goalYes')}</b><small data-t="mk.goalYesSub">{T('mk.goalYesSub')}</small></button>
              <button type="button" class="fx-pick" data-fx-pick="no" data-fx-clear="goal" data-i="none"><b data-t="mk.goalNo">{T('mk.goalNo')}</b><small data-t="mk.goalNoSub">{T('mk.goalNoSub')}</small></button>
            </div>
          </div>
          <div class="fx-field ap-field" data-fx-optional data-fx-step data-fx-required data-fx-when="goal=yes" data-fx-ask="{A('ask.goal')}" data-t-ask="ask.goal" data-fx-yay="{A('yay.goal')}" data-t-yay="yay.goal">
            <label class="ap-sr" for="goal" data-t="mk.goal">{T('mk.goal')}</label>
            <div class="fx-control" data-i="target">
              <input type="text" id="goal" inputmode="decimal" autocomplete="off" placeholder="{A('mk.goalPh')}" data-t-ph="mk.goalPh" aria-describedby="goal-state">
              <label class="ap-sr" for="goal-unit" data-t="mk.goalUnit">{T('mk.goalUnit')}</label>
              <select id="goal-unit" class="fx-unit" data-fx-chips>{cur_opts}</select>
            </div>
            <p class="u-help ap-state" id="goal-state" data-t="mk.goalHelp">{T('mk.goalHelp')}</p>
          </div>
        </div>
        <div class="fx-sec fx-more" data-fx-more="adv-modal">
          <h2 class="fx-sec-h"><span class="fx-num" aria-hidden="true">4</span><span data-t="mk.more">{T('mk.more')}</span> <span class="fx-sec-opt" data-t="mk.optional">{T('mk.optional')}</span></h2>
          <div class="fx-more-in"></div>
        </div>
        <div class="fx-actions ap-bar">
          <div class="ap-left"><button type="button" class="u-btn fx-go" id="create" disabled data-t="mk.create">{T('mk.create')}</button></div>
          <button type="button" class="ap-gear" id="adv-open" data-fx-badge-for="adv-modal" data-fx-badge-label="{A('adv.setCount')}">{GEAR}<span class="fx-gl" data-t="adv.open">{T('adv.open')}</span></button>
        </div>
        <p class="fx-edit dn-edit" id="edit-note" hidden></p>
      </section>

      <section class="u-card ap-result fx-ready" id="result" aria-labelledby="h-res" hidden>
        <div class="fx-ready-h"><span class="ap-ck" aria-hidden="true"></span><div><h2 id="h-res" data-t="res.title">{T('res.title')}</h2>{tx('p', 'res.sub')}</div></div>
        <div class="fx-ready-grid">
          <div>
            <div class="fx-linkbox">
              <label class="ap-sr" for="out-url" data-t="res.link">{T('res.link')}</label>
              <input type="text" id="out-url" readonly spellcheck="false" aria-describedby="copied">
              <button type="button" class="u-btn fx-copy ap-copy" id="copy" data-t="res.copy">{T('res.copy')}</button>
            </div>
            <p class="ap-copied" id="copied" role="status" aria-live="polite"></p>
            <div class="fx-tiles dn-acts" role="group" aria-label="{A('res.moreWays')}" data-t-aria="res.moreWays">
              <button type="button" class="fx-tile" data-i="share" id="share" hidden data-t="res.share">{T('res.share')}</button>
              <a class="fx-tile" data-i="open" id="open-page" target="_blank" rel="noopener" data-t="res.open">{T('res.open')}</a>
              <a class="fx-tile" data-i="mail" id="send-email" href="#" data-t="res.email">{T('res.email')}</a>
              <a class="fx-tile" data-i="sms" id="send-sms" href="#" data-t="res.text">{T('res.text')}</a>
              <a class="fx-tile" data-i="x" id="send-x" href="#" target="_blank" rel="noopener" data-t="res.x">{T('res.x')}</a>
            </div>
            <div class="fx-notes">
              <p class="u-help" id="keep-note"></p>
              <p class="ap-calm" data-t="res.reuse">{T('res.reuse')}</p>
              <p class="ap-calm ap-getv"><span class="ap-verified-ck" aria-hidden="true"></span><span><strong>Next step (optional): get the green Verified badge.</strong> It shows visitors the page is really yours. <a href="../../verified/">Add your address to the public list</a>. Free, about five minutes.</span></p>
              <p class="ap-calm" id="qr-short" hidden data-t="res.qrShort">{T('res.qrShort')}</p>
            </div>
          </div>
          <div class="fx-qrcard"><div class="ap-qr" id="qr" role="img" aria-label="{A('res.qr')}" data-t-aria="res.qr"></div>{tx('span', 'res.qrCaption')}<button type="button" class="u-btn alt sm fx-ico" data-i="download" id="qr-png" data-t="res.qrPng">{T('res.qrPng')}</button></div>
        </div>
        <div class="fx-acc dn-more">
          <details id="more-embed">
            <summary><span class="fx-sum-i" data-i="code" aria-hidden="true"></span><span class="fx-sum-t"><span data-t="res.embed">{T('res.embed')}</span>{tx('small', 'res.embedSub')}</span></summary>
            <div class="fx-acc-in dn-in">
              {tx('h3', 'res.embedFrame')}
              <div class="u-code"><div class="bar"><span>HTML</span></div><pre tabindex="0"><code id="embed-frame"></code></pre></div>
              <p><button type="button" class="u-btn alt sm" id="copy-frame" data-t="res.embedCopy">{T('res.embedCopy')}</button></p>
              {tx('h3', 'res.embedButton')}
              <div class="u-code"><div class="bar"><span>HTML</span></div><pre tabindex="0"><code id="embed-button"></code></pre></div>
              <p><button type="button" class="u-btn alt sm" id="copy-button" data-t="res.embedCopy">{T('res.embedCopy')}</button></p>
            </div>
          </details>
          <details id="more-print">
            <summary><span class="fx-sum-i" data-i="print" aria-hidden="true"></span><span class="fx-sum-t"><span data-t="res.print">{T('res.print')}</span>{tx('small', 'res.printSub')}</span></summary>
            <div class="fx-acc-in dn-in">
              {tx('p', 'res.printHelp', 'class="u-help"')}
              <div class="fx-row"><label class="ap-sr" for="paper" data-t="res.paper">{T('res.paper')}</label><div class="fx-control"><select id="paper" data-fx-cards><option value="a4" data-i="page" data-sub="{A('sheet.a4Sub')}" data-t="sheet.a4">{T('sheet.a4')}</option><option value="letter" data-i="page" data-sub="{A('sheet.letterSub')}" data-t="sheet.letter">{T('sheet.letter')}</option><option value="card" data-i="card" data-sub="{A('sheet.cardSub')}" data-t="sheet.card">{T('sheet.card')}</option></select></div><button type="button" class="u-btn alt fx-ico" data-i="print" id="print" data-t="res.printGo">{T('res.printGo')}</button></div>
            </div>
          </details>
          <details id="more-overlay">
            <summary><span class="fx-sum-i" data-i="stream" aria-hidden="true"></span><span class="fx-sum-t"><span data-t="res.overlay">{T('res.overlay')}</span>{tx('small', 'res.overlaySub')}</span></summary>
            <div class="fx-acc-in dn-in">
              {tx('p', 'res.overlayHelp', 'class="u-help"')}
              <div class="dn-ovgrid">
                <div class="fx-field"><label class="fx-lab" for="ov-w" data-t="res.overlayWidth">{T('res.overlayWidth')}</label><div class="fx-control"><input type="number" id="ov-w" min="240" max="1920" step="10" inputmode="numeric"></div></div>
                <div class="fx-field"><label class="fx-lab" for="ov-pos" data-t="res.overlayPos">{T('res.overlayPos')}</label><div class="fx-control"><select id="ov-pos"><option value="bottom" data-t="res.overlayBottom">{T('res.overlayBottom')}</option><option value="top" data-t="res.overlayTop">{T('res.overlayTop')}</option></select></div></div>
                <div class="fx-field"><label class="fx-lab" for="ov-theme" data-t="res.overlayTheme">{T('res.overlayTheme')}</label><div class="fx-control"><select id="ov-theme"><option value="dark" data-t="res.overlayDark">{T('res.overlayDark')}</option><option value="light" data-t="res.overlayLight">{T('res.overlayLight')}</option><option value="clear" data-t="res.overlayClear">{T('res.overlayClear')}</option></select></div></div>
              </div>
              <div>
                <label class="fx-switch-row"><span data-t="res.overlaySound">{T('res.overlaySound')}</span><input type="checkbox" class="u-switch" id="ov-sound"></label>
                <label class="fx-switch-row"><span data-t="res.overlayMotion">{T('res.overlayMotion')}</span><input type="checkbox" class="u-switch" id="ov-motion"></label>
                <label class="fx-switch-row"><span data-t="res.overlayTest">{T('res.overlayTest')}</span><input type="checkbox" class="u-switch" id="ov-test"></label>
              </div>
              <div class="fx-linkbox">
                <label class="ap-sr" for="ov-url" data-t="res.overlayLink">{T('res.overlayLink')}</label>
                <input type="text" id="ov-url" readonly spellcheck="false">
                <button type="button" class="u-btn fx-copy" id="ov-copy" data-t="res.overlayCopy">{T('res.overlayCopy')}</button>
              </div>
              <p class="fx-row"><a class="u-btn alt sm fx-ico" data-i="open" id="ov-open" target="_blank" rel="noopener" data-t="res.overlayOpen">{T('res.overlayOpen')}</a></p>
              <p class="u-help"><span data-t="res.overlaySteps">{T('res.overlaySteps')}</span> <a href="../#overlay" data-t="res.overlayGuide">{T('res.overlayGuide')}</a></p>
            </div>
          </details>
        </div>
      </section>
      <p class="ap-quiet fx-quiet"><button type="button" class="ap-textbtn fx-ico" data-i="list" id="mine-open" data-t="mine.open">{T('mine.open')}</button> <span class="fx-dot" aria-hidden="true">&middot;</span> <span data-t="mk.tipsInstead">{T('mk.tipsInstead')}</span> <a href="../../tip/app/" data-t="mk.tipsLink">{T('mk.tipsLink')}</a></p>
    </div>

    <aside class="fx-preview dn-mk-right" aria-label="{A('mk.preview')}" data-t-aria="mk.preview">
      <p class="fx-prev-l"><span class="fx-live" aria-hidden="true"></span><span data-t="mk.preview">{T('mk.preview')}</span></p>
      <div class="fx-phone">
        <div class="fx-screen dn-prev-frame">
          <div class="dn-prev-empty fx-skel" id="preview-empty" aria-hidden="false"><i class="s1"></i><i class="s2"></i><i class="s3"></i><p class="fx-skel-note"><img src="../../images/doge-helper.webp{V}" alt="" width="96" height="96"><span data-t="mk.previewEmpty">{T('mk.previewEmpty')}</span></p><i class="s4"></i></div>
          <div id="preview"></div>
        </div>
      </div>
      {tx('p', 'mk.previewNote', 'class="fx-prev-note"')}
    </aside>
    </div>
  </div>

  <dialog class="u-modal fx-dlg" id="adv-modal" aria-labelledby="adv-title">
    <div class="m-head"><h3 id="adv-title" data-t="adv.title">{T('adv.title')}</h3><button type="button" class="m-x" data-close aria-label="{A('ui.close')}" data-t-aria="ui.close">&times;</button></div>
    <div class="m-body dn-mbody">
      <div class="fx-msec">
        {tx('h4', 'adv.picture', 'data-i="image"')}
        <div class="fx-drop">
          <span class="fx-thumb dn-pic-thumb" id="pic-thumb" data-i="image" data-fx-track></span>
          <span class="fx-drop-t"><b data-t="adv.pictureChoose">{T('adv.pictureChoose')}</b><span data-t="adv.pictureDrop">{T('adv.pictureDrop')}</span></span>
          <input type="file" id="pic-file" accept="image/png,image/jpeg,image/webp" aria-label="{A('adv.pictureChoose')}" data-t-aria="adv.pictureChoose">
        </div>
        <p class="fx-row" style="margin-top:6px"><button type="button" class="ap-textbtn" id="pic-remove" hidden data-t="adv.pictureRemove">{T('adv.pictureRemove')}</button></p>
        <div class="fx-field">
          <label class="fx-lab" for="pic-url" data-t="adv.pictureUrl">{T('adv.pictureUrl')}</label>
          <div class="fx-control" data-i="link"><input type="url" id="pic-url" autocomplete="off" spellcheck="false" placeholder="{A('adv.pictureUrlPh')}" data-t-ph="adv.pictureUrlPh" aria-describedby="pic-state"></div>
          <p class="u-help ap-state" id="pic-state" role="status" aria-live="polite" data-t="adv.pictureHelp">{T('adv.pictureHelp')}</p>
        </div>
      </div>

      <div class="fx-msec">
        {tx('h4', 'adv.amounts', 'id="amt-l" data-i="coin"')}
        <div class="fx-field">
          <div class="fx-amts dn-amts" role="group" aria-labelledby="amt-l">{amts}</div>
          <p class="u-help ap-state" id="amt-state" data-t="adv.amountsHelp">{T('adv.amountsHelp')}</p>
        </div>
      </div>

      <div class="fx-msec">
        {tx('h4', 'adv.accent', 'id="pal-l" data-i="palette"')}
        <div class="fx-swatches dn-palette"><div class="fx-swatches dn-palette" id="palette" role="radiogroup" aria-labelledby="pal-l"></div><label class="fx-custom dn-custom" for="accent-custom"><input type="color" id="accent-custom" value="#c98a00"> <span data-t="adv.accentCustom">{T('adv.accentCustom')}</span></label></div>
      </div>

      <div class="fx-msec">
        {tx('h4', 'adv.thanks', 'data-i="heart"')}
        <div class="fx-field">
          <label class="ap-sr" for="thanks" data-t="adv.thanks">{T('adv.thanks')}</label>
          <div class="fx-control" data-i="sparkle"><input type="text" id="thanks" maxlength="140" data-fx-count="{A('mk.left')}" autocomplete="off" placeholder="{A('adv.thanksPh')}" data-t-ph="adv.thanksPh" aria-describedby="thanks-help"></div>
          <p class="u-help" id="thanks-help" data-t="adv.thanksHelp">{T('adv.thanksHelp')}</p>
        </div>
      </div>

      <div class="fx-msec">
        {tx('h4', 'adv.since', 'data-i="calendar"')}
        <div class="fx-field">
          <label class="ap-sr" for="since" data-t="adv.since">{T('adv.since')}</label>
          <div class="fx-control" data-i="calendar"><input type="date" id="since" class="dn-date" min="2013-01-01" max="2099-12-31" aria-describedby="since-help"></div>
          <p class="u-help" id="since-help" data-t="adv.sinceHelp">{T('adv.sinceHelp')}</p>
        </div>
        <label class="fx-switch-row"><span data-t="adv.sinceAll">{T('adv.sinceAll')}</span><input type="checkbox" class="u-switch" id="since-all"></label>
      </div>

      <div class="fx-msec">
        {tx('h4', 'adv.theme', 'id="theme-h" data-i="eye"')}
        <div class="fx-seg dn-radios" role="radiogroup" aria-labelledby="theme-h"><label><input type="radio" name="theme" id="theme-l" value="light" checked><span data-t="adv.themeLight">{T('adv.themeLight')}</span></label><label><input type="radio" name="theme" id="theme-d" value="dark"><span data-t="adv.themeDark">{T('adv.themeDark')}</span></label></div>
      </div>

      <div class="fx-msec">
        {tx('h4', 'adv.server', 'data-i="server"')}
        <div class="fx-field">
          <label class="ap-sr" for="server" data-t="adv.server">{T('adv.server')}</label>
          <div class="fx-control" data-i="server"><input type="url" id="server" autocomplete="off" spellcheck="false" placeholder="{A('adv.serverPh')}" data-t-ph="adv.serverPh" aria-describedby="server-state"></div>
          <p class="u-help ap-state" id="server-state" data-t="adv.serverHelp">{T('adv.serverHelp')}</p>
        </div>
      </div>
    </div>
    <div class="m-foot"><button type="button" class="u-btn sm" data-close data-t="adv.done">{T('adv.done')}</button></div>
  </dialog>

  <dialog class="u-modal fx-dlg" id="mine-modal" aria-labelledby="mine-title">
    <div class="m-head"><h3 id="mine-title" data-t="mine.title">{T('mine.title')}</h3><button type="button" class="m-x" data-close aria-label="{A('ui.close')}" data-t-aria="ui.close">&times;</button></div>
    <div class="m-body">
      <div class="fx-empty" id="mine-empty"><img src="../../images/doge-helper.webp{V}" alt="" width="96" height="96"><b data-t="mine.emptyTitle">{T('mine.emptyTitle')}</b><span data-t="mine.empty">{T('mine.empty')}</span></div>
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
<script src="../../forms.js{V}" defer></script>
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
