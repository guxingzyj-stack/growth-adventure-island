# 成长冒险岛项目协作

本项目的 GitHub 仓库为 https://github.com/guxingzyj-stack/growth-adventure-island，默认分支为 main。后续开发及跨电脑接手以这个仓库为准。

- 开工检查 Git 状态和远端更新。工作区干净且分支可快进时，可以用 git pull --ff-only 更新。保留用户已有的本地修改。
- 完成用户授权的项目修改并验证后，只暂存本次文件，提交并推送到 GitHub。使用当前分支的跟踪目标。若远端配置、权限或分支状态阻塞，保留本地提交并报告具体情况。采用普通推送，遇到分支分叉先核对双方改动。
- 修改网页、题库和内置资产时，运行 node tools/sync-android-assets.mjs，再验证同步结果。核心回归命令见 README。
- 家庭配置、题库反馈、本机连接凭据、签名文件、真机截图、私有交接材料和本地安装包按 .gitignore 留在工作区。
