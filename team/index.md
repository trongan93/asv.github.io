---
layout: page
title: Team
robots: noindex
nav:
  zh: 成員
  order: 3
scene: team
script: team
sections:
  - { id: pi, zh: 主持人, en: PI }
  - { id: members, zh: 成員, en: Members }
  - { id: join, zh: 加入我們, en: Join Us }
  - { id: alumni, zh: 校友, en: Alumni }
  - { id: partners, zh: 合作夥伴, en: Partners }
  - { id: funding, zh: 經費, en: Funding }
---
{% comment %}
  People come from _members/ and stand where their role says: pi, alumni, everybody else under Members. Partners and funders: _data/partners.yaml.
  A new member needs a file in _members/ with name, image, role, affiliation and aliases; `crop` is explained in _includes/team/face.html.
  Papers and posts appear beside a person when they name him or her (_includes/team/refs.html).
{% endcomment %}
{% assign leaders = site.members | where: "role", "pi" %}
{% assign alumni = site.members | where: "role", "alumni" %}
{% assign members = site.members | where_exp: "m", "m.role != 'pi'" | where_exp: "m", "m.role != 'alumni'" %}

{% capture lead %}
<p lang="en">At the AeroSat Vision Lab, our team is comprised of dedicated professionals and talented students who are passionate about advancing the fields of artificial intelligence and aerospace technology. Led by Prof. Trong-An Bui (裴重恩), our diverse team combines expertise in engineering, electronic systems, computer science, and space technology to drive innovative research and development projects.</p>
{% endcapture %}
{% include opening.html kind="low" scene=page.scene zh="研究團隊" en="Team" lead=lead %}
{% include scale.html sections=page.sections %}

<section class="pi" id="pi"><div class="wrap">
{% for m in leaders %}{% include team/pi.html of=m %}{% endfor %}
</div></section>

<section class="band people" id="members"><div class="wrap">
<div class="people-head">
<h2 class="duo"><span lang="zh-Hant">成員</span> <span lang="en">Members</span></h2>
<fieldset class="seg views" lang="zh-Hant" data-ui><legend class="sr">檢視 View</legend><label><input type="radio" name="view" value="photos" checked><span>照片 <span lang="en">Photos</span></span></label><label><input type="radio" name="view" value="bios"><span>簡介 <span lang="en">Bios</span></span></label></fieldset>
</div>
{%- comment -%}
  Join Us fills what is left of the last row, for a wide page, a narrow one and a tablet. One free place is too little for its text:
  then another number of columns is taken. c = columns, r = places for Join Us.
{%- endcomment -%}
{% capture places %}{% assign tries = "5,4,6|4,5,3|3,4,5" | split: "|" %}{% for try in tries %}{% assign cols = try | split: "," %}{% for c in cols %}{% assign n = c | plus: 0 %}{% assign used = members.size | modulo: n %}{% assign rest = n | minus: used %}{% if rest > 1 %}--c{{ cols[0] }}:{{ n }};--r{{ cols[0] }}:{{ rest }};{% break %}{% endif %}{% endfor %}{% endfor %}{% endcapture %}
<div class="people-in" style="{{ places | strip }}">
{% for m in members %}{% include team/person.html of=m width="248px" %}
{% endfor %}<div class="join" id="join">
<h2 class="duo"><span lang="zh-Hant">加入我們</span> <span lang="en">Join Us</span></h2>
{% include join-us-note.html %}
</div>
</div>
</div></section>

<section class="band people people--alumni" id="alumni"><div class="wrap">
<h2 class="duo"><span lang="zh-Hant">校友</span> <span lang="en">Alumni</span></h2>
<div class="people-in">
{% assign ps_posts = "" %}{% for m in alumni %}{% include team/person.html of=m width="150px" %}
{% endfor %}</div>
</div></section>

<section class="ally" id="partners">
<div class="wrap ally-in">
<div class="ally-text"><div class="ally-sky">{% include still.html scene="article" %}</div>
<div class="ally-words"><h2 class="duo"><span lang="zh-Hant">合作夥伴</span> <span lang="en">Partners</span></h2>
<p lang="en">The AeroSat Vision Lab is proud to collaborate with leading research institutions and industry partners worldwide. Our strategic partnerships with renowned labs and companies enable us to combine resources and expertise to drive groundbreaking research and development. Through these collaborations, we enhance our capabilities in AI, aerospace, and satellite technologies, transforming innovative ideas into real-world applications. Together, we are committed to advancing the frontiers of aerospace research and technology.</p></div></div>
<div class="ally-lists">
<h3 class="duo"><span lang="zh-Hant">學研合作夥伴</span> <span lang="en">Academic &amp; Research Partners</span></h3>
{% include team/plates.html list=site.data.partners.partners %}
<h3 class="duo" id="funding"><span lang="zh-Hant">經費與支持</span> <span lang="en">Funding &amp; Support</span></h3>
{% include team/plates.html list=site.data.partners.funding %}
</div>
</div></section>
