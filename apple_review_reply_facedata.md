# App Review 回复稿 — Guideline 2.1（Face Data 信息补充）

> 提交 ID：3a1e1c1a-350a-4921-a612-5b790ae6ba4c ｜ 版本：1.0 (8)
> 说明：以下回答同时适用于本次提交的 App 版本及全部三个 In-App Purchase（《这是我》/《我长大想做什么》/《认识颜色》），因为它们共用完全相同的照片与人脸检测处理逻辑。
>
> **提交前请务必先完成的两件事**（见文末 checklist），否则回复中引用的隐私政策文字与线上版本会对不上。

---

## 一、建议直接粘贴给审核团队的英文回复

Hello,

Thank you for your review. Below are complete and detailed answers to your questions about face data. These answers apply equally to the app version and to all three In-App Purchases in this submission, as they share identical photo and face-detection logic.

### Summary

Our app is **not a facial analysis service** and does **not** collect, generate, store, or transmit any biometric face data (no face mesh, facial landmarks, facial map, faceprint, or facial geometry), and does not use the TrueDepth camera or depth data. The only face-related processing is a **fully on-device check for whether a human face is present** in the user-selected photo, used solely to validate that the uploaded photo contains a clear subject before generating a personalized picture book.

### 1. What face data does the app collect?

- The app performs a **local, on-device** face-presence check using Apple's Vision framework (`VNDetectFaceRectanglesRequest`). It only determines **whether a face exists** and the **bounding rectangle** of the face(s), in order to confirm the user uploaded a valid photo of a person (and to warn if zero or multiple faces are detected).
- The app **does not** extract, generate, or store any face mesh, facial landmarks, facial map, faceprint, facial coordinates, or any facial geometry/biometric template. It does **not** use the TrueDepth camera or depth data, and does **not** perform face recognition, face matching, or authentication.
- The only output of this check is a transient count of faces held in memory, which is discarded immediately after the check. It is **never stored and never transmitted** anywhere.

### 2. Complete explanation of use, sharing, retention, deletion, and storage

- **Use:** The on-device face-presence result is used only to validate the photo (reject photos with no face or with multiple faces). The **photo itself** is used only as a reference image for AI generation of a personalized picture book.
- **Storage:** The face-detection result is never stored. The photo is uploaded to our own backend into a temporary directory only for the duration of generation.
- **Sharing:** The face-detection result is never shared. The **photo** is sent to a third-party AI image-generation service (Volcano Engine Doubao Seedream) solely to generate the picture book. This third-party sharing is clearly and conspicuously disclosed **inside the app before upload**, and the user must actively check a consent box (unchecked by default) to proceed.
- **Retention & Deletion:** The photo is **deleted immediately** from our server after generation completes or finally fails. We do not retain the photo or the generated images. We only retain order metadata (order ID, device ID, book ID, payment info, status, timestamps).

### 3. Will face data be shared with third parties? Where is it stored?

- The **on-device face-detection data is never shared with anyone** and never leaves the device.
- The **user's photo** is sent to one third-party AI service — **Volcano Engine Doubao Seedream** — only to generate the picture book. The photo is temporarily stored on our own backend during generation and then deleted. We require this provider to use the photo only for the generation purpose the user consented to, and not for any other purpose. No data is shared with advertising platforms, analytics providers, or data brokers.

### 4. How long will face data be retained?

- The on-device face-detection result: **not retained** (discarded from memory immediately after the check).
- The photo: **retained only during generation, then deleted immediately** upon completion or final failure. Nothing is kept long-term except non-biometric order metadata.

### 5. Where in the privacy policy is this explained? (specific sections)

Our privacy policy addresses this in the following sections:
- **Section 二.2 (照片 / Photos)** — how the photo is collected, used, temporarily stored, and deleted, plus the pre-upload consent.
- **Section 二.3 (人脸检测数据 / Face Data)** — the on-device face-presence check and everything we explicitly do NOT do with faces.
- **Section 五.1 (第三方 AI 服务 / Third-party AI service)** — disclosure of Doubao Seedream, the sharing purpose, deletion, and consent.
- **Section 六 (儿童隐私保护 / Children's privacy)** — guardian consent and COPPA/GDPR compliance.

### 6. Quote the specific text from the privacy policy concerning face data

From **Section 二.3 (Face Data)** of our privacy policy:

> "本 App 使用 Apple 官方 Vision 框架的 `VNDetectFaceRectanglesRequest`，在您的设备本地检测照片中『是否存在人脸』及人脸所在的矩形区域，用于校验您上传的是包含清晰人物的有效照片。不提取、不生成、不存储任何人脸特征数据（不生成 face mesh 面部网格、facial landmark 面部特征点、facial map 面部映射、faceprint 面纹或任何面部几何/建模数据）；不使用 TrueDepth 摄像头或深度数据；不进行人脸识别、人脸比对、身份认证；不用于广告、营销，不用于构建用户画像或识别用户身份。全部在设备本地完成，检测结果仅为『人脸数量』这一临时判断，不上传服务器、不与任何第三方共享、不做任何存储；检测在内存中即时完成，判断结束后随即丢弃。"

English translation of the quoted text:

> "The app uses Apple's Vision framework (`VNDetectFaceRectanglesRequest`) to detect **on the user's device** whether a human face is present in the photo and its bounding rectangle, in order to validate that the uploaded photo contains a clear subject. We do NOT extract, generate, or store any facial feature data (no face mesh, facial landmarks, facial map, faceprint, or any facial geometry/modeling data); we do NOT use the TrueDepth camera or depth data; we do NOT perform face recognition, face matching, or authentication; and we do NOT use it for advertising, marketing, user profiling, or identifying users. All processing happens on-device; the result is only a transient face count that is never uploaded, never shared with any third party, and never stored — it is computed in memory and discarded immediately."

And from **Section 五.1 (Third-party AI service)**:

> "服务提供商：火山引擎豆包 Seedream……共享内容：您上传的 1 张照片……生成完成（或最终失败）后，照片立即从我们的服务器删除，不作留存……照片上传前，App 会以清晰、显著的方式提示上述共享，只有在您主动勾选同意后才会上传和共享。"

We have also added, in this build, an **explicit on-device consent step shown before any photo is uploaded**: the user must actively check a consent checkbox (unchecked by default) that discloses the third-party AI service, the immediate post-generation deletion, and guardian confirmation, before the "choose photo / take photo" actions proceed.

Please let us know if any further detail is needed. Thank you!

---

## 二、提交前必须完成的 Checklist（否则回复会与线上不一致）

1. **更新线上隐私政策**：把本仓库 `PRIVACY_POLICY.md` 的最新内容（含新增的「二.3 人脸检测数据」「五.1 第三方 AI 服务」「六 儿童隐私」）发布到 App Store Connect 里填写的隐私政策 URL 上。回复稿第 5、6 题引用的正是这几节，线上必须能对得上。
2. **核对代码里的隐私政策 URL**：`HomeView.swift` 中 `UploadPhotoSheet.privacyPolicyURL` 目前是占位地址 `https://babybook-privacy.pages.dev/privacy`，请改成你真实的线上隐私政策地址，并与 ASC 中填写的一致。
3. **App Store Connect → App 隐私（App Privacy）标签**：确认「照片（Photos or Videos / User Content）」已申报，用途选「App 功能」，并按实际情况标注是否与身份关联；由于照片会发给第三方 AI，建议在数据用途中体现第三方处理。
4. **Age Rating（年龄分级）**：确认未勾选「Made for Kids / 主要面向儿童」，与「面向家长的成人工具」定位一致（延续上次 2.3.8 被拒的整改方向）。
5. **新 build**：本次已在 `UploadPhotoSheet` 增加「上传前明确同意」交互，需打包上传新 build 后再回复审核，这样审核员实机走查时能看到同意步骤，与回复内容一致。
