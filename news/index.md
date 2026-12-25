---
layout: page
title: Lab News
nav:
  zh: 消息
  order: 4
  tooltip: Research results, events, and lab updates
redirect_from:
  - /blog/
scene: news
script: news
---

{% capture lead %}
<p lang="zh-Hant">實驗室的研究成果、演講與活動、國際合作、教學與實驗室生活。</p>
<p lang="en">Research results, talks and events, collaborations, teaching and life in the lab.</p>
{% endcapture %}
{% capture tools %}{% include news/places.html %}{% endcapture %}
{% capture scene_tools %}<button class="tool-btn" type="button" data-whole hidden>{% include icon.html icon="globe" %}<span lang="zh-Hant">整個地球</span> <span lang="en">Whole globe</span></button>{% endcapture %}
{% include opening.html kind="object" scene=page.scene zh="最新消息" en="Lab News" lead=lead tools=tools scene_tools=scene_tools %}
{% include news/scale.html %}

<section class="band news" id="posts"><div class="wrap">
{% include news/filters.html %}
{% include news/list.html %}
</div></section>
