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

{% assign by_year = site.posts | group_by_exp: "p", "p.date | date: '%Y'" | sort: "name" | reverse %}

{% for year in by_year %}
  <h3 class="pub-year" id="news-{{ year.name }}">
    {{ year.name }}
    <span class="pub-year-count">{{ year.items.size }} {% if year.items.size == 1 %}post{% else %}posts{% endif %}</span>
  </h3>

  <div data-search-group>
    {% for p in year.items %}
      {% include post-excerpt.html lookup=p.slug %}
    {% endfor %}
  </div>
{% endfor %}
