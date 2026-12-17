---
title: Lab News
nav:
  order: 4
  tooltip: Research results, events, and lab updates
redirect_from:
  - /blog/
---

# {% include icon.html icon="fa-regular fa-newspaper" %}最新消息 Lab News

實驗室的研究成果、演講與活動、國際合作、教學與實驗室生活。

Research results, talks and events, collaborations, teaching and life in the lab.

{% include section.html %}

{% comment %}
  Categories come from _data/news-categories.yaml; each post sets
  `news_category:` to one of their ids. The filter links are .tag elements with
  data-tag, so _scripts/search.js matches them against the badge in each
  card and marks the active one.
{% endcomment %}
{% assign news_posts = site.posts | where_exp: "p", "p.news_category" %}

<div class="news-filter" role="navigation" aria-label="Filter news by category">
  <a href="./" class="news-filter-all">全部 All<span>{{ news_posts.size }}</span></a>
  {%- for cat in site.data.news-categories %}
    {%- assign cat_posts = news_posts | where: "news_category", cat.id %}
    {%- if cat_posts.size > 0 %}
  <a href="./?search=&quot;tag: {{ cat.id }}&quot;" class="tag news-filter-cat news-cat-{{ cat.id }}" data-tag="{{ cat.id }}">{% include icon.html icon=cat.icon %}{{ cat.label }} {{ cat.label-en }}<span>{{ cat_posts.size }}</span></a>
    {%- endif %}
  {%- endfor %}
</div>

{% include search-box.html %}

{% include search-info.html %}

{% comment %}
  The posts as a timeline, newest first: a line down the page with a marker
  for every post, the posts alternating to either side of it, and the years
  as stations along it. See _styles/timeline.scss and _scripts/timeline.js.
  Each year's list is a search group, so a year with no match folds away
  together with its heading.
{% endcomment %}
{% assign by_year = site.posts | group_by_exp: "p", "p.date | date: '%Y'" | sort: "name" | reverse %}

<div class="timeline" data-timeline>
<div class="timeline-spine" aria-hidden="true"><span></span></div>
<nav class="timeline-jump" aria-label="Jump to year">
<span>前往 Jump to</span>
{%- for year in by_year %}
<a href="#news-{{ year.name }}">{{ year.name }}</a>
{%- endfor %}
</nav>
{% for year in by_year %}
<h3 class="timeline-year" id="news-{{ year.name }}"><span class="timeline-year-number">{{ year.name }}</span><span class="timeline-year-count">{{ year.items.size }} {% if year.items.size == 1 %}post{% else %}posts{% endif %}</span></h3>
<ol class="timeline-list" data-search-group>
{%- for p in year.items %}
{% include timeline-entry.html post=p %}
{%- endfor %}
</ol>
{% endfor %}
</div>
