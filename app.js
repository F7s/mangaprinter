/**
 * 双图打印助手 - Web版 核心逻辑
 * 将 macOS SwiftUI 应用的功能移植到浏览器端
 */

(function () {
    'use strict';

    // ==================== 配置常量 ====================
    const PAPER_SIZES = {
        a4: { width: 842, height: 595, label: 'A4 横向' },   // 横向 A4 (pt)
        b5: { width: 728, height: 516, label: 'B5 横向' },   // 横向 B5 (pt) 257mm×182mm
    };

    const PRINT_MODES = {
        guoman: { label: '国漫模式', desc: '适合从左到右阅读的漫画' },
        riman: { label: '日漫模式', desc: '适合从右到左阅读的漫画' },
    };

    // ==================== 应用状态 ====================
    const state = {
        images: [],               // { file: File, img: HTMLImageElement, url: string }[]
        spacing: 10,              // 图片间距 (pt)
        pageMargin: 20,           // 页边距 (pt)
        paperSize: 'a4',
        printMode: 'guoman',
        showImageList: false,
    };

    // ==================== DOM 引用 ====================
    const dom = {};

    function cacheDom() {
        dom.imageCount = document.getElementById('imageCount');
        dom.pageCountBadge = document.getElementById('pageCountBadge');
        dom.pageCount = document.getElementById('pageCount');
        dom.spacingSlider = document.getElementById('spacingSlider');
        dom.spacingValue = document.getElementById('spacingValue');
        dom.marginSlider = document.getElementById('marginSlider');
        dom.marginValue = document.getElementById('marginValue');
        dom.paperSizeSelector = document.getElementById('paperSizeSelector');
        dom.modeSelector = document.getElementById('modeSelector');
        dom.toggleImageList = document.getElementById('toggleImageList');
        dom.imageListContainer = document.getElementById('imageListContainer');
        dom.imageList = document.getElementById('imageList');
        dom.statCount = document.getElementById('statCount');
        dom.addImagesBtn = document.getElementById('addImagesBtn');
        dom.addBtnText = document.getElementById('addBtnText');
        dom.fileInput = document.getElementById('fileInput');
        dom.exportPdfBtn = document.getElementById('exportPdfBtn');
        dom.resetBtn = document.getElementById('resetBtn');
        dom.clearBtn = document.getElementById('clearBtn');
        dom.previewPlaceholder = document.getElementById('previewPlaceholder');
        dom.previewCanvasWrapper = document.getElementById('previewCanvasWrapper');
        dom.pagesContainer = document.getElementById('pagesContainer');
        dom.previewPaperSize = document.getElementById('previewPaperSize');
        dom.previewPageBadge = document.getElementById('previewPageBadge');
        dom.previewPageCount = document.getElementById('previewPageCount');
        dom.processingOverlay = document.getElementById('processingOverlay');
        dom.dropOverlay = document.getElementById('dropOverlay');
        dom.controlPanel = document.getElementById('controlPanel');
        dom.divider = document.getElementById('divider');
    }

    // ==================== 初始化 ====================
    function init() {
        cacheDom();
        bindEvents();
        renderPreview();
    }

    document.addEventListener('DOMContentLoaded', init);

    // ==================== 事件绑定 ====================
    function bindEvents() {
        // 纸张选择
        dom.paperSizeSelector.addEventListener('click', e => {
            const btn = e.target.closest('.seg-btn');
            if (!btn) return;
            dom.paperSizeSelector.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.paperSize = btn.dataset.value;
            dom.previewPaperSize.textContent = PAPER_SIZES[state.paperSize].label;
            renderPreview();
        });

        // 打印模式
        dom.modeSelector.addEventListener('click', e => {
            const btn = e.target.closest('.mode-btn');
            if (!btn) return;
            dom.modeSelector.querySelectorAll('.mode-btn').forEach(b => {
                b.classList.remove('active');
                b.querySelector('.mode-check').innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
            });
            btn.classList.add('active');
            btn.querySelector('.mode-check').innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>';
            state.printMode = btn.dataset.mode;
            renderPreview();
        });

        // 间距滑块
        dom.spacingSlider.addEventListener('input', e => {
            state.spacing = parseInt(e.target.value);
            dom.spacingValue.textContent = state.spacing + ' pt';
            renderPreview();
        });

        // 页边距滑块
        dom.marginSlider.addEventListener('input', e => {
            state.pageMargin = parseInt(e.target.value);
            dom.marginValue.textContent = state.pageMargin + ' pt';
            renderPreview();
        });

        // 图片列表展开 / 收起
        dom.toggleImageList.addEventListener('click', () => {
            state.showImageList = !state.showImageList;
            dom.imageListContainer.classList.toggle('open', state.showImageList);
            dom.toggleImageList.classList.toggle('open', state.showImageList);
        });

        // 添加图片
        dom.addImagesBtn.addEventListener('click', () => dom.fileInput.click());
        dom.fileInput.addEventListener('change', handleFileInput);

        // 导出PDF
        dom.exportPdfBtn.addEventListener('click', exportPDF);

        // 重置
        dom.resetBtn.addEventListener('click', () => {
            state.spacing = 10;
            state.pageMargin = 20;
            dom.spacingSlider.value = 10;
            dom.marginSlider.value = 20;
            dom.spacingValue.textContent = '10 pt';
            dom.marginValue.textContent = '20 pt';
            renderPreview();
        });

        // 清空
        dom.clearBtn.addEventListener('click', () => {
            state.images.forEach(img => URL.revokeObjectURL(img.url));
            state.images = [];
            updateStatusUI();
            renderPreview();
            renderImageList();
        });

        // 拖拽上传
        setupDragDrop();

        // 分隔条拖拽
        setupDividerDrag();
    }

    // ==================== 文件处理 ====================
    function handleFileInput(e) {
        const files = Array.from(e.target.files);
        if (!files.length) return;
        loadImages(files);
        e.target.value = ''; // 重置以允许重复选择同一文件
    }

    function loadImages(files) {
        showProcessing(true);
        const imageFiles = files.filter(f => f.type.startsWith('image/'));
        if (!imageFiles.length) {
            showProcessing(false);
            return;
        }

        let loaded = 0;
        const total = imageFiles.length;
        const startIndex = state.images.length;
        // 预分配位置以保持顺序
        const slots = new Array(total).fill(null);

        imageFiles.forEach((file, i) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                slots[i] = { file, img, url, width: img.naturalWidth, height: img.naturalHeight };
                loaded++;
                if (loaded === total) {
                    // 按原始顺序追加非空的图片
                    slots.forEach(slot => {
                        if (slot) state.images.push(slot);
                    });
                    // 按文件名自然排序（确保每次加载后整体有序）
                    state.images.sort((a, b) =>
                        a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' })
                    );
                    showProcessing(false);
                    updateStatusUI();
                    renderPreview();
                    renderImageList();
                    // 自动展开图片列表
                    if (!state.showImageList) {
                        state.showImageList = true;
                        dom.imageListContainer.classList.add('open');
                        dom.toggleImageList.classList.add('open');
                    }
                }
            };
            img.onerror = () => {
                loaded++;
                URL.revokeObjectURL(url);
                if (loaded === total) {
                    slots.forEach(slot => {
                        if (slot) state.images.push(slot);
                    });
                    // 按文件名自然排序
                    state.images.sort((a, b) =>
                        a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' })
                    );
                    showProcessing(false);
                    updateStatusUI();
                    renderPreview();
                    renderImageList();
                }
            };
            img.src = url;
        });
    }

    // ==================== 拖拽上传 ====================
    function setupDragDrop() {
        let dragCounter = 0;
        const body = document.body;

        body.addEventListener('dragenter', e => {
            e.preventDefault();
            dragCounter++;
            if (dragCounter === 1) dom.dropOverlay.classList.add('visible');
        });

        body.addEventListener('dragleave', e => {
            e.preventDefault();
            dragCounter--;
            if (dragCounter === 0) dom.dropOverlay.classList.remove('visible');
        });

        body.addEventListener('dragover', e => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });

        body.addEventListener('drop', e => {
            e.preventDefault();
            dragCounter = 0;
            dom.dropOverlay.classList.remove('visible');
            const files = Array.from(e.dataTransfer.files);
            if (files.length) loadImages(files);
        });
    }

    // ==================== 分隔条拖拽 ====================
    function setupDividerDrag() {
        let isDragging = false;

        dom.divider.addEventListener('mousedown', e => {
            isDragging = true;
            dom.divider.classList.add('dragging');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
            e.preventDefault();
        });

        document.addEventListener('mousemove', e => {
            if (!isDragging) return;
            const panelWidth = Math.max(300, Math.min(420, e.clientX));
            dom.controlPanel.style.width = panelWidth + 'px';
        });

        document.addEventListener('mouseup', () => {
            if (!isDragging) return;
            isDragging = false;
            dom.divider.classList.remove('dragging');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        });
    }

    // ==================== UI 更新 ====================
    function updateStatusUI() {
        const count = state.images.length;
        const pageCount = count === 0 ? 0 : Math.ceil(count / 2);

        dom.imageCount.textContent = count;
        dom.addBtnText.textContent = count === 0 ? '选择图片' : '添加更多';
        dom.statCount.textContent = count + ' 张';
        dom.statCount.classList.toggle('has-images', count > 0);
        dom.exportPdfBtn.disabled = count === 0;
        dom.clearBtn.disabled = count === 0;

        if (pageCount > 0) {
            dom.pageCountBadge.style.display = 'flex';
            dom.pageCount.textContent = pageCount + '页';
            dom.previewPageBadge.style.display = 'flex';
            dom.previewPageCount.textContent = pageCount + ' 页';
        } else {
            dom.pageCountBadge.style.display = 'none';
            dom.previewPageBadge.style.display = 'none';
        }
    }

    function showProcessing(show) {
        dom.processingOverlay.style.display = show ? 'flex' : 'none';
    }

    // ==================== 图片列表渲染 ====================
    function renderImageList() {
        dom.imageList.innerHTML = '';
        state.images.forEach((item, index) => {
            const el = document.createElement('div');
            el.className = 'image-item';
            el.style.animationDelay = (index * 40) + 'ms';
            el.innerHTML = `
                <img class="image-thumb" src="${item.url}" alt="图片 ${index + 1}">
                <div class="image-info">
                    <div class="name">图片 ${index + 1}</div>
                    <div class="size">${item.width} × ${item.height}</div>
                </div>
                <button class="delete-btn" data-index="${index}" title="删除">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                    </svg>
                </button>
            `;
            el.querySelector('.delete-btn').addEventListener('click', () => {
                URL.revokeObjectURL(state.images[index].url);
                state.images.splice(index, 1);
                updateStatusUI();
                renderPreview();
                renderImageList();
            });
            dom.imageList.appendChild(el);
        });
    }

    // ==================== 预览渲染 ====================
    function renderPreview() {
        const paper = PAPER_SIZES[state.paperSize];

        if (state.images.length === 0) {
            dom.previewPlaceholder.style.display = '';
            dom.previewCanvasWrapper.style.display = 'none';
            return;
        }

        dom.previewPlaceholder.style.display = 'none';
        dom.previewCanvasWrapper.style.display = '';

        // 应用打印模式排序后创建图片对（预览与导出保持一致）
        const orderedImages = applyPrintModeOrdering(state.images, state.printMode);
        const pairs = createImagePairs(orderedImages);

        dom.pagesContainer.innerHTML = '';

        // 计算缩放比例以适应预览区域
        const previewScale = computePreviewScale(paper);

        pairs.forEach((pair, pageIndex) => {
            const pageWrapper = document.createElement('div');
            pageWrapper.style.textAlign = 'center';

            const canvas = document.createElement('canvas');
            canvas.className = 'page-canvas';
            canvas.width = paper.width * 2;   // 2x for retina
            canvas.height = paper.height * 2;
            canvas.style.width = Math.round(paper.width * previewScale) + 'px';
            canvas.style.height = Math.round(paper.height * previewScale) + 'px';

            const ctx = canvas.getContext('2d');
            ctx.scale(2, 2);
            drawPage(ctx, pair, paper);

            pageWrapper.appendChild(canvas);

            const label = document.createElement('div');
            label.className = 'page-label';
            label.textContent = `第 ${pageIndex + 1} 页`;
            pageWrapper.appendChild(label);

            dom.pagesContainer.appendChild(pageWrapper);
        });
    }

    function computePreviewScale(paper) {
        // 尝试让预览宽度占满预览区域的大部分
        const previewArea = document.getElementById('previewContent');
        const availableWidth = previewArea.clientWidth - 48;
        const availableHeight = previewArea.clientHeight - 80;
        const scaleW = availableWidth / paper.width;
        const scaleH = availableHeight / paper.height;
        return Math.min(scaleW, scaleH, 1);
    }

    // ==================== 绘制页面 ====================
    function drawPage(ctx, pair, paper) {
        const margin = state.pageMargin;
        const spacing = state.spacing;
        const availableWidth = paper.width - 2 * margin;
        const availableHeight = paper.height - 2 * margin;

        // 白色背景
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, paper.width, paper.height);

        if (pair.length === 1) {
            drawImageFit(ctx, pair[0], margin, margin, availableWidth, availableHeight);
        } else if (pair.length === 2) {
            const imgWidth = (availableWidth - spacing) / 2;

            // 左侧图片
            drawImageFit(ctx, pair[0], margin, margin, imgWidth, availableHeight);

            // 右侧图片
            const rightX = margin + imgWidth + spacing;
            drawImageFit(ctx, pair[1], rightX, margin, imgWidth, availableHeight);
        }
    }

    function drawImageFit(ctx, imageData, x, y, maxW, maxH) {
        const img = imageData.img;
        const originalW = img.naturalWidth;
        const originalH = img.naturalHeight;

        const scale = Math.min(maxW / originalW, maxH / originalH);
        const actualW = originalW * scale;
        const actualH = originalH * scale;

        const offsetX = (maxW - actualW) / 2;
        const offsetY = (maxH - actualH) / 2;

        ctx.drawImage(img, x + offsetX, y + offsetY, actualW, actualH);
    }

    // ==================== 图片配对 ====================
    function createImagePairs(images) {
        const pairs = [];
        for (let i = 0; i < images.length; i += 2) {
            const pair = [images[i]];
            if (i + 1 < images.length) {
                pair.push(images[i + 1]);
            }
            pairs.push(pair);
        }
        return pairs;
    }

    // ==================== 打印模式排序 ====================
    function applyPrintModeOrdering(images, mode) {
        // 补全到 4 的倍数
        const padded = [...images];
        const remainder = padded.length % 4;
        if (remainder !== 0) {
            const blanks = 4 - remainder;
            for (let i = 0; i < blanks; i++) {
                padded.push(null); // null 表示空白页
            }
        }

        const sorted = new Array(padded.length).fill(null);

        for (let count = 1; count <= padded.length; count++) {
            let pageNum = count;
            const temp = pageNum % 4;

            if (mode === 'guoman') {
                if (temp === 1) {
                    pageNum += 3;
                } else {
                    pageNum -= 1;
                }
            } else if (mode === 'riman') {
                if (temp === 0) {
                    pageNum -= 2;
                } else if (temp === 2) {
                    pageNum += 2;
                }
            }

            if (pageNum >= 1 && pageNum <= padded.length) {
                sorted[pageNum - 1] = padded[count - 1];
            }
        }

        return sorted;
    }

    // ==================== PDF 导出 ====================
    function exportPDF() {
        if (state.images.length === 0) return;

        showProcessing(true);

        // 使用 requestAnimationFrame 确保 overlay 先渲染
        requestAnimationFrame(() => {
            setTimeout(() => {
                try {
                    const { jsPDF } = window.jspdf;
                    const paper = PAPER_SIZES[state.paperSize];

                    // 应用打印模式排序
                    const sortedImages = applyPrintModeOrdering(state.images, state.printMode);
                    const pairs = createPrintPairs(sortedImages);

                    // 创建 PDF (横向)
                    const pdf = new jsPDF({
                        orientation: 'landscape',
                        unit: 'pt',
                        format: [paper.width, paper.height],
                    });

                    pairs.forEach((pair, index) => {
                        if (index > 0) pdf.addPage();

                        const margin = state.pageMargin;
                        const spacing = state.spacing;
                        const availableWidth = paper.width - 2 * margin;
                        const availableHeight = paper.height - 2 * margin;

                        if (pair.length === 1 && pair[0] !== null) {
                            addImageToPDF(pdf, pair[0], margin, margin, availableWidth, availableHeight);
                        } else if (pair.length === 2) {
                            const imgWidth = (availableWidth - spacing) / 2;

                            if (pair[0] !== null) {
                                addImageToPDF(pdf, pair[0], margin, margin, imgWidth, availableHeight);
                            }
                            if (pair[1] !== null) {
                                const rightX = margin + imgWidth + spacing;
                                addImageToPDF(pdf, pair[1], rightX, margin, imgWidth, availableHeight);
                            }
                        }
                    });

                    // 手动生成 Blob 下载，确保 MIME 类型正确
                    const now = new Date();
                    const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
                    const fileName = `print_${ts}.pdf`;

                    // 明确指定 MIME 类型 application/pdf，避免下载文件无法识别
                    const pdfArrayBuffer = pdf.output('arraybuffer');
                    const pdfBlob = new Blob([pdfArrayBuffer], { type: 'application/pdf' });
                    const blobUrl = URL.createObjectURL(pdfBlob);
                    const a = document.createElement('a');
                    a.href = blobUrl;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

                    showProcessing(false);
                } catch (err) {
                    console.error('PDF 生成失败:', err);
                    showProcessing(false);
                    alert('PDF 生成失败: ' + err.message);
                }
            }, 100);
        });
    }

    function addImageToPDF(pdf, imageData, x, y, maxW, maxH) {
        const img = imageData.img;
        const originalW = img.naturalWidth;
        const originalH = img.naturalHeight;

        const scale = Math.min(maxW / originalW, maxH / originalH);
        const actualW = originalW * scale;
        const actualH = originalH * scale;

        const offsetX = (maxW - actualW) / 2;
        const offsetY = (maxH - actualH) / 2;

        // 将图片转换为 base64
        const canvas = document.createElement('canvas');
        canvas.width = originalW;
        canvas.height = originalH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        try {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
            pdf.addImage(dataUrl, 'JPEG', x + offsetX, y + offsetY, actualW, actualH);
        } catch (e) {
            // 跨域图片回退处理
            console.warn('图片绘制失败，跳过:', e);
        }
    }

    function createPrintPairs(images) {
        const pairs = [];
        for (let i = 0; i < images.length; i += 2) {
            const pair = [images[i]];
            if (i + 1 < images.length) {
                pair.push(images[i + 1]);
            }
            pairs.push(pair);
        }
        return pairs;
    }

    function pad(n) {
        return n.toString().padStart(2, '0');
    }

})();
