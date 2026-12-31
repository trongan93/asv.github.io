---
layout: page
title: Formosa PERSIST
description: Review draft of the slides and the video of Formosa PERSIST, for members of the lab.
robots: noindex
sitemap: false
scene: projects
script: persist
sections:
  - { id: video, zh: 影片, en: Video }
  - { id: slides, zh: 簡報, en: Slides }
  - { id: transcript, zh: 旁白稿, en: Transcript }
  - { id: feedback, zh: 意見回饋, en: Feedback }
# the narration, slide by slide; `at` is the second of the video at which it starts
transcript:
  - at: 0
    clock: "0:00"
    zh: 封面
    en: Cover
    text: |
      大家好，我們是北科大 AeroSat Vision Lab。
      這個作品叫做「福爾摩沙恆視星網」，讓衛星跟無人機像接力賽一樣，盯住同一個事件。
  - at: 13
    clock: "0:13"
    zh: 第 1 頁
    en: Slide 1
    text: |
      到 2031 年，臺灣會有十餘顆國家衛星，還有大量的無人機。
      可是現在每顆衛星各自排程，每次過境只看得到幾分鐘。
      關掉 AIS 的船，常常就在兩次拍攝之間跟丟了。
      這些資產在 2027 到 2029 年集中到位，所以協調層必須先準備好。
  - at: 38
    clock: "0:38"
    zh: 第 2 頁
    en: Slide 2
    text: |
      我們不是替衛星排程，而是替「事件」排程。
      SAR 先穿過雲層確認，光學衛星再看清楚，立方衛星補上空檔，最後交給無人機。
      這裡用可疑船舶當例子，颱風跟境外災害也是用同一套系統。
      它靠三個機制。
      第一，事件分身會預測目標接下來往哪裡去。
      第二，使用者只要給精度門檻，系統在快要超標的時候，才安排最便宜的觀測。
      第三，交棒時傳一個 KB 級的接力棒，下一棒就能對準目標。
  - at: 79
    clock: "1:19"
    zh: 第 3 頁
    en: Slide 3
    text: |
      為什麼一定要用衛星？
      近岸海纜的損壞，八成以上是人為的，所以要在船靠近之前就先掌握。
      可是船可以關掉 AIS，岸置雷達只看得到近岸，無人機沒有人指路，也不知道要往哪裡飛。
      能經常涵蓋整個經濟海域，又能穿透颱風雲層的，就是衛星。
  - at: 105
    clock: "1:45"
    zh: 第 4 頁
    en: Slide 4
    text: |
      我們的創新，在於使用者不用指定衛星，只要給精度門檻，系統就會自動調度接力。
      成效看的是不確定性，不是拍了幾張影像。
      NASA 的 FAME，還有德州農工大學的 3D-CHESS，已經證明這個方向可行。
      但是它們還沒有用在一個國家的真實機隊上，這正是我們要補上的。
  - at: 132
    clock: "2:12"
    zh: 第 5 頁
    en: Slide 5
    text: |
      技術上，只需要新開發中間這一層，也就是地面協調軟體。
      上層的衛星跟無人機，都是既有或已經規劃的資產，下層是即時事件頁。
      不需要新衛星，也不必等福衛九號，先用開放資料跟商用 SAR 就能驗證。
  - at: 154
    clock: "2:34"
    zh: 第 6 頁
    en: Slide 6
    text: |
      五個元件都有基礎，也都有負責的成員，而且不只是論文。
      影像壓縮跟雲下重建，已經在立方衛星的運算模組上完成地面實測。
      無人機追蹤，把跟錯目標的次數減少了將近六成。
      接力棒走無人機鏈路，換算起來只要 0.1 秒。
  - at: 177
    clock: "2:57"
    zh: 第 7 頁
    en: Slide 7
    text: |
      右邊是我們實際算出來的結果。
      宜蘭外海的一個點，如果只靠福衛五號，48 小時才有一次機會。
      六顆衛星聯合起來，平均間隔縮短到 16 小時。
      可是最大空窗還是有 24 小時，12 節的船已經走了五百多公里，
      所以還需要 SAR 星系跟無人機來接棒。
      左邊是三年的驗證規劃：先做數位孿生，再實機交棒，
      目標是 2029 年前，找一個單位試行。
  - at: 214
    clock: "3:34"
    zh: 第 8 頁
    en: Slide 8
    text: |
      接下來看三個應用，第一個是海纜。
      海巡署的黑名單已經增加到 98 艘，近岸海纜每年損壞七到八起。
      船關掉 AIS 之後，就算拍到一張，還是會跟丟。
      PERSIST 讓衛星接力盯住同一艘船，在它靠近海纜之前，就交給無人機。
  - at: 239
    clock: "3:59"
    zh: 第 9 頁
    en: Slide 9
    text: |
      第二個是颱風、地震跟坍方。
      災情最緊急的時候，光學影像常常被雲遮住，福衛五號又要兩天才回來一次。
      PERSIST 先用 SAR 穿過雲層，確認淹水跟坍方，雲散了，再用福衛八號看細節。
      接著派短程無人機去查證道路，災損地圖就能持續更新。
  - at: 265
    clock: "4:25"
    zh: 第 10 頁
    en: Slide 10
    text: |
      第三個是境外災害。
      2025 年 2 月，福衛五號支援過斐濟。
      那裡離臺灣將近八千公里，無人機到不了，只能靠衛星。
      PERSIST 協調臺灣跟夥伴的衛星，把單張影像，變成每天多次更新的災損地圖。
  - at: 287
    clock: "4:47"
    zh: 第 11 頁
    en: Slide 11
    text: |
      商業上，客戶買的不是影像，而是「不確定性低於門檻」這個結果。
      我們草估，近岸海纜每年光是維修就接近一億元，這還沒算斷訊的損失。
      收入有三種。
      第一，政府跟海纜營運商訂閱。
      第二，衛星跟無人機業者加入接力，平台收服務費。
      第三，軟體跟著臺灣的無人機與衛星服務一起出口。
  - at: 317
    clock: "5:17"
    zh: 第 12 頁
    en: Slide 12
    text: |
      最後看規模。
      短期先守住海纜，中期讓國家衛星跟無人機業者共用一個協調層，
      長期就跟著無人機外銷走向亞太。
      成效用四個指標來驗收，最大觀測空窗的基準已經算出來，其他三個會在驗證階段量測。
      讓臺灣的每一顆衛星、每一架無人機，都為同一個事件接力。
      謝謝大家。
pronunciation:
  - "短期、中期、長期：期 ㄑㄧˊ"
  - "量測：ㄌㄧㄤˊ ㄘㄜˋ"
  - "間隔：ㄐㄧㄢˋ ㄍㄜˊ"
  - "坍方：ㄊㄢ ㄈㄤ"
  - "AIS、SAR、KB：逐字母唸"
  - "PERSIST：唸成英文單字 persist"
  - "3D-CHESS：唸 3D chess"
---
{% comment %}
  An unlisted page for members of the lab: no `nav:`, no link from any other page, `robots: noindex`; the slides and the PDF
  are kept out of the sitemap by a default in _config.yaml. slides.html is a finished file of its own: replace it, do not edit it.
{% endcomment %}
{% assign mail = "PERSIST 意見" | uri_escape | prepend: "?subject=" | prepend: site.links.email | prepend: "mailto:" %}

{% capture lead %}
<p lang="zh-Hant">衛星與無人機接力之事件持續觀測網</p>
<p lang="en">A satellite and drone relay that keeps watching one event</p>
<p><strong lang="zh-Hant">決審簡報審閱版，內容可能更動。</strong> <span lang="en">Draft for review; the content may change.</span></p>
{% endcapture %}
{% include opening.html kind="low" scene=page.scene zh="福爾摩沙恆視星網" en="Formosa PERSIST" lead=lead %}
{% include scale.html sections=page.sections %}

<section class="band" id="video"><div class="wrap">
<div class="band-head">
<h2 class="duo"><span lang="zh-Hant">影片</span> <span lang="en">Video</span></h2>
<div><p lang="zh-Hant">全長 5 分 46 秒，台灣國語配音，畫面已含字幕。</p><p lang="en">5 min 46 s, narrated in Taiwan Mandarin, with Chinese captions in the picture.</p></div>
</div>
<div class="video"><video controls playsinline preload="metadata" width="1920" height="1080" poster="{{ "/persist/persist-poster.webp" | relative_url }}" aria-label="福爾摩沙恆視星網 Formosa PERSIST">
<source src="{{ "/persist/persist-video.mp4" | relative_url }}" type="video/mp4">
<track kind="captions" srclang="zh-Hant" label="中文字幕" src="{{ "/persist/persist-video.zh-TW.vtt" | relative_url }}">
</video></div>
</div></section>

<section class="band" id="slides"><div class="wrap">
<div class="band-head">
<h2 class="duo"><span lang="zh-Hant">簡報</span> <span lang="en">Slides</span></h2>
<div><p lang="zh-Hant">按鍵：← → 翻頁，L 切換中英文，G 總覽，N 講稿，F 全螢幕。</p><p lang="en">Keys: ← → to move, L for language, G for overview, N for the script, F for full screen.</p></div>
</div>
<div class="btns">
<a class="btn f" href="{{ "/persist/slides.html" | relative_url }}" target="_blank" rel="noopener"><span><span lang="zh-Hant">開啟簡報</span> <span lang="en">Open the slides</span></span>{% include icon.html icon="arrow-up-right" %}</a>
<a class="btn" href="{{ "/persist/slides.html" | relative_url }}?lang=en" target="_blank" rel="noopener"><span><span lang="zh-Hant">英文版</span> <span lang="en">English version</span></span>{% include icon.html icon="arrow-up-right" %}</a>
<a class="btn" href="{{ "/persist/persist-slides.pdf" | relative_url }}" download>{% include icon.html icon="download" %}<span><span lang="zh-Hant">下載 PDF</span> <span lang="en">Download PDF</span> (5.2 MB)</span></a>
</div>
</div></section>

<section class="band" id="transcript"><div class="wrap">
<div class="band-head">
<h2 class="duo"><span lang="zh-Hant">旁白稿</span> <span lang="en">Transcript</span></h2>
<div><p lang="zh-Hant">點選時間，影片會從該處播放。</p><p lang="en">Click a time to play the video from there. The narration is in Chinese.</p></div>
</div>
<div class="rows">
{% for part in page.transcript %}<div class="row"><div class="row-in">
<span class="row-date"><button type="button" data-at="{{ part.at }}" aria-label="從 {{ part.clock }} 播放 Play from {{ part.clock }}">{% include icon.html icon="play" %} {{ part.clock }}</button></span>
<div class="row-main"><h3 class="row-title"><span lang="zh-Hant">{{ part.zh }}</span> <span lang="en">{{ part.en }}</span></h3></div>
<p class="part-text" lang="zh-Hant">{{ part.text | strip | newline_to_br }}</p>
</div></div>
{% endfor %}</div>
<div class="pronounce">
<h3><span lang="zh-Hant">發音提醒</span> <span lang="en">Pronunciation notes</span></h3>
<ul lang="zh-Hant">{% for note in page.pronunciation %}<li>{{ note }}</li>{% endfor %}</ul>
</div>
</div></section>

<section class="band" id="feedback"><div class="wrap">
<div class="band-head">
<h2 class="duo"><span lang="zh-Hant">給實驗室同學的意見回饋</span> <span lang="en">Feedback for lab members</span></h2>
<div class="btns"><a class="btn f" href="{{ mail }}">{% include icon.html icon="envelope" %}<span><span lang="zh-Hant">寄出意見</span> <span lang="en">Send feedback</span></span></a></div>
</div>
<div class="pair">
<div lang="zh-Hant">
<p>請來信至 <a href="{{ mail }}">{{ site.links.email }}</a>，每一則意見請寫明：</p>
<ol><li>簡報頁碼或影片時間</li><li>哪裡不清楚或有錯</li><li>建議怎麼改</li></ol>
<p>特別想請大家看這幾項：</p>
<ul><li>發音</li><li>數字與來源</li><li>用詞</li><li>版面</li><li>評審可能會問的問題</li></ul>
</div>
<div lang="en">
<p>Please write to <a href="{{ mail }}">{{ site.links.email }}</a>. For each comment, give:</p>
<ol><li>the slide number or the video time</li><li>what is unclear or wrong</li><li>your suggested fix</li></ol>
<p>Please look at these in particular:</p>
<ul><li>pronunciation</li><li>numbers and their sources</li><li>wording</li><li>layout</li><li>questions the judges may ask</li></ul>
</div>
</div>
</div></section>
