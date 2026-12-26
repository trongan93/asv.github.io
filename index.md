---
layout: page
scene: home
script: home
sections:
  - { id: themes, zh: 研究主題, en: Themes }
  - { id: news, zh: 最新消息, en: Lab News }
  - { id: intro, zh: 實驗室簡介, en: Introduction }
  - { id: highlights, zh: 實驗室亮點, en: Highlights }
  - { id: join, zh: 加入我們, en: Join Us }
---
{% comment %}
  The home page. Each part is a file in _includes/home/ and carries its own text; what is counted or listed comes from the data files:
  the story of the opening from _data/home-story.yaml, news from _posts/, the four figures as on the pages they lead to.
  Styles _sass/pages/_home.scss, script assets/js/pages/home.js.
{% endcomment %}
{% include home/film.html %}
<div class="telling" style="--steps: {{ site.data.home-story.size }}">
<div class="story-pin">
{% include home/opening.html %}
{% include home/themes.html %}
</div>
<i class="story-mark" id="themes" style="--n: 1"></i>
{%- for idea in site.data.home-story %}<i class="story-mark" id="show-{{ idea.id }}" style="--n: {{ forloop.index }}"></i>{% endfor %}
</div>
{% include scale.html sections=page.sections %}
{% include home/sky.html %}
{% include home/news.html %}
{% include home/intro.html %}
{% include home/research.html %}
{% include home/projects.html %}
{% include home/team.html %}
{% include home/join.html %}
