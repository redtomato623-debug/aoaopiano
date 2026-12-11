## aoaopiano 中文版

首次打开默认显示简体中文。使用顶部的 English 或简体中文按钮切换语言。学习记录仍使用原版浏览器本地存储，可在学习进度页面导出。不同浏览器和网站地址的记录需要手动导入。

### 部署

在 GitHub 仓库 Settings → Pages → Build and deployment 中选择 GitHub Actions。推送到 main 或在 Actions 中手动运行 Deploy aoaopiano。成功后访问 https://redtomato623-debug.github.io/aoaopiano/ 。

### 验证记录

本地生成了 80 门课程和 1,557 项练习的目录及 MusicXML，Vite 生产构建成功。MIDI 解析的 6 项测试和评分引擎的 4 项测试通过。课程标题、摘要和学习目标共使用 4,758 条不同原文，中文包含离线机器翻译和人工修订，音乐术语仍需逐课校对。原有音符和版权信息保留在源文件中。

真机验收仍待进行。在 iPadOS 18 的 MIDIWeb Browser 中打开网站，连接 Roland RP401R，进入 MIDI 诊断并授权，检查按键、松键及延音踏板，再完成一项练习，刷新页面核对进度。桌面测试不能代替这一步。
桌面 Edge 浏览器在 820 × 1180 视口完成中英文往返切换，并从课程列表进入练习，成功显示五线谱。模拟 MIDI 键盘先弹错一个音，再完成两个目标音，页面显示 2/2 和 1 个错音。逐项检查了全部练习的乐谱路径，缺失数为 0。
