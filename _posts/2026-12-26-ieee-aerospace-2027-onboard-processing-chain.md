---
title: "論文獲 2027 IEEE Aerospace Conference 接受，預印本已公開 | Our Lab at the 2027 IEEE Aerospace Conference: Paper Accepted, Preprint Online"
description: "實驗室在立方衛星處理模組上實測的五階段星載地球觀測處理鏈，獲 2027 IEEE Aerospace Conference 接受，預印本已於 arXiv 公開。 Our five-stage onboard Earth-observation chain, measured on a CubeSat processing module, is accepted for the 2027 IEEE Aerospace Conference, and the preprint is on arXiv."
image: /images/blogs/2026-12-26-ieee-aerospace-2027-payload.jpg
keep_cover: true
author: AeroSat Vision Lab
news_category: research
tags: [Conference, Onboard AI, Edge AI, FPGA, CubeSat, Earth Observation]
date: 2026-12-26
layout: post
---

## 2027 年 3 月，Big Sky 見｜See You in Big Sky in March 2027

實驗室的論文已獲 **2027 IEEE Aerospace Conference** 接受。會議將於 **2027 年 3 月 6 日至 13 日** 在美國蒙大拿州 Big Sky 舉行，我們將在會中發表這項研究。**預印本已於 arXiv 公開**，歡迎先行閱讀。

Our paper has been accepted for the **2027 IEEE Aerospace Conference**, held on **March 6–13, 2027** in Big Sky, Montana, USA, where we will present the work. The **preprint is already on arXiv**, so you can read it now.

---

### 論文資訊｜Paper Information

> **An Onboard Earth-Observation Processing Chain on a Dual-DPU CubeSat Module**
>
> **作者 Authors**：Trong-An Bui、Wei-Ming Chen、Shu-Hung Chou、Fang-Hao Hsu、Tien-Yu Chang、Hsin-Piao Lin、Yang-Lang Chang、Shih-Hsuan Yang
> **單位 Affiliation**：國立臺北科技大學 National Taipei University of Technology

**預印本 Preprint**：[arXiv:2612.40572](https://arxiv.org/abs/2612.40572)（[PDF](https://arxiv.org/pdf/2612.40572)）

---

### 研究簡介｜About the Research

立方衛星拍得多、傳得少：每次通過地面站只有幾分鐘，許多判斷必須在衛星上完成。但模型在基準測試上的準確率，並不能說明它能否在衛星的加速器上執行。這篇論文把一條五階段的處理鏈放到實際的立方衛星處理模組上，逐一量測：場景篩選、目標偵測與追蹤、影像壓縮、下傳決策，以及以雷達影像輔助的雲下影像重建。

A CubeSat can take far more images than it can send down in the few minutes of each ground pass, so many decisions have to be made on board. A model's benchmark accuracy does not tell whether it will run on the accelerator the satellite carries. This paper takes a five-stage chain onto a real CubeSat processing module and measures it: scene screening, detection and tracking, image compression, the downlink decision, and radar-guided restoration of images under cloud.

這條處理鏈是為 **本所下一顆立方衛星** 設計的，該任務預計於 **2028 年 2 月** 發射。

The chain is designed for the **next CubeSat mission of our institute**, planned for launch in **February 2028**.

<p align="center">
  <img src="/images/blogs/2026-12-26-ieee-aerospace-2027-payload.jpg" alt="實驗桌上的立方衛星酬載工程樣機 / Engineering model of the CubeSat payload on the bench" style="max-width:min(100%, 420px); height:auto;">
</p>
<p align="center"><em>酬載工程樣機：上方為相機，處理模組位於下方的堆疊中（論文圖 1）。<br>The engineering-model payload: the camera at the top, the processing module in the stack below it (Fig. 1 of the paper).</em></p>

---

### 主要成果｜Key Results

以下皆為處理模組上的實測值。

All values were measured on the processing module.

| 項目 Measurement | 結果 Result |
| --- | --- |
| 衛星影片車輛偵測，加速器時間 Vehicle detection in satellite video, accelerator time | **101.3 ms** / 幀 frame |
| 影像壓縮的四個轉換 Image compression, four transforms | **5.18 ms** / 256 × 256 區塊 patch |
| 完整追蹤流程（UAVDT 單一序列）Complete tracking pipeline (one UAVDT sequence) | MOTA **74.07**，**1.74** 幀/秒 frames/s |
| 雲下影像重建，100 個影像塊平均 PSNR Restoration under cloud, mean PSNR of 100 tiles | **20.22 → 28.38 dB** |
| 兩個模型同時執行時保有的速度 Speed kept with two models running at once | **98.7–99.1%** |

<p align="center">
  <img src="/images/blogs/2026-12-26-ieee-aerospace-2027-vehicles.jpg" alt="衛星影片中偵測到的車輛 / Vehicles detected in satellite video" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>由模組偵測出的衛星影片車輛，軌跡於模組外離線計算。影像：VISO 資料集，吉林一號衛星影片（論文圖 4）。<br>Vehicles in satellite video, detected on the module; the tracks were formed offline. Image: VISO benchmark, Jilin-1 video (Fig. 4 of the paper).</em></p>

<p align="center">
  <img src="/images/blogs/2026-12-26-ieee-aerospace-2027-restoration.jpg" alt="雲下影像重建：有雲影像、雷達影像、重建結果與無雲參考影像 / Restoration under cloud: cloudy input, radar input, restored image and cloud-free reference" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>由左至右：有雲的光學影像、雷達影像、模組重建的結果、無雲的參考影像。兩例選自增益最大的影像塊（論文圖 6）。<br>Left to right: cloudy optical image, radar image, the module's restoration, cloud-free reference. The two examples are among the tiles with the largest gain (Fig. 6 of the paper).</em></p>

論文也提出一項實用的檢驗方法：模型除了必須能完整編譯到加速器上，裝置的輸出還要與量化模擬一致。我們發現有一個模型通過了所有上游檢查，在裝置上卻算出錯誤的結果；找出原因並修正後，重建品質由 23.82 dB 回復到 28.38 dB。

The paper also gives a practical test: a model must compile completely to the accelerator, and its output on the device must agree with the quantizer's simulation. One model passed every earlier check and still computed wrong results on the device. Once the cause was found and worked around, restoration quality rose from 23.82 dB to 28.38 dB.

這些都是地面測試，並非在軌結果。飛行前仍有工作要完成，包括以該儀器實際的地面解析度訓練與驗證模型，論文中已逐項列出。

These are bench tests on the ground, not results from orbit. Work remains before flight, including training and testing the models at the instrument's own ground resolution, and the paper lists the open items.

---

### 致謝｜Acknowledgements

本研究由 **國家科學及技術委員會** 支持（計畫編號 NSTC 114-2221-E-027-030-MY2、NSTC 115-2218-E-027-001）。

This work was supported in part by the **National Science and Technology Council, Taiwan** (Grants NSTC 114-2221-E-027-030-MY2 and NSTC 115-2218-E-027-001).

若您也會參加會議，或對星載 AI 有興趣，歡迎透過[聯絡頁面](/contact/)與我們交流。

If you will be at the conference, or are interested in onboard AI, please get in touch through our [contact page](/contact/).

---

<small>預印本為作者接受稿；正式版本將於會後由 IEEE 出版。圖片取自論文。© 2027 IEEE. Personal use of this material is permitted. Permission from IEEE must be obtained for all other uses, in any current or future media, including reprinting/republishing this material for advertising or promotional purposes, creating new collective works, for resale or redistribution to servers or lists, or reuse of any copyrighted component of this work in other works.</small>

<small>The preprint is the authors' accepted version; IEEE will publish the final version. The figures are from the paper.</small>
