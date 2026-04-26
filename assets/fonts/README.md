# PDF 中文字体配置说明

## 概述

本项目的 PDF 导出功能支持中文字体配置。默认情况下使用 PDFKit 内置字体，但为了更好的中文显示效果，建议配置中文字体。

## 配置方法

### 方法一：使用思源黑体（推荐）

1. 下载思源黑体字体文件：
   - GitHub: https://github.com/adobe-fonts/source-han-sans/releases
   - 选择 `SourceHanSansSC-Regular.otf`（简体中文）

2. 将字体文件放入本目录：
   ```
   assets/fonts/SourceHanSansSC-Regular.otf
   ```

3. 在配置文件 `config/default.json` 中设置：
   ```json
   {
     "output": {
       "pdf": {
         "fontPath": "./assets/fonts/SourceHanSansSC-Regular.otf"
       }
     }
   }
   ```

### 方法二：使用系统字体

Windows 系统可以使用内置的微软雅黑：
```json
{
  "output": {
    "pdf": {
      "fontPath": "C:/Windows/Fonts/msyh.ttc"
    }
  }
}
```

### 方法三：使用环境变量

```bash
export PDF_FONT_PATH="./assets/fonts/SourceHanSansSC-Regular.otf"
```

## 推荐字体

| 字体名称 | 文件大小 | 特点 | 下载地址 |
|---------|---------|------|---------|
| 思源黑体 | ~16MB | 开源免费，显示效果好 | [GitHub](https://github.com/adobe-fonts/source-han-sans) |
| Noto Sans SC | ~7MB | Google 开源，轻量 | [Google Fonts](https://fonts.google.com/noto/specimen/Noto+Sans+SC) |
| 文泉驿微米黑 | ~4MB | 开源免费，体积小 | [SourceForge](http://wenq.org/wqy2/) |

## 注意事项

1. 字体文件较大（通常 5-20MB），请勿提交到 Git 仓库
2. 生产环境建议使用 OTF 或 TTF 格式
3. 如需支持粗体，请同时下载 Bold 版本字体

## Logo 和二维码配置

### 医院 Logo

在 `config/default.json` 中配置：
```json
{
  "reminderCard": {
    "logoPath": "./assets/images/hospital-logo.png"
  }
}
```

Logo 建议尺寸：200x60 像素，PNG 格式（支持透明背景）

### 二维码

系统支持在 PDF 中添加二维码占位符，可用于：
- 患者扫码查看详情
- 链接到互联网医院小程序
- 患者满意度调查

配置方法：
```json
{
  "reminderCard": {
    "qrCodeEnabled": true,
    "qrCodeUrl": "https://your-hospital.com/reminder/{patientId}"
  }
}
```

## PDF 布局定制

PDF 输出支持以下自定义配置：

```json
{
  "output": {
    "pdf": {
      "margin": 50,
      "titleFontSize": 18,
      "bodyFontSize": 12,
      "smallFontSize": 10,
      "lineHeight": 1.5,
      "showPageNumber": true,
      "pageSize": "A4",
      "showLogo": true,
      "showQrCode": false,
      "primaryColor": "#1976D2",
      "accentColor": "#F57C00"
    }
  }
}
```

## 故障排除

### 中文显示为方框或乱码

1. 确认字体文件路径正确
2. 确认字体文件格式为 OTF 或 TTF
3. 检查文件权限（Linux/Mac）

### PDF 文件过大

1. 使用较小的字体文件（如文泉驿微米黑）
2. 减少嵌入的图片数量
3. 调整 PDF 质量设置

### 字体加载失败

查看日志输出，确认错误信息：
```bash
npm run dev -- --verbose
```
