---
layout: page
title: Formosa PERSIST
description: "Formosa PERSIST, a satellite and drone relay that keeps watching one event: undersea cables, disaster response and support abroad. AeroSat Vision Lab, Taipei Tech."
sitemap: true
scene: projects
---
{% comment %}
  slides.html is a finished file of its own: replace it, do not edit it. A default in _config.yaml keeps it and the PDF out of the
  sitemap; `sitemap: true` above is for this page. The number after "?v=" makes browsers fetch a file again after it was replaced.
{% endcomment %}
{% assign v = site.time | date: "%s" | prepend: "?v=" %}

{% capture lead %}
<p lang="zh-Hant">衛星與無人機接力之事件持續觀測網</p>
<p lang="en">A satellite and drone relay that keeps watching one event</p>
{% endcapture %}
{% include opening.html kind="low" scene=page.scene zh="福爾摩沙恆視星網" en="Formosa PERSIST" lead=lead %}

<div class="wrap about">
<div class="pair">
<p lang="zh-Hant">衛星每次過境只看得到幾分鐘，會移動、會擴散的事件常常就此跟丟。Formosa PERSIST 為「事件」排程，讓衛星與無人機像接力賽一樣，持續掌握同一個事件，應用於海纜安全、災害應變與境外支援。</p>
<p lang="en">A satellite sees a place for only minutes at each pass, so events that move or spread are often lost. Formosa PERSIST schedules the event, not the satellite: satellites and drones take over from each other to keep watching it, for undersea cable safety, disaster response and support abroad.</p>
<p class="small" lang="zh-Hant">「2026 衛星數位應用創新大賽」創意組參賽作品</p>
<p class="small" lang="en">Entry in the 2026 Satellite Digital Application Innovation Competition, Creative group</p>
</div>
</div>

<section class="band" id="video"><div class="wrap">
<div class="band-head">
<h2 class="duo"><span lang="zh-Hant">影片</span> <span lang="en">Video</span></h2>
<div><p lang="zh-Hant">全長 5 分 45 秒，台灣國語配音，畫面已含字幕。</p><p lang="en">5 min 45 s, narrated in Taiwan Mandarin, with Chinese captions in the picture.</p></div>
</div>
<div class="video"><video controls playsinline preload="metadata" width="1920" height="1080" poster="{{ "/persist/persist-poster.webp" | relative_url }}{{ v }}" src="{{ "/persist/persist-video.mp4" | relative_url }}{{ v }}" aria-label="福爾摩沙恆視星網 Formosa PERSIST"></video></div>
</div></section>

<section class="band" id="slides"><div class="wrap">
<div class="band-head">
<h2 class="duo"><span lang="zh-Hant">簡報</span> <span lang="en">Slides</span></h2>
<div><p lang="zh-Hant">按鍵：← → 翻頁，L 切換中英文，G 總覽，F 全螢幕。</p><p lang="en">Keys: ← → to move, L for language, G for overview, F for full screen.</p></div>
</div>
<div class="btns">
<a class="btn f" href="{{ "/persist/slides.html" | relative_url }}" target="_blank" rel="noopener"><span><span lang="zh-Hant">開啟簡報</span> <span lang="en">Open the slides</span></span>{% include icon.html icon="arrow-up-right" %}</a>
<a class="btn" href="{{ "/persist/slides.html" | relative_url }}?lang=en" target="_blank" rel="noopener"><span><span lang="zh-Hant">英文版</span> <span lang="en">English version</span></span>{% include icon.html icon="arrow-up-right" %}</a>
<a class="btn" href="{{ "/persist/persist-slides.pdf" | relative_url }}{{ v }}" download="persist-slides.pdf">{% include icon.html icon="download" %}<span><span lang="zh-Hant">下載 PDF</span> <span lang="en">Download PDF</span> (5.2 MB)</span></a>
</div>
<p class="small mid drawn"><span lang="zh-Hant">圖中範圍、路徑與衛星模型皆為示意。</span> <span lang="en">Coverage, routes and satellite models are illustrative.</span></p>
</div></section>
