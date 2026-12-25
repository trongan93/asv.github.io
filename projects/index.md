---
layout: page
title: Projects
nav:
  zh: 計畫
  order: 2
  tooltip: Funded programs, software, and datasets
scene: projects
script: projects
sections:
  - { id: glance, zh: 計畫概況, en: Funding }
  - { id: programs, zh: 補助計畫, en: Programs }
  - { id: note, zh: 金額說明, en: About the figures }
  - { id: teaching, zh: 教學, en: Teaching }
  - { id: writeups, zh: 專案紀錄, en: Write-ups }
---
{% comment %}
  Everything on this page comes from _data/grants.yaml and _projects/. Read the header of grants.yaml first.

  - `grants.size` counts funding RECORDS; programs are counted through `program` and `uniq`. A number always says which of the two it is.
  - Teaching is kept apart: no amounts, not in any total, outside the filters.
  - Liquid 4 has no `sum` filter and lets an unknown filter pass in silence: add up with `plus`.
  - Whatever prints an amount carries class="tex2jax_ignore", or MathJax may take the text between two "$" for a formula.
  - The time axis runs from January of the first year to the end of the last quarter in the data.
{% endcomment %}
{% assign all_grants = site.data.grants %}
{% assign teaching = all_grants | where: "category", "teaching" %}
{% assign grants = all_grants | where_exp: "g", "g.category != 'teaching'" %}
{% assign kinds = site.data.project-kinds %}

{% assign total = 0 %}{% assign first = 99999 %}{% assign last = 0 %}
{% for g in grants %}{% assign total = total | plus: g.amount %}{% endfor %}
{% for g in all_grants %}{% if g.period %}{% include projects/term.html period=g.period %}{% if term_a < first %}{% assign first = term_a %}{% endif %}{% if term_b > last %}{% assign last = term_b %}{% endif %}{% endif %}{% endfor %}
{% assign ax_start = first | divided_by: 12 | floor | times: 12 %}
{% assign ax_n = last | divided_by: 3.0 | ceil | times: 3 | minus: ax_start %}

{% assign programs = grants | map: "program" | uniq %}
{% assign active = grants | where: "status", "active" | map: "program" | uniq %}
{% assign as_pi = grants | where: "role", "pi" | map: "program" | uniq %}
{% assign disciplines = grants | map: "discipline-en" | uniq %}
{% assign agencies = all_grants | map: "agency" | uniq %}

{% capture lead %}
<p lang="zh-Hant">本實驗室的研究計畫涵蓋衛星酬載的嵌入式人工智慧、SAR 與光學影像融合、低軌衛星通訊安全，以及災害遙測應用，並由國家科學及技術委員會等單位支持。</p>
<p lang="en">Our programs span embedded AI for satellite payloads, SAR and optical image fusion, security for LEO satellite communications, and remote sensing for disaster response — supported by the National Science and Technology Council and partner institutions.</p>
{% endcapture %}
{% include opening.html kind="low" scene=page.scene zh="研究計畫" en="Projects" lead=lead %}
{% include scale.html sections=page.sections %}

<section class="band glance" id="glance"><div class="wrap">
{% include projects/glance.html %}
</div></section>

<section class="band" id="programs"><div class="wrap">
{% include projects/ledger.html %}
</div></section>

<section class="band note" id="note"><div class="wrap">
{% include projects/note.html %}
</div></section>

<section class="band" id="teaching"><div class="wrap">
{% include projects/teaching.html %}
</div></section>

<section class="band" id="writeups"><div class="wrap">
{% include projects/writeups.html %}
</div></section>
