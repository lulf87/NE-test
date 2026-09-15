# jsPDF 使用说明

## 安装jsPDF

网页版需要使用jsPDF库来生成PDF报告。有两种使用方式：

### 方法1: CDN方式（推荐，无需安装）

在 `index.html` 的 `<head>` 标签中添加：

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
```

### 方法2: npm安装

```bash
cd web-standalone
npm install jspdf
```

## 如果使用CDN方式

需要修改 `js/report.js` 和 `js/main.js` 中的导入方式：

### 修改 report.js

将：
```javascript
import jsPDF from 'jspdf';
```

改为使用全局变量：
```javascript
// 直接使用全局 jsPDF
const { jsPDF } = window.jspdf;
```

### 修改 main.js

在文件开头添加：
```javascript
import { jsPDF } from 'jspdf';
// 改为
const { jsPDF } = window.jspdf;
```

## 最简单的方案

推荐使用CDN方式，无需安装任何依赖：

1. 在 `index.html` 的 `</head>` 之前添加：
```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
```

2. 修改 `js/report.js`，将导入改为：
```javascript
const { jsPDF } = window.jspdf || {};
```

3. 确保在使用前检查 jsPDF 是否已加载

## 运行前检查

确保：
1. jsPDF已正确加载
2. 浏览器支持Web Serial API
3. 串口设备已连接
