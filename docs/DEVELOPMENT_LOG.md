# Development Decisions and Backlog

## 2026-12-28 · 整合中文大纲、事实核验与回归到GitHub

以远端1.4线`f4a067f`为基线核对所有本地公开改动，保留此前AI档案和1.4.2规划提交。通过独立整合分支汇总完整中文大纲、归属与引句保护、表格上下文和统计量区分、独立导航任务、评阅建议事实核验及公开虚构回归。新增统一状态页并更新中英文README及文档索引，区分已发布安装版、本机稳定补丁、Beta源码和未实现的换机接续。

评分细则解析、课程校准与评分计算相对于远端基线不新增改动；对应细则到位前，评分要求与一般建议分类继续暂缓。完整源码194项Python和15组JavaScript回归通过。本次只同步公开源码、文档和虚构用例，不发送真实报告、不写正式数据库或发布新安装包。实现、验证范围和下一步见[项目整合总览](43_PROJECT_CONSOLIDATION_2026_12_28.md)。

## 2026-11-07 — Plan 1.4.2 single-user device handoff

Recorded the selected scenario: one teacher switching computers or alternating between two computers. Added [scope](32_VERSION_1_4_2_PLAN.md), [protocol](33_WORKSPACE_HANDOFF_PROTOCOL.md), [implementation path](34_VERSION_1_4_2_IMPLEMENTATION_PLAN.md) and [test/release checklist](35_VERSION_1_4_2_TEST_AND_RELEASE.md). The plan covers persistent workspace identity, compatible v2 snapshots, restore-and-open in a separate process, branch detection, durable jobs and truthful folder/peer status. Existing global backend state and the analysis worker's missing cooperative stop are explicit implementation dependencies.

Updated the brief, delivery charter, documentation index, channel policy and both READMEs so the older cross-device deferral has a clear scoped exception. Corrected stale README claims that releases were unpublished or local installers necessarily remained. 1.3.8 candidate fixes remain separate from the 1.4 handoff work.

This is documentation work only: no feature implementation, VERSION change, data migration, installer build, tag or publication. Current Beta remains 1.4.1 and stable remains 1.3.7. Acceptance tasks are all pending; historical tests are evidence for the plan, not 1.4.2 results.

Documentation validation checked 130 relative links across 11 new/updated Markdown files, seven requirements, fourteen development tasks and twelve acceptance cases. No runtime regression suite was rerun for this documentation-only change.

## 2026-10-26 — Simplify release interface copy

Removed AI helper explanations from the active dashboard, upload forms, review sidebar, outline footer and help dialog. Review headings now use 报告概览 and 评阅建议; queue and processing labels use neutral, concise statuses. Removed repeated teacher-decision disclaimers and model names from report result metadata. Service settings retain functional model/key controls and connection states. Automatic processing, source data, grading decisions and exports are unchanged; historical snapshots and development documentation remain intact. JavaScript/Python syntax and active dashboard/review/settings rendering were checked with the isolated fictional fixture.

## 2026-10-25 — Implement local visual discovery and original-page inventory

Added resumable local page scans for embedded images, vector groups and tables,
page coverage/error states, thumbnail inventory, source/preview version checks,
teacher corrections and local region saving. Word viewing and detection share a
pinned PDF. Candidate review reuses the existing explicit-send visual dialog.
See [implementation and verification](16_VISUAL_DISCOVERY_IMPLEMENTATION.md).
OCR, semantic classification, multi-panel linking and batch scientific review
remain later stages; no universal recall claim is made.

## 2026-10-24 — Establish the visual recognition development charter

Recorded the user-approved direction for automatic figure discovery in
[图表自动发现与科学审核模块开发纲领](VISUAL_RECOGNITION_CHARTER.md).
Future implementation must follow its staged pipeline: local discovery and
page coverage, classification and caption/body linking, original-page inventory
with teacher corrections, then batch scientific review. The charter defines
coordinate/version contracts, evaluation requirements and explicit external-send
boundaries. This change documents the development plan; it does not implement
automatic detection or establish successful live vision testing.

## 2026-10-24 — Support complex DOCX preview

Replaced whole-document external-resource rejection with a sanitized temporary
preview copy, cached chart/image rendering and a sandboxed readable fallback.
Restored the valid 1.2.1 stylesheet after detecting HTML content in the CSS file,
and fixed the PDF reader container positioning and toolbar measurement. The
previously failing report now renders as seven pages in the browser. Original
files and grading data remain unchanged. See the complex-preview design note.


## 2026-10-24 — Tidy the 1.2.1 review header

Separated global navigation from report identity and review actions. Removed the
duplicate workbench return from the global bar during review, put status below
the filename, grouped secondary and grading actions, and added responsive wrapping
and filename truncation. Existing action IDs and handlers are retained. Verified
the updated header visually in the current browser; no grading or API behavior
changed.


## 2026-10-24 — Activate the 1.2.1 editable demo

Retained the accepted five-module shell and connected actual assignment, report,
review and export records. Removed canned dashboard/workspace material and added
real DeepSeek connection and structured-analysis probes. Isolated local API checks
passed; current preview lacks a key, so provider completion remains unverified.
See [implementation and validation record](14_VERSION_1_2_1_EDITABLE_DEMO.md).
The retained 1.2.2 variant was not changed.


## 2026-10-24 — Record 1.2.1 and 1.2.2

Active UI is 1.2.1: remove Team and Calibration and renumber the remaining five
modules. Retain the six-module variant as 1.2.2. Both frontend source snapshots
and file-hash manifests are stored under versions/. Local user data and existing
calibration notes are unchanged. No new collaboration backend is implied.


## 2026-10-24 — Restore and designate UI version 1.2

User selected the screenshot's six-module teacher pilot as the accepted UI.
Restored its shell, dashboard and review workspace, withdrew the later replacement
entry and reinstated the original assignment editor. VERSION is 1.2 and the header
shows v1.2. See [accepted UI outline](UI_VERSION_1_2.md). Existing local user data
and compatible backend storage are preserved. Earlier scope reductions and editable
replacement notes below are historical where they conflict with this decision.


## 2026-10-24 — Connect the editable teacher workflow

Replaced the static sample entry with the actual saved-report dashboard and
three-column review workspace at `/`. Added overview/map-title persistence,
real score/feedback editing, version recovery, report metadata, archive/restore,
assignment reuse and server-persisted reading preferences. Existing feedback
exports and guarded model analysis are connected to the same workspace.
See [implementation record](13_EDITABLE_TEACHER_PRODUCT.md) for limits.
Python/JavaScript syntax checks completed; functional acceptance is pending.

## 2026-10-24 — Reduce V1 to individual teacher review

Requested decision: remove Team and Calibration from the first release and retain
it as future planning. Approved product direction: core dashboard, report import,
teacher-owned grading-criteria import and personalized assisted review.

The [V1 development outline](11_V1_DEVELOPMENT_OUTLINE.md) defines the resulting
scope, navigation, minimal entities, delivery sequence and release checks.
Documentation updated; UI removal and end-to-end implementation remain pending.

### Deferred: Team and Calibration

Purpose: help multiple authorized reviewers compare judgments against the same
report and rubric version, discuss evidence and record an authorized resolution.

Potential capabilities: reviewer assignment, shared calibration cases, independent
initial judgments, criterion-level disagreement views and adjudication history.
Never overwrite individual judgments or automatically average disagreement away.

Dependencies before scheduling: validated individual review workflow, real user
identity and course permissions, shared storage, immutable rubric/document
versions, attributable decisions and appropriately protected activity history.

Reconsider after the individual teacher pilot demonstrates a concrete need for
multiple reviewers and institutions can provide authorized participants and data.
No committed release date. No V1 placeholder page or team setup requirement.


## 2026-10-25 — Automatic report analysis (1.2.1)

Uploads and batch imports now queue DeepSeek text analysis automatically. File status and saved results are visible directly; the manual analysis selector/button is removed. Teacher review and confirmation remain required. See [automatic analysis workflow](17_AUTOMATIC_AI_ANALYSIS.md).


## 2026-10-25 — Assignment-grouped review dashboard (1.2.1)

Replaced the flat report list with collapsible assignment branches. Each branch shows all active submissions, teacher-confirmed (graded) and unconfirmed (ungraded) counts and progress. AI readiness stays separate from grading completion. Empty saved assignments remain visible. Search and grading filters apply to child files while branch totals retain the full assignment count. Branch expansion is retained through automatic polling; unchanged data does not rebuild the list. Version 1.2.2 remains unchanged.


## 2026-10-25 — Continuous assignment review (1.2.1)

Added per-assignment start/resume actions, persistent unfinished-report checkpoints, grading status filters and automatic progression after successful teacher confirmation. Stable import order is independent of background AI updates. Save drafts before closing; confirmation still requires complete scores and reviewed feedback. See [continuous review workflow](18_CONTINUOUS_REVIEW.md).


## 2026-10-25 — Word-first automatic review (1.2.1)

Adopted DOCX-only submissions, automatic text/table/image inputs with source anchors, explicit immutable suggestion decisions, continuous grading and original/annotated Word plus score-package export. Manual crop-and-send image analysis is retired from the active UI. See [complete workflow and limits](19_WORD_FIRST_REVIEW_WORKFLOW.md).
## 2026-10-27 — Local downloadable application direction

Current delivery is an individual teacher application downloaded and run on the teacher's own computer. Prioritize durable local review, installation/startup, backup/restore and data-preserving updates. Turnitin sync/sign-in, LMS/SSO and central multi-user deployment are deferred. Added the local delivery charter and marked older institutional integration plans as historical. Documentation change only; no runtime, packaging or synchronization code changed.

## 2026-10-28 — Multi-genre writing review (1.3.0)

Added eight editable genre profiles, 80 original draft wording examples, eight fictional text fixtures, template preview/application and the standards-library entries. Analysis now uses the submitted genre/language and only matching wording references; assignment imports freeze the writing profile alongside the rubric. Custom types fall back to general writing guidance. See [implementation and validation](24_MULTI_GENRE_WRITING.md).

## 2026-10-29 — Preserve code parsing and add AI rubric understanding/scoring

Added an explicit code/AI method selector. Code mode retains local rubric parsing and the prior feedback/manual-score workflow; AI mode interprets natural rubric text and produces evidence-linked candidate scores. Separate drafts, method metadata and report snapshots preserve both workflows. Added validation for weights, source quotes, score coverage, uncertain scores and special-rule arithmetic/caps. See [implementation and verification](25_DUAL_RUBRIC_PROCESSING.md).

## 2026-10-29 — Preview rubric imports beside the editor

Word imports and pasted rubric text now automatically use the selected code/AI method and open an editable preview beside the source. The preview appears before the saved-assignment library and shows reading, processing, source-changed and recoverable failure states. Manual AI text edits retain an explicit Update preview action. Preview edits preserve original AI source text. Added regression coverage for both methods and verified paste/edit behavior in an isolated browser fixture using simulated AI responses. Existing packaged-app data was left untouched.


## 2026-10-31 — Synchronize the 1.3.4 development snapshot

Published the accumulated local development source: multi-genre writing profiles, code/AI rubric processing and editable previews, Chinese/English UI, desktop runtime and backup/restore, import recovery, and review-PDF export with numbered margin comments. The source version is 1.3.4; the macOS installation notes retain their original build-specific dates and acceptance results. No installer or GitHub Release is published by this source synchronization.

Before synchronization, all 100 Python tests (`.venv/bin/python -m unittest discover -s tests -p 'test_*.py'`) and all nine `tests/test_*.js` scripts passed. No live AI benchmark or new packaged-app acceptance run was performed. Updated both READMEs to reflect this source snapshot.

Excluded the entire generated `output/` directory, as well as historical corpus, local databases, rendered student documents and credentials. Added missing rubric/profile modules and the public writing-profile catalog to the Docker resource list; the Docker image was not rebuilt in this synchronization.


## 2026-11-04 — Synchronize the 1.3.6 development snapshot

Consolidated changes since 1.3.4: shared typography and controls, compact three-pane review layout, embedded reader adjustments, and eight independently selected AI evaluation languages. Text review, scoring and visual explanations share the language contract while source quotes stay verbatim. Updated runtime/packaging resources and filled missing Docker resources.

All 103 Python tests and ten JavaScript test scripts passed before synchronization. No new live-model, browser visual, Docker-build or packaged-app acceptance run was performed. See [1.3.6 progress and validation](26_RELEASE_1_3_6.md). Private historical corpus, runtime data, credentials and generated output remain excluded.


## 2026-12-24 · 自动中文段落大纲与独立重新生成

将中文核心内容与章节作用接入新 DOCX 的自动后台任务，新增源绑定生成模块、持久任务队列和 `regenerate-outline` 入口。结果仅写入独立生成字段，保留评分、批注、确认意见与反馈，支持并发教师保存、缺项补全和失败保留。开发源码 146 项 Python 与 13 个 JavaScript 检查通过；从 1.3.7 暂存稳定候选并完成打包应用的隔离虚构报告真实模型测试，自动生成和并发确认保留均通过。已本机更新稳定应用，正式草稿修订 18 与既有记录保留；未发布安装包、标签、提交或推送。见 [实现与验证](38_AUTOMATIC_CHINESE_OUTLINE_2026_12_24.md)。

## 2026-12-25 · 大纲引句空白与记录值上下文修复

自动生成引句只在空白字符不同的情况下按原文偏移恢复精确原句，参考文献不再因不换行空格被判缺项；数字、标点及词边界仍严格校验。表内记录根据真实行列与全文、表内说明生成带原文证据的解释，没有固定 6 毫米规则。上下文不合格或失败时保留已有完整大纲，并继续通过独立导航字段合并最新评阅记录。

稳定候选 125 项 Python 回归与 13 个 JavaScript 检查通过；真实报告的历史模型输出离线重放得到 100 / 100 项完整说明，11 条参考文献均首轮通过原文对齐。最终打包应用使用隔离的虚构报告和已配置模型完成自动生成、任意记录值解释、精确引句及生成期间并发确认的实测。已本机更新稳定应用；安装后当前正式报告所有保存字段与更新前一致，修订 22、106 个原文位置和 100 项中文说明保留。本次未重新发送真实报告、改写其导航、提交代码、推送或发布安装包。见 [实现与验证](39_OUTLINE_QUOTE_AND_RECORD_CONTEXT_2026_12_25.md)。

## 2026-12-25 · 作者推论归属与统计量保护

将逐段核对发现的问题纳入新报告自动导航：正文核心与章节作用分别检查作者/原文归属，保留肯定或否定的“证明”语气，拒绝无来源的独立推论及参考文献类型/正文引用推定。根据原表行列标签区分个体记录、均值、SE/SEM、SD、P值等，受保护统计量不作为基线解释的可改写目标，同值也按类型分组。未通过段落与上下文组各定向补全一次；仍不合格保留旧完整大纲和最新评阅记录。

稳定候选139项Python回归、13个JavaScript检查通过；隔离虚构报告通过已配置模型完成上传自动生成与重新生成，26项说明、作者推论归属、同值SE与基线分离及并发确认保护均通过。已本机更新稳定应用；正式报告全部字段仍与修订26基线一致，106个原文位置和100项说明保留。本次未向模型再次发送真实报告，未提交、推送或发布。见[实现与验证](40_OUTLINE_ATTRIBUTION_AND_STATISTICS_2026_12_25.md)。

## 2026-12-25 · 自动归属、参考文献作用与原文取句

将本轮仍需逐段补校的机械问题改为程序控制：正文概括与章节作用按独立语句限定原文归属，参考文献作用由程序生成并保留“正文引用未判断”状态，引句按给定证据ID和原段位置提取，避免模型重抄改错域名、数字或标点。实质推论、证明否定反转、正文引用或文章类型推定仍受后置语义校验；未知或跨段证据ID不回退，长段落与Unicode码点位置新增回归。

源码180项回归通过，稳定候选150项Python及13组JavaScript检查通过。此前保存的23条失败响应离线重放无需段落重试，原需补校10项自动完成；隔离虚构报告用已配置模型实测上传和重生成两轮28项说明完整，并发确认保护通过。已本机更新稳定应用；正式报告全部字段仍与修订30基线一致，评分、批注、9条反馈审核决定及确认反馈未变。本次未再次发送真实报告。详见[实现与验证](41_AUTOMATIC_OUTLINE_RECOVERY_2026_12_25.md)。

## 2026-12-25 · 自动完整通过结果的固定回归

将真实报告自动验收的106个原文位置、100项说明、5章节及各类对象数量固化为完全虚构的DOCX结构用例。新增3个Python端到端用例和1个前端脚本，覆盖新上传自动完成、段末研究目的、作用归属、参考文献未判断引用状态、精确原句、对照与SE/P值区分、并发确认及失败保留；前端主动破坏章节、说明或证据后应报不完整。用固定响应并禁用网络，非空批注、9条审核决定和教师编辑反馈检查所有非导航字段。

私有真实验收样本与原文件另存Git忽略目录，只在本机离线重放，100条核心、作用、引句与证据全部复现，无人工补校或正式数据库写入。公开测试不包含真实学生资料。完整Python回归183项及14组JavaScript检查通过，正式报告全部保存字段仍与修订33的验收基线一致。没有修改生产代码、调用真实模型、重装应用、提交或推送。运行说明见[固定回归基线](../tests/OUTLINE_ACCEPTANCE_REGRESSION.md)。
