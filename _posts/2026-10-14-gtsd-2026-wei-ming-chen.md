---
title: "賀！陳韋銘同學論文於 GTSD 2026 發表並刊登於 IEEE Xplore | Congratulations to Wei-Ming Chen: Paper Presented at GTSD 2026 and Published in IEEE Xplore"
description: "陳韋銘的無人機邊緣 AI 車輛偵測與 900 MHz 結果傳輸論文於 GTSD 2026 發表，並收錄於 IEEE Xplore。 Wei-Ming Chen's paper on edge-AI vehicle detection on a UAV with 900 MHz result transmission was presented at GTSD 2026 and is in IEEE Xplore."
image: /images/blogs/2026-12-06-gtsd-2026-uav-cover.jpg
author: AeroSat Vision Lab
news_category: research
tags: [Conference, Edge AI, FPGA, UAV, Object Detection, Student Achievement]
date: 2026-10-14
redirect_from:
  - /2026/12/06/gtsd-2026-wei-ming-chen.html
layout: post
---

## 🎉 恭喜 陳韋銘 同學！｜Congratulations, Wei-Ming Chen!

本實驗室成員 **陳韋銘（Wei-Ming Chen）** 於碩士班期間完成的研究，已在 **第 8 屆綠色科技與永續發展國際研討會（8th International Conference on Green Technology and Sustainable Development, GTSD 2026）** 順利發表，論文全文亦已收錄於 **IEEE Xplore** 數位圖書館。韋銘於 2026 年自北科大電子所取得碩士學位。

Research that lab member **Wei-Ming Chen** carried out during his master's studies has been presented at the **8th International Conference on Green Technology and Sustainable Development (GTSD 2026)**, and the full paper is now available in the **IEEE Xplore** digital library. Wei-Ming received his M.S. in Electronic Engineering from Taipei Tech in 2026.

GTSD 2026 由越南 **胡志明市科技與工程大學（HCMC University of Technology and Engineering, HCMUTE）** 主辦，於 **2026 年 7 月 30 日至 31 日** 在胡志明市舉行。

GTSD 2026 was hosted by **Ho Chi Minh City University of Technology and Engineering (HCMUTE)** in Ho Chi Minh City, Vietnam, on **July 30–31, 2026**.

---

### 📄 論文資訊｜Paper Information

> **A Bandwidth-Aware Edge-AI Framework for UAV Vehicle Detection and 900 MHz Result Transmission**
>
> **作者 Authors**：Wei-Ming Chen、Trong-An Bui（通訊作者 corresponding author）、Shu-Hong Chou、Zhao-Xian Hong、Hsin-Piao Lin、Rong-Terng Juang、Yang-Lang Chang、Pei-Jun Lee、Daniel Selva
> **單位 Affiliations**：國立臺北科技大學 National Taipei University of Technology；國立臺灣科技大學 National Taiwan University of Science and Technology；美國德州農工大學 Texas A&M University

🔗 **正式出版版本（IEEE Xplore）Published version**：[ieeexplore.ieee.org/document/11722514](https://ieeexplore.ieee.org/document/11722514)
📥 **作者接受稿（PDF，可免費下載）Accepted manuscript (PDF, free to download)**：[下載 Download](/images/papers/gtsd-2026-bandwidth-aware-edge-ai-uav.pdf)

---

### 🛰 研究簡介｜About the Research

無人機越來越常用於交通監測與低空遙測，但傳統做法是把拍攝到的影像整段傳回地面站處理，在長距離或頻寬有限的鏈路上，彩色影像串流往往難以負荷。這項研究把車輛偵測搬到無人機上完成，只傳回處理後的結果，讓「邊緣 AI」的概念在小型無人機酬載上落地。

UAVs are increasingly used for traffic monitoring and low-altitude remote sensing, but the usual approach of sending captured video back to a ground station for processing struggles over long-range or bandwidth-limited links, where full-colour image streams are hard to sustain. This work moves vehicle detection onto the UAV itself and sends back only the processed results, bringing the edge-AI idea to a compact UAV payload.

研究團隊整合了一套完整的無人機到地面站流程：RGB 影像擷取、機上以 YOLO 為基礎的車輛偵測、可部署於 AI 加速器的量化模型、將標註後的結果畫面轉為灰階，再透過 FPGA 支援的 900 MHz OFDM 鏈路傳回地面站顯示。灰階化讓未壓縮的影像資料量比 RGB **減少 66.7%**。

The team built a complete UAV-to-ground workflow: RGB image capture, onboard YOLO-based vehicle detection, a quantized model deployable on an AI accelerator, conversion of the annotated result frame to grayscale, and transmission over an FPGA-supported 900 MHz OFDM link to a ground-station display. Converting to grayscale **cuts the uncompressed visual payload by 66.7%** compared with RGB.

<p align="center">
  <img src="/images/blogs/2026-12-06-gtsd-2026-architecture.jpg" alt="無人機邊緣 AI 偵測與 900 MHz 結果傳輸系統架構 / System architecture of the UAV edge-AI detection and 900 MHz result transmission platform" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>系統架構：無人機上的 FPGA 邊緣 AI 模組與通訊模組，以及地面站的接收與顯示。<br>System architecture: the FPGA edge-AI and communication modules on the UAV, and reception and display at the ground station.</em></p>

<p align="center">
  <img src="/images/blogs/2026-12-06-gtsd-2026-uav-prototype.jpg" alt="搭載 FPGA AI 酬載與 L 頻段通訊酬載的無人機原型 / UAV prototype with the FPGA-based AI payload and L-band communication payload" style="max-width:min(100%, 760px); height:auto;">
</p>
<p align="center"><em>無人機原型，搭載相機、FPGA AI 酬載、L 頻段通訊酬載與功率放大器。<br>The UAV prototype, carrying the camera, FPGA-based AI payload, L-band communication payload and power amplifier.</em></p>

---

### 📊 主要成果｜Key Results

| 項目 Metric | 結果 Result |
| --- | --- |
| 車輛類別 Precision／Recall（量化模型）Vehicle precision / recall (quantized) | **0.576** / **0.759** |
| mAP@50 ／ mAP@50–95 | **0.760** / **0.395** |
| 機上結果產生速度 Onboard result generation | **10.6 FPS** |
| AI 加速器延遲 AI accelerator latency | **14.5 ms** |
| 機上端到端延遲 Onboard end-to-end latency | **94.4 ms** |
| 927 MHz OFDM 傳輸速率 Data rate | **0.810 Mbps**（模擬 68 km 鏈路 emulated 68 km link） |
| 解碼成功率 Decode rate | **88.2–88.9%** |
| 灰階化資料量縮減 Grayscale payload reduction | **66.7%** |

實驗以 DroneVehicle 資料集驗證。結果顯示，車輛偵測與精簡的結果傳輸可以整合在一個小型無人機平台上；論文也坦白指出目前的限制：在 0.810 Mbps 的鏈路上，一張 640 × 640 的原始灰階結果畫面約需 4.14 秒傳送，因此系統展示的是即時的機上偵測與有限速率的結果回傳，而非高幀率的影像串流。後續將進行戶外飛行驗證，並朝輕量化壓縮、感興趣區域傳輸等方向改進。

The system was evaluated on the DroneVehicle dataset. The results show that vehicle detection and compact result delivery can be integrated on a small UAV platform, and the paper is candid about the current limit: over the 0.810 Mbps link, a raw 640 × 640 grayscale result frame takes about 4.14 s to send, so the system demonstrates real-time onboard detection with rate-limited result delivery rather than high-frame-rate video streaming. Next steps include outdoor flight validation and improvements such as lightweight compression and region-of-interest transmission.

<p align="center">
  <img src="/images/blogs/2026-12-06-gtsd-2026-detection-results.jpg" alt="機上 RGB 偵測結果與地面站接收的灰階結果畫面 / Onboard RGB detection result and the grayscale result frame received at the ground station" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>左：機上產生的 RGB 偵測結果與即時運行資訊；右：經 900 MHz 傳回地面站顯示的灰階結果畫面。<br>Left: the RGB detection result generated onboard, with runtime information. Right: the grayscale result frame received and displayed at the ground station after 900 MHz transmission.</em></p>

---

### 🙏 致謝｜Acknowledgements

本研究由 **國家科學及技術委員會**（計畫編號 114-2634-F-027-001-MBK、114-2221-E-027-030-MY2），以及 **教育部 UAAT「強化海事智慧與跨國合作之邊緣 AI 空中系統研發」計畫** 支持。

This research was supported by the **National Science and Technology Council, Taiwan** (Grant Nos. 114-2634-F-027-001-MBK and 114-2221-E-027-030-MY2), and by the **Advancing Edge-AI Enabled Airborne Systems for Maritime Intelligence and Cross-Border Collaboration** project under the University Academic Alliance in Taiwan (UAAT), funded by the Ministry of Education, Taiwan.

再次恭喜 **韋銘**！從 FPGA 上的模型部署、通訊鏈路測試到整合成一套可運作的原型，這篇論文凝聚了大量的實作與除錯。也謝謝所有共同作者與合作夥伴。

Congratulations again, **Wei-Ming**! From deploying the model on FPGA and testing the radio link to integrating everything into a working prototype, this paper reflects a great deal of hands-on building and debugging. Our thanks also go to all co-authors and partners.

若您對本研究、無人機邊緣 AI 或低頻寬結果傳輸有興趣，歡迎透過[聯絡頁面](/contact/)與我們交流。

If you are interested in this work, edge AI on UAVs or bandwidth-limited result transmission, please get in touch through our [contact page](/contact/).

---

<small>提供下載的 PDF 為作者接受稿（IEEE 編輯排版前的版本），依 IEEE 作者發布政策公開；正式版本請見 IEEE Xplore。© 2026 IEEE. Personal use of this material is permitted. Permission from IEEE must be obtained for all other uses, in any current or future media, including reprinting/republishing this material for advertising or promotional purposes, creating new collective works, for resale or redistribution to servers or lists, or reuse of any copyrighted component of this work in other works.</small>

<small>The downloadable PDF is the authors' accepted manuscript (the version before IEEE's copyediting and typesetting), shared under IEEE's author posting policy; the final version is available on IEEE Xplore.</small>
