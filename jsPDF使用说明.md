# jsPDF 使用说明

> 当前项目已经通过 `index.html` 加载 jsPDF 2.5.1，并在 `js/report.js` 中使用 `window.jspdf`。正常运行无需再修改导入代码；下文用于维护 CDN 配置或改用 npm 时参考。

## 安装jsPDF

网页版需要使用jsPDF库来生成PDF报告。有两种使用方式：

### 方法1: CDN方式（推荐，无需安装）

在 `index.html` 的 `<head>` 标签中添加：

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
```

### 方法2: npm安装

```bash
cd NE-test
npm install jspdf
```

## 当前 CDN 配置（已完成）

`index.html` 已在页面脚本之前加载 jsPDF：

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
```

`js/report.js` 当前使用：

```javascript
const { jsPDF } = window.jspdf || {};
```

## 重新配置 CDN 时

1. 在 `index.html` 的 `</head>` 之前添加：
```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
```

2. 确认 `js/report.js` 使用全局变量：
```javascript
const { jsPDF } = window.jspdf || {};
```

3. 确保在使用前检查 jsPDF 是否已加载

## 运行前检查

确保：
1. jsPDF已正确加载
2. 浏览器支持Web Serial API
3. 串口设备已连接
