---
title: "RoIDE 論文刊登於 IEEE Transactions on Geoscience and Remote Sensing | RoIDE Article Published in IEEE Transactions on Geoscience and Remote Sensing"
description: "RoIDE 以深度學習產生並融合多重曝光，同時保留衛星影像的暗部與亮部細節，論文刊登於 IEEE TGRS 並開源程式碼。 RoIDE, a deep-learning framework that synthesizes and fuses multiple exposures to keep detail in both dark and bright regions of satellite images, is published in IEEE TGRS with open-source code."
image: images/RoIDE.jpeg
author: Andrew Bui
news_category: research
tags: [Journal, Remote Sensing, Satellite Imagery, Deep Learning]
---

# 🎊 祝大家新年快樂！｜Happy Lunar New Year to My Dear Colleagues! 🎊

祝福大家在新的一年裡平安喜樂、事事順利！🏮🐉✨

Wishing everyone happiness, prosperity, and success in the year ahead! 🏮🐉✨

很高興以一篇新論文與一項開源成果，展開新的一年！💻

Excited to start this year with new publication and an open-source contribution! 💻

## 🚀 解決衛星影像的一大挑戰｜Solving a Major Challenge in Satellite Imaging! 🛰️

衛星影像最大的挑戰之一，是同一張影像中亮度差異極大的問題。🌍

One of the biggest challenges in satellite imaging is handling extreme variations in brightness within a single frame. 🌍

### 📌 問題｜The Problem

受到環境條件影響，衛星影像中常同時出現過暗的區域（陰影、森林、水體）與過亮的區域（積雪、雲層、沙漠）。傳統的影像增強方法在提亮暗部時，往往會讓亮部過度曝光，導致重要細節流失。

Satellite images often contain regions that are too dark (shaded areas, forests, water bodies) or too bright (snow, clouds, deserts) due to environmental conditions. Traditional enhancement methods often overexpose bright areas while trying to enhance darker regions, leading to loss of crucial details.

### 💡 我們的方法：RoIDE（以感興趣區域為核心的動態增強）｜Our Solution: RoIDE (Region of Interest-Focused Dynamic Enhancement)

我們的最新研究刊登於 **IEEE Geoscience and Remote Sensing Society（GRSS）** 出版的 **IEEE Transactions on Geoscience and Remote Sensing**，提出以深度學習為基礎的影像增強框架 RoIDE，能夠：

- ✅ 由單張衛星影像產生多重曝光影像
- ✅ 動態融合不同曝光，強化感興趣區域（RoI）
- ✅ 同時保留暗部與亮部細節，避免過度曝光

Our latest research, published in **IEEE Transactions on Geoscience and Remote Sensing**, sponsored by **IEEE Geoscience and Remote Sensing Society (GRSS)**, introduces RoIDE, a deep learning-based enhancement framework that:

- ✅ Generates multi-exposure images from a single satellite image
- ✅ Dynamically fuses exposures to enhance regions of interest (RoI)
- ✅ Preserves details in both dark and bright areas without overexposure

📖 **閱讀論文全文 Read the full paper**：  
🔗 DOI: [10.5281/zenodo.14792938](https://lnkd.in/gn-z62mg)

### 💻 程式碼已開源｜Open-Source Code Now Available!

為了支持研究社群，我已將 RoIDE 的實作開源：

To support the research community, I’ve made our RoIDE implementation open-source:

🔗 **GitHub 程式庫 My GitHub Repository**：[https://lnkd.in/gsEAY3Ap](https://lnkd.in/gsEAY3Ap)  
📥 **資料集 Dataset**：已公開於 Zenodo，DOI: 10.5281/zenodo.14792938 / Available on Zenodo with DOI: 10.5281/zenodo.14792938 [https://lnkd.in/gn-z62mg](https://lnkd.in/gn-z62mg)

### 這項研究的意義｜Why This Matters

從災害應變到都市規劃，更清晰、亮度更均衡的衛星影像都能大幅改善決策品質。我們的方法能在不引入假影或失真的前提下，提升物件偵測、氣候分析與環境監測的效果。

From disaster response to urban planning, having clearer and more balanced satellite images can drastically improve decision-making. Our approach allows for better object detection, climate analysis, and environmental monitoring without introducing artifacts or distortions.

### 特別感謝｜Special Thanks 💙

這項研究得以完成，要感謝以下單位優秀同仁的支持與合作：

This research wouldn’t have been possible without the support and collaboration of my amazing colleagues from:

🏛 **國立臺北科技大學 National Taipei University of Technology**, Taiwan  
🏛 **國立臺灣科技大學 National Taiwan University of Science and Technology**, Taiwan  
🏛 **立陶宛維爾紐斯格迪米納斯科技大學 VILNIUS TECH - Vilnius Gediminas Technical University**, Lithuania

感謝各位的付出與合作，期待未來有更多精彩的合作！🙌

Your contributions and partnership have been invaluable! Looking forward to more exciting collaborations ahead. 🙌

## 歡迎交流討論｜Join the Discussion!

很期待聽到您的想法！無論您從事遙測、AI 或影像處理，都歡迎一起合作，推動未來的研究進展。🚀

I’d love to hear your thoughts! Whether you work in remote sensing, AI, or image processing, let’s collaborate on future advancements. 🚀

### 📧 聯絡我｜Contact Me

**裴重恩 Andrew (Trong-An) Bui**  
📌 太空系統工程研究所 Institute of Aerospace and System Engineering  
🏛 國立臺北科技大學 National Taipei University of Technology, Taiwan

如果這項研究對您有幫助，歡迎為程式庫加星 ⭐、實際試用，並分享您的想法！

If you find this work useful, please star ⭐ the repository, try it out, and share your thoughts!

---

**#DeepLearning** **#SatelliteImaging** **#RemoteSensing** **#AI** **#GeospatialAnalysis** **#OpenSource**

![RoIDE：以感興趣區域為核心的動態增強 / RoIDE Region of Interest-Focused Dynamic Enhancement](/images/RoIDE.jpeg)
