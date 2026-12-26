---
title: "裴重恩老師於波蘭克拉科夫 2025 IEEE 雷達會議發表 SAR 光學融合論文 | Prof. Trong-An Bui Presents SAR–Optical Fusion at the 2025 IEEE Radar Conference in Kraków"
description: "裴重恩老師赴波蘭克拉科夫參加 RadarConf25，發表以雷達影像輔助、重建雲層下光學影像的研究。 Prof. Trong-An Bui attended RadarConf25 in Kraków, Poland, and presented our work on using radar to restore optical images under cloud."
image: images/blogs/2025-10-09-radarconf25-talk.jpg
author: AeroSat Vision Lab
news_category: research
tags: [Conference, SAR, Sensor Fusion, Cloud Removal, Remote Sensing]
date: 2025-10-09
layout: post
---

## 2025 IEEE 雷達會議｜2025 IEEE Radar Conference

**2025 年 10 月 4 日至 9 日**，**裴重恩** 老師赴波蘭克拉科夫參加 **2025 IEEE Radar Conference（RadarConf25）**，並以口頭報告發表實驗室的雲層去除研究。

From **October 4 to 9, 2025**, **Prof. Trong-An Bui** attended the **2025 IEEE Radar Conference (RadarConf25)** in Kraków, Poland, and presented the lab's work on cloud removal.

<p align="center">
  <img src="/images/blogs/2025-10-09-radarconf25-banner.jpg" alt="裴重恩老師於 RadarConf25 會場 / Prof. Trong-An Bui at RadarConf25" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>裴重恩老師於克拉科夫 ICE 會議中心。<br>Prof. Trong-An Bui at the ICE Kraków Congress Centre.</em></p>

### 發表論文｜The Paper

> **Cloud-Aware SAR Fusion for Enhanced Optical Sensing in Space Missions**
>
> **作者 Authors**：Trong-An Bui、Thanh-Thoai Le
> **出處 Published in**：2025 IEEE Radar Conference (RadarConf25), pp. 502–507

**正式版本 Published version**：[doi.org/10.1109/RadarConf2559087.2025.11205145](https://doi.org/10.1109/RadarConf2559087.2025.11205145)
**預印本 Preprint**：[arXiv:2506.17885](https://arxiv.org/abs/2506.17885)

光學衛星影像常被雲層遮蔽，颱風、淹水等最需要影像的時刻尤其如此。合成孔徑雷達（SAR）能穿透雲層，保留地表的結構。這項研究以注意力機制融合雷達的結構與光學的光譜資訊，重建雲下的影像；訓練時加重雲區的權重，實際使用時則不需要雲遮罩。

Clouds often hide the ground from optical satellites, and most of all when images are needed most, such as during typhoons and floods. Synthetic aperture radar (SAR) sees through cloud and keeps the structure of the surface. This work uses attention to combine the structure from radar with the spectral information from optical images and rebuilds what lies under the cloud. Training gives more weight to the cloudy areas, but no cloud mask is needed when the model is used.

<p align="center">
  <img src="/images/blogs/2025-10-09-radarconf25-talk.jpg" alt="裴重恩老師介紹雲感知重建架構 / Prof. Trong-An Bui presenting the Cloud-Attentive Reconstruction Framework" style="max-width:100%; height:auto;">
</p>
<p align="center"><em>介紹 Cloud-Attentive Reconstruction Framework。<br>Presenting the Cloud-Attentive Reconstruction Framework.</em></p>

在 SEN12MS-CR 資料集上，所提方法的三項指標均優於論文中比較的方法：

On the SEN12MS-CR dataset, the method scores better on all three measures than the methods compared in the paper:

| 指標 Metric | 本研究 Ours | GLF-CR | UnCRtainTS |
| --- | --- | --- | --- |
| PSNR（dB，越高越好 higher is better） | **31.01** | 29.73 | 30.15 |
| SSIM（越高越好 higher is better） | **0.918** | 0.885 | 0.880 |
| MAE（越低越好 lower is better） | **0.017** | 0.025 | 0.023 |

### 會場交流｜Exchanges at the Conference

會議期間，裴老師參與 SAR 處理、多感測器融合與影像重建等場次，並與各國研究者及歐洲太空領域的研究團隊交流，討論聚焦三個實務問題：雷達與光學影像的精確對位、濃雲下的穩定重建，以及將模型部署到星載硬體。

During the week, Prof. Bui joined sessions on SAR processing, multi-sensor fusion and image restoration, and talked with researchers from many countries, including a team from the European space sector. The discussions centred on three practical questions: aligning radar and optical images precisely, restoring images reliably under heavy cloud, and running the models on onboard hardware.

<p align="center">
  <img src="/images/blogs/2025-10-09-radarconf25-demo.jpg" alt="展場中的相位陣列雷達展示 / A phased-array radar demonstration in the exhibition" style="max-width:min(100%, 320px); height:auto;">
</p>
<p align="center"><em>展場中的相位陣列展示。<br>A phased-array demonstration in the exhibition.</em></p>

### 相關計畫｜The Project

本研究為國家科學及技術委員會補助計畫（NSTC 113-2222-E-027-011）的成果，計畫內容請見[計畫頁面](/projects/cansat-disaster-reconstruction/)。

This work is a result of a project funded by the National Science and Technology Council, Taiwan (NSTC 113-2222-E-027-011). See the [project page](/projects/cansat-disaster-reconstruction/) for more.

---

**#RadarConf25 #IEEE #SAR #SensorFusion #CloudRemoval #RemoteSensing #TaipeiTech**
