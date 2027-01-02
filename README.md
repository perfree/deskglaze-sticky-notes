# 桌面便签

[DeskGlaze](https://github.com/perfree/deskglaze) 插件：把便签贴在桌面上，在所有窗口下面，不挡事。能拖动、换颜色、直接勾待办，重启后还在原位。

![预览](preview.jpg)

在 DeskGlaze 的「设置 → 插件 → 插件商店」里安装，需要 0.2.3 或更新的版本。

## 怎么用

- **写字**：点便签上空白的地方，或顶栏上的图标，打开面板。写一行，按回车就加上，可以一直写下去
- **局部修改**　点面板里要改的行。输入框已有原文时，用鼠标定位或拖选，改好按回车保存，按 Esc 取消
- **DeskGlaze 0.3.1**　点一行后，在「替换」页点一个字，或依次点开头和结尾选中一段。输入新内容按回车，只替换蓝色部分。比如要把「明天上午九点开会」改成「明天上午十点开会」，点「九」，输入「十」后回车即可
- **选字操作**　空格显示成「·」。长行可翻页选择，也可以从右往左选。点「删除选中」只删蓝色部分，点「取消选中」后可替换整行。点「取消编辑」返回列表
- **整行操作**　「接在后面」继续写当前行，「插到下面」新起一行。也可以上移、下移、删除整行
- **待办**：选「待办」再写，或者用「- 」「[ ] 」开头。在便签上点一下就勾掉
- **标题**：用「# 」开头
- **摆放**：按住拖动。右键可以换颜色、换大小、删除、全部隐藏
- **太长的便签**：底部会写还有几行，在便签上滚动滚轮往下看
- **误删**：面板和右键菜单里都有「撤销」，最近 10 次删除和修改都能找回来，重启后也行

最多 16 张，每张最多 40 行。字号、纸的深浅、用胶带还是图钉，在插件的设置里改。

便签只贴在主位那块屏上。屏幕变小或换了一块时会自动挪到看得见的地方，屏幕恢复后回到原位。

## Editing part of a line in v1.1.0

Click a line in the notes panel. If the input fills with the original text, click or drag to edit it. Press Enter to save or Esc to cancel.

On DeskGlaze 0.3.1, choose **Replace** and click one character, or click the two ends of a range in either order. You can turn pages to extend the selection. Spaces appear as dots. Type the replacement and press Enter to change the highlighted text, or use **Delete** to remove it. **Deselect** returns to whole-line replacement. **Cancel edit** takes you back to the list.

Edits preserve headings and the checked state of tasks. Use **Undo edit** to restore an earlier version. All notes remain on this computer.

## 权限和隐私

只要「图层」（`layer`）权限，用来把便签画在桌面上。不联网，内容只存在这台电脑里；为了能撤销，最近删掉的内容也会留在存档里，之后的删除和修改会把它顶掉。

## 开发

`node tests/run.mjs` 跑测试，`node tools/package.mjs` 打包。纸、胶带、图钉的图片由 `art/make.mjs` 画出来。

发布新版本：改 `plugin.ini` 里的 `version=`，提交后推送同样版本的标签，例如 `git tag v1.0.1 && git push origin v1.0.1`。商店会自动收录。
