---
title: "實驗室於 TASTI 2026 發表一場口頭報告與四篇海報 | Onboard Intelligence for Earth Observation: Our Lab at TASTI 2026"
description: "實驗室同學於 TASTI 2026 發表一場口頭報告與四篇海報，主題為星載 AI 與邊緣運算在地球觀測上的應用。 Our students gave one oral talk and four posters at TASTI 2026 on onboard AI and edge computing for Earth observation."
image: /images/blogs/2026-11-12-tasti-2026-group.jpg
author: AeroSat Vision Lab
news_category: research
tags: [Conference, TASA, Onboard AI, Edge AI, FPGA, Earth Observation, CubeSat]
date: 2026-11-12
layout: post
---

## 🚀 實驗室在 TASTI 2026｜Our Lab at TASTI 2026

11 月 8 日至 11 日，**TASTI 2026（Taiwan International Assembly of Space Science, Technology, and Industry）** 於台南國際會議中心舉行，由國家太空中心（TASA）與台南市政府共同主辦。北科大太空系統工程研究所的同學在會中帶來 **一場口頭報告與四篇海報**，主題圍繞星載 AI 與邊緣運算在地球觀測上的應用。

From November 8 to 11, **TASTI 2026, the Taiwan International Assembly of Space Science, Technology, and Industry**, took place at the Tainan International Convention Center, hosted by the Taiwan Space Agency (TASA) and the Tainan City Government. Students from the Institute of Aerospace and System Engineering at Taipei Tech brought **one oral talk and four posters** on onboard AI and edge computing for Earth observation.

<p align="center">
  <img src="/images/blogs/2026-11-12-tasti-2026-tasa-pavilion.jpg" alt="TASTI 2026 展區的國家太空中心展館與運載火箭模型 / The TASA pavilion and launch vehicle model at the TASTI 2026 expo" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>TASTI 2026 展區的國家太空中心展館與運載火箭模型。<br>The TASA pavilion and its launch vehicle model at the TASTI 2026 expo.</em></p>

<p align="center">
  <img src="/images/blogs/2026-11-12-tasti-2026-announcement.jpg" alt="實驗室 TASTI 2026 發表預告：一場口頭報告與四篇海報 / The lab's TASTI 2026 announcement: one oral talk and four posters" style="max-width:min(100%, 560px); height:auto;">
</p>
<p align="center"><em>大會前發布的發表預告。<br>Our pre-conference announcement of the lab's talk and posters.</em></p>

### 🎤 口頭報告｜Oral Talk

**張天佑** 於 11 月 8 日（日）的 **Inter-University Space Systems Engineering Forum** 發表〈**Intelligent Observation: From Raw Data to On-Orbit Understanding**〉，談如何讓衛星從「只會拍照下傳」，走向在軌道上就能理解自己看到了什麼。

On Sunday, November 8, **Tien-Yu Chang** presented **"Intelligent Observation: From Raw Data to On-Orbit Understanding"** at the **Inter-University Space Systems Engineering Forum**, on moving satellites from simply capturing and downlinking images toward understanding what they see while still in orbit.

<p align="center">
  <img src="/images/blogs/2026-11-12-tasti-2026-tien-yu-chang-talk.jpg" alt="張天佑於 TASTI 2026 Inter-University Space Systems Engineering Forum 發表口頭報告 / Tien-Yu Chang presenting at the Inter-University Space Systems Engineering Forum, TASTI 2026" style="max-width:min(100%, 520px); height:auto;">
</p>
<p align="center"><em>張天佑於 Inter-University Space Systems Engineering Forum 發表口頭報告。<br>Tien-Yu Chang presenting at the Inter-University Space Systems Engineering Forum.</em></p>

<p align="center">
  <img src="/images/blogs/2026-11-12-tasti-2026-tien-yu-chang-qa.jpg" alt="張天佑報告結束後的問答交流 / Q&A after Tien-Yu Chang's talk at the Inter-University Space Systems Engineering Forum" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>報告結束後的問答交流。<br>Q&amp;A after the talk.</em></p>

### 📌 海報發表（11 月 10 日）｜Posters (November 10)

**🛰️ T0114 — Reference-Guided Selective Tile Compression for Nanosatellite Earth Observation**<br>
王熙凱、張天佑、張銘介｜Hsi-Kai Wang, Tien-Yu Chang, Ming-Chieh Chang

同一區域的重複拍攝，往往只有局部改變。這項研究只壓縮並傳送有變化的影像區塊，讓立方衛星更有效率地使用有限的下傳頻寬，並在具飛行代表性的硬體上完成測試。

Repeat images of the same area usually change only locally. This work compresses and sends only the tiles that have changed, so a CubeSat makes better use of its limited downlink, and it was tested on flight-representative hardware.

**🔥 T0192 — FPGA Implementation of SR-LUT for Onboard Satellite Image Super-Resolution on AMD Versal**<br>
莊智宏｜Chih-Hung Chuang

衛星影像的超解析目前多在下傳到地面站後才進行，從拍攝到取得增強影像往往要等上數小時。這項研究把以查表取代神經網路運算的 **SR-LUT** 實作在 **AMD Versal VEK280** 上，推論時不需要乘加運算：160 × 160 的 RGB 影像放大 3 倍至 480 × 480，**不使用 GPU、約 7.6 秒即完成一張完整影像**，並以野火偵測作為應用情境。

Satellite image super-resolution is normally done at the ground station after downlink, hours after acquisition. This work implements **SR-LUT**, which replaces neural-network arithmetic with a precomputed look-up table, on an **AMD Versal VEK280**, with no multiply–accumulate operations at inference. It upscales a 160 × 160 RGB image 3× to 480 × 480 and **produces a complete scene in about 7.6 s without a GPU**, with wildfire detection as the application.

**🚗 T0211 — FPGA-Based Onboard Edge AI for Occlusion-Aware Multi-Object Tracking on a Zynq UltraScale+ MPSoC**<br>
周書弘｜Shu-Hung Chou

在衛星影片中追蹤極小的移動車輛，即使目標被遮擋也能持續追蹤，並以低功耗的 FPGA 在星上完成運算。

Low-power onboard tracking of tiny moving vehicles in satellite video, keeping track of them even through occlusion.

**🏙️ T0191 — Evidence-Gated Multi-Source 3D Urban Reconstruction with UAV-Referenced Facade Texturing**<br>
徐芳浩，與國家太空中心蔡佑霖合作｜Fang-Hao Hsu, with Yu-Lin Tsai of TASA

結合空載點雲、無人機影像與地圖資料重建 3D 城市模型，每種資料只做它最可靠的事；生成式 AI 只在有實測影像支持時才為建物立面產生貼圖。完成的模型包含 **304 棟建物、1,794 棵樹、約 379 萬個三角形**，並可完全重現。

A realistic 3D city model built by giving airborne point clouds, UAV imagery and map data each the job it does best; generative AI textures a facade only where measured imagery supports it. The finished model has **304 buildings, 1,794 trees and about 3.79 million triangles**, and rebuilds exactly from its manifests.

### 💼 與國際企業的交流｜Conversations with Industry

海報時段也吸引了國際企業的代表駐足，對實驗室在星載影像處理與邊緣 AI 上的研究表現出興趣。雙方在大會期間展開討論，並將在 TASTI 之後持續交流，探討進一步合作的可能。

The poster session also drew representatives of an international company, who showed strong interest in the lab's work on onboard image processing and edge AI. The conversation started at the conference and is continuing after TASTI as we explore opportunities to collaborate.

<div style="display:flex; gap:8px; justify-content:center; margin:1em 0;">
  <img src="/images/blogs/2026-11-12-tasti-2026-poster-discussion-1.jpg" alt="裴重恩老師於 TASTI 2026 海報區與國際企業代表討論研究 / Prof. Trong-An Bui discussing the lab's research with an industry visitor in the TASTI 2026 poster hall" style="flex:1 1 0; min-width:0; max-width:100%; height:auto; border-radius:4px;">
  <img src="/images/blogs/2026-11-12-tasti-2026-poster-discussion-2.jpg" alt="於 T0114 海報前與國際企業代表交流 / Discussing the T0114 poster with an industry visitor" style="flex:1 1 0; min-width:0; max-width:100%; height:auto; border-radius:4px;">
</div>
<p align="center"><em>裴重恩老師在海報區與國際企業代表討論實驗室的研究（右圖為 T0114 海報）。<br>Prof. Trong-An Bui discussing the lab's work with an industry visitor in the poster hall (right: poster T0114).</em></p>

### 🤝 與 Texas A&M 博士生同場發表｜Presenting Alongside Texas A&M Ph.D. Students

本屆大會也有六位來自美國德州農工大學航太工程學系的博士生參加並發表研究，他們這次訪台的完整行程，請見〈[Aggies in Taiwan：德州農工大學航太博士生訪台交流]({% post_url 2026-11-17-aggies-in-taiwan-tamu-student-visit %})〉。

Six Ph.D. students from the Department of Aerospace Engineering at Texas A&M University also attended and presented at this year's conference. Read about their full visit in [Aggies in Taiwan: Texas A&M Aerospace Ph.D. Students Visit Taiwan]({% post_url 2026-11-17-aggies-in-taiwan-tamu-student-visit %}).

<p align="center">
  <img src="/images/blogs/2026-11-12-tasti-2026-group.jpg" alt="實驗室同學與 Texas A&M 博士生於 TASTI 2026 期間在台南國際會議中心前合影 / Our students and the Texas A&M Ph.D. students outside ICC Tainan during TASTI 2026" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>TASTI 2026 期間，實驗室同學與 Texas A&M 博士生在台南國際會議中心前合影。<br>Our students and the visiting Aggies outside ICC Tainan during TASTI 2026.</em></p>

每一張海報背後，都是許多熬夜、失敗的實驗與堅持。為每一位同學感到驕傲，也感謝國家太空中心與大會團隊的籌辦。

Behind every poster are late nights, failed experiments and persistence. We are proud of each of them, and thank TASA and the conference organizers.

---

**#TASTI2026 #TaipeiTech #TASA #OnboardAI #EdgeAI #FPGA #EarthObservation #CubeSat #RemoteSensing**
