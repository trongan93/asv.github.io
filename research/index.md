---
layout: page
title: Research
nav:
  zh: 研究
  order: 1
  tooltip: Publications and research areas
scene: research
script: research
sections:
  - { id: profiles, zh: 學術檔案, en: Profiles }
  - { id: themes, zh: 研究成果, en: Results }
  - { id: selected, zh: 代表著作, en: Selected }
  - { id: papers, zh: 全部著作, en: All publications }
---

{% capture lead %}
<p lang="zh-Hant">AeroSat Vision Lab 致力於神經網路、電腦視覺與遙測技術在航太與衛星應用領域的前瞻研究。我們專注於太空載具之人工智慧自主系統開發，特別是以 OrbitAI 為核心的嵌入式 AI 平台。</p>
<p lang="en">AeroSat Vision Lab advances neural networks, computer vision, and remote sensing for aerospace and satellite systems. Our work centres on AI-driven autonomy for spacecraft — combining deep learning, embedded computing, and space-grade sensor integration to change how intelligent systems operate in orbit.</p>
{% endcapture %}
{% capture tools %}{% include search-box.html placeholder="搜尋著作 Find a paper" %}<a class="hits js-only" href="#papers" hidden></a>{% endcapture %}
{% include opening.html scene=page.scene zh="研究" en="Research" lead=lead tools=tools %}
{% include scale.html sections=page.sections %}

<section class="band band--tight" id="profiles"><div class="wrap record">
{% include research/figures.html %}
<div class="profiles">
<h2 class="duo"><span lang="zh-Hant">學術檔案</span> <span lang="en">Scholarly Profiles</span></h2>
<p><span lang="zh-Hant">完整且持續更新的出版紀錄，請參閱以下學術檔案。</span><span lang="en">The records below are the authoritative, continuously updated source — this page is generated from ORCID.</span></p>
{% include research/profiles.html %}
</div>
</div></section>

<section class="band" id="themes" data-dark="true">
<div class="wrap themes-head"><h2 class="duo"><span lang="zh-Hant">研究成果</span> <span lang="en">Research Results</span></h2><p><span lang="zh-Hant">四個研究方向，先看本實驗室論文與計畫的成果影像，再以可操作的示範親自試試背後的概念。</span> <span lang="en">Four research areas: first what our lab has reached, in pictures from our own papers and projects, then a demonstration to try the idea behind it.</span></p></div>
{% include area-grid.html %}
</section>

<section class="band" id="selected"><div class="wrap selected">
<h2 class="duo"><span lang="zh-Hant">代表著作</span> <span lang="en">Selected Publications</span></h2>
<div class="selected-first">
{% include research/chosen.html lookup="Cloud-Aware SAR Fusion" %}
</div>
<div class="selected-more">
{% include research/chosen.html lookup="doi:10.1109/JSTARS.2024.3357093" %}
{% include research/chosen.html lookup="doi:10.1109/JSTARS.2023.3328118" %}
</div>
</div></section>

<section class="band" id="papers"><div class="wrap">
{% include research/papers.html %}
</div></section>
