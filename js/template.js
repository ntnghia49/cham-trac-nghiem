// PHẦN 2: LOGIC THIẾT KẾ MẪU PHIẾU - CHẶNG 1
// =========================================================================
const canvas = document.getElementById('sheetCanvas');
const ctx = canvas.getContext('2d');
const SCALE = 5;
let currentTemplateMap = null;

let danhSachThongTin = [
  { id: 1, label: 'Họ và tên:', span: 'full' },
  { id: 2, label: 'Lớp:', span: 'half' },
  { id: 3, label: 'Ngày thi:', span: 'half' },
  { id: 4, label: 'Môn:', span: 'half' },
  { id: 5, label: 'Phòng thi:', span: 'half' },
  { id: 6, label: 'Chữ ký GT 1:', span: 'half' },
  { id: 7, label: 'Chữ ký GT 2:', span: 'half' }
];

let danhSachPhan = [
  { id: 1, type: 'MCQ',   title: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 12 },
  { id: 2, type: 'TF',    title: 'PHẦN II. Trắc nghiệm đúng sai', count: 2 },
  { id: 3, type: 'SA',    title: 'PHẦN III. Trắc nghiệm trả lời ngắn', count: 4 }
];

function renderDanhSachThongTin() {
  const container = document.getElementById('infoFieldsContainer');
  container.innerHTML = '';
  danhSachThongTin.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'info-row-item';
    row.innerHTML = `
      <input type="text" value="${item.label}" placeholder="Nhãn ô..."
        oninput="capNhatThongTin(${item.id}, 'label', this.value)">
      <select onchange="capNhatThongTin(${item.id}, 'span', this.value)">
        <option value="full" ${item.span === 'full' ? 'selected' : ''}>Cả dòng</option>
        <option value="half" ${item.span === 'half' ? 'selected' : ''}>Nửa dòng</option>
      </select>
      <button class="btn-remove" onclick="xoaThongTin(${item.id})" title="Xóa ô">X</button>
    `;
    container.appendChild(row);
  });
  vePhieuMau();
}

function themThongTin() {
  danhSachThongTin.push({ id: Date.now(), label: 'Ghi chú:', span: 'full' });
  renderDanhSachThongTin();
}

function xoaThongTin(id) {
  danhSachThongTin = danhSachThongTin.filter(i => i.id !== id);
  renderDanhSachThongTin();
}

function capNhatThongTin(id, field, value) {
  const item = danhSachThongTin.find(i => i.id === id);
  if (item) {
    item[field] = value;
    vePhieuMau();
  }
}

function renderDanhSachPhan() {
  const container = document.getElementById('sectionsContainer');
  container.innerHTML = '';
  danhSachPhan.forEach((phan, index) => {
    const unitLabel = phan.type === 'ESSAY' ? 'dòng' : 'câu';
    const card = document.createElement('div');
    card.className = 'section-card';
    card.innerHTML = `
      <div class="section-card-header">
        <span>Khối #${index + 1}</span>
        <button class="btn-remove" onclick="xoaPhan(${phan.id})">Xóa</button>
      </div>
      <div class="form-group" style="margin-bottom: 6px;">
        <input type="text" value="${phan.title}" placeholder="Tên phần thi..."
          oninput="capNhatPhan(${phan.id}, 'title', this.value)">
      </div>
      <div class="section-grid">
        <select onchange="doiLoaiPhan(${phan.id}, this.value)">
          <option value="MCQ" ${phan.type === 'MCQ' ? 'selected' : ''}>Nhiều lựa chọn A, B, C, D</option>
          <option value="TF" ${phan.type === 'TF' ? 'selected' : ''}>Đúng / Sai 4 ý a, b, c, d</option>
          <option value="SA" ${phan.type === 'SA' ? 'selected' : ''}>Trả lời ngắn 4 ký tự</option>
          <option value="ESSAY" ${phan.type === 'ESSAY' ? 'selected' : ''}>Tự luận kẻ sẵn dòng</option>
        </select>
        <div class="count-wrapper">
          <input type="number" min="1" max="50" value="${phan.count}"
            oninput="capNhatPhan(${phan.id}, 'count', parseInt(this.value) || 0)">
          <span class="count-unit">${unitLabel}</span>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
  vePhieuMau();
}

function themPhanMoi() {
  const nextNum = danhSachPhan.length + 1;
  danhSachPhan.push({
    id: Date.now(),
    type: 'MCQ',
    title: `PHẦN ${nextNum}. Trắc nghiệm`,
    count: 10
  });
  renderDanhSachPhan();
}

function xoaPhan(id) {
  danhSachPhan = danhSachPhan.filter(item => item.id !== id);
  renderDanhSachPhan();
}

function doiLoaiPhan(id, newType) {
  const item = danhSachPhan.find(p => p.id === id);
  if (item) {
    item.type = newType;
    if (newType === 'ESSAY' && item.title.includes('Trắc nghiệm')) {
      item.title = 'PHẦN TỰ LUẬN';
    }
    renderDanhSachPhan();
  }
}

function capNhatPhan(id, field, value) {
  const item = danhSachPhan.find(p => p.id === id);
  if (item) {
    item[field] = value;
    vePhieuMau();
  }
}

function veOTron(x, y, radius, label, targetCtx = ctx) {
  targetCtx.beginPath();
  targetCtx.arc(x, y, radius, 0, Math.PI * 2);
  targetCtx.strokeStyle = '#111827';
  targetCtx.lineWidth = 1.1;
  targetCtx.stroke();

  if (label !== '') {
    targetCtx.fillStyle = '#374151';
    targetCtx.font = `bold ${Math.round(radius * 1.1)}px Arial`;
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(label, x, y + 0.5);
  }
}

function veBonGocDinhVi(boxX, boxY, boxW, boxH, targetCtx = ctx) {
  const margin = 8 * SCALE;
  const markerSize = 6 * SCALE;
  const half = markerSize / 2;

  targetCtx.fillStyle = '#000000';
  const tlX = boxX + margin;
  const tlY = boxY + margin;
  targetCtx.fillRect(tlX, tlY, markerSize, markerSize);

  const trX = boxX + boxW - margin - markerSize;
  const trY = boxY + margin;
  targetCtx.fillRect(trX, trY, markerSize, markerSize);

  const blX = boxX + margin;
  const blY = boxY + boxH - margin - markerSize;
  targetCtx.fillRect(blX, blY, markerSize, markerSize);

  const brX = boxX + boxW - margin - markerSize;
  const brY = boxY + boxH - margin - markerSize;
  targetCtx.fillRect(brX, brY, markerSize, markerSize);

  return {
    left: tlX + half,
    top: tlY + half,
    width: (trX + half) - (tlX + half),
    height: (blY + half) - (tlY + half)
  };
}

function xepHangThongTin(items) {
  const rows = [];
  let currentRow = [];
  let currentSpan = 0;

  items.forEach((item) => {
    const w = item.span === 'half' ? 0.5 : 1;
    if (currentSpan + w > 1.01) {
      rows.push(currentRow);
      currentRow = [item];
      currentSpan = w;
    } else {
      currentRow.push(item);
      currentSpan += w;
    }
  });
  if (currentRow.length > 0) rows.push(currentRow);
  return rows;
}

function chuanHoaToaDo(x, y, r, anchorRect) {
  return {
    nx: Number(((x - anchorRect.left) / anchorRect.width).toFixed(5)),
    ny: Number(((y - anchorRect.top) / anchorRect.height).toFixed(5)),
    nr: Number((r / anchorRect.width).toFixed(5))
  };
}

function veMotPhieu(offsetX, offsetY, widthMm, heightMm, isCompact, recordMap) {
  const width = widthMm * SCALE;
  const height = heightMm * SCALE;
  const k = isCompact ? 0.72 : 1.0;

  const showSbd = document.getElementById('showSbd').checked;
  const showMaDe = document.getElementById('showMaDe').checked;
  const showScoreBox = document.getElementById('showScoreBox').checked;
  const enablePhach = document.getElementById('enablePhach').checked;

  const safeLeft = offsetX + 16 * SCALE;
  const safeRight = offsetX + width - 16 * SCALE;
  const safeWidth = safeRight - safeLeft;
  const maxBottomY = offsetY + height - 15 * SCALE;

  const schoolName = document.getElementById('schoolName').value.trim();
  const examTitle = document.getElementById('examTitle').value.trim() || 'PHIẾU TRẢ LỜI KIỂM TRA';

  let headerTextY = offsetY + 11 * SCALE;
  if (schoolName) {
    ctx.fillStyle = '#1f2937';
    ctx.font = `bold ${Math.round(12 * k)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(schoolName.toUpperCase(), offsetX + width / 2, headerTextY);
    headerTextY += 6.5 * SCALE * k;
  } else {
    headerTextY += 3 * SCALE;
  }

  ctx.fillStyle = '#000000';
  ctx.font = `bold ${Math.round(17 * k)}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(examTitle.toUpperCase(), offsetX + width / 2, headerTextY);

  const topBlockY = headerTextY + 6 * SCALE * k;
  const r = 2.35 * SCALE * k;
  const cellW = 5.6 * SCALE * k;
  const cellH = 5.3 * SCALE * k;

  let anchorRect = null;
  if (!enablePhach) {
    anchorRect = veBonGocDinhVi(offsetX, offsetY, width, height);
  }

  let rightColsWidth = 0;
  if (showSbd) rightColsWidth += 6 * cellW;
  if (showSbd && showMaDe) rightColsWidth += 0.6 * cellW;
  if (showMaDe) rightColsWidth += 3 * cellW;
  if (showScoreBox) {
    if (rightColsWidth > 0) rightColsWidth += 4 * SCALE;
    rightColsWidth += 26 * SCALE * k;
  }

  const infoBoxWidth = rightColsWidth > 0 ? (safeWidth - rightColsWidth - 5 * SCALE) : safeWidth;
  const infoRows = xepHangThongTin(danhSachThongTin);
  const minInfoHeight = Math.max(infoRows.length, 1) * (8.2 * SCALE * k);
  const minGridHeight = (showSbd || showMaDe) ? (cellH * 11.2) : (24 * SCALE * k);
  const headerHeight = Math.max(minInfoHeight, minGridHeight);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1;
  ctx.strokeRect(safeLeft, topBlockY, infoBoxWidth, headerHeight);

  if (infoRows.length > 0) {
    const rowH = headerHeight / infoRows.length;
    infoRows.forEach((rowItems, rIdx) => {
      const ry = topBlockY + rIdx * rowH;
      if (rIdx > 0) {
        ctx.beginPath();
        ctx.moveTo(safeLeft, ry);
        ctx.lineTo(safeLeft + infoBoxWidth, ry);
        ctx.stroke();
      }

      let curX = safeLeft;
      rowItems.forEach((cellItem, cIdx) => {
        const cw = (cellItem.span === 'half' && rowItems.length > 1) ? infoBoxWidth / 2 : infoBoxWidth;
        if (cIdx > 0) {
          ctx.beginPath();
          ctx.moveTo(curX, ry);
          ctx.lineTo(curX, ry + rowH);
          ctx.stroke();
        }

        ctx.fillStyle = '#111827';
        ctx.font = `${Math.round(12 * k)}px Arial`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(cellItem.label, curX + 6 * k, ry + rowH / 2);
        curX += cw;
      });
    });
  }

  const mapData = recordMap ? {
    version: '1.0',
    createdAt: new Date().toISOString(),
    paperSize: document.getElementById('paperSize').value,
    schoolName: schoolName,
    examTitle: examTitle,
    hasPhach: enablePhach,
    aspectRatio: 1,
    sbd: [],
    maDe: [],
    sections: []
  } : null;

  let curRightX = safeLeft + infoBoxWidth + 7 * SCALE;

  if (showSbd) {
    ctx.fillStyle = '#000000';
    ctx.font = `bold ${Math.round(10.5 * k)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('SỐ BÁO DANH', curRightX + cellW * 2.5, topBlockY - 3);

    for (let col = 0; col < 6; col++) {
      const cx = curRightX + col * cellW;
      ctx.strokeRect(cx - cellW / 2, topBlockY, cellW, cellH);
      const colBubbles = [];
      for (let row = 0; row < 10; row++) {
        const cy = topBlockY + cellH * 1.55 + row * cellH;
        veOTron(cx, cy, r * 0.88, row.toString());
        if (recordMap && anchorRect) {
          colBubbles.push({ value: row.toString(), ...chuanHoaToaDo(cx, cy, r * 0.88, anchorRect) });
        }
      }
      if (recordMap && anchorRect) mapData.sbd.push(colBubbles);
    }
    curRightX += 6.6 * cellW;
  }

  if (showMaDe) {
    ctx.fillStyle = '#000000';
    ctx.font = `bold ${Math.round(10.5 * k)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('MÃ ĐỀ', curRightX + cellW, topBlockY - 3);

    for (let col = 0; col < 3; col++) {
      const cx = curRightX + col * cellW;
      ctx.strokeRect(cx - cellW / 2, topBlockY, cellW, cellH);
      const colBubbles = [];
      for (let row = 0; row < 10; row++) {
        const cy = topBlockY + cellH * 1.55 + row * cellH;
        veOTron(cx, cy, r * 0.88, row.toString());
        if (recordMap && anchorRect) {
          colBubbles.push({ value: row.toString(), ...chuanHoaToaDo(cx, cy, r * 0.88, anchorRect) });
        }
      }
      if (recordMap && anchorRect) mapData.maDe.push(colBubbles);
    }
    curRightX += 3 * cellW + 4 * SCALE;
  }

  if (showScoreBox) {
    const scoreW = 25 * SCALE * k;
    const scoreBoxX = safeRight - scoreW;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1;
    ctx.strokeRect(scoreBoxX, topBlockY, scoreW, headerHeight);

    const midY = topBlockY + headerHeight * 0.42;
    ctx.beginPath();
    ctx.moveTo(scoreBoxX, midY);
    ctx.lineTo(scoreBoxX + scoreW, midY);
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = `bold ${Math.round(11 * k)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('ĐIỂM SỐ', scoreBoxX + scoreW / 2, topBlockY + 5 * k);
    ctx.fillText('CHỮ KÝ GK', scoreBoxX + scoreW / 2, midY + 5 * k);
  }

  let currentY = topBlockY + headerHeight + 7 * SCALE * k;

  if (enablePhach) {
    ctx.fillStyle = '#000000';
    ctx.font = `bold ${Math.round(11.5 * k)}px Arial`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Số phách: ..............................', safeRight, currentY);

    currentY += 4 * SCALE * k;

    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(offsetX + 4 * SCALE, currentY);
    ctx.lineTo(offsetX + width - 4 * SCALE, currentY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#dc2626';
    ctx.font = `bold ${Math.round(10 * k)}px Arial`;
    ctx.textAlign = 'left';
    ctx.fillText('✂ CẮT PHÁCH THEO ĐƯỜNG NÀY', offsetX + 8 * SCALE, currentY - 2);

    const scanAreaTopY = currentY + 2 * SCALE;
    anchorRect = veBonGocDinhVi(offsetX, scanAreaTopY, width, height - (scanAreaTopY - offsetY));

    currentY = scanAreaTopY + 12 * SCALE;

    ctx.fillStyle = '#000000';
    ctx.font = `bold ${Math.round(11.5 * k)}px Arial`;
    ctx.textAlign = 'right';
    ctx.fillText('Số phách: ..............................', safeRight, currentY);
    currentY += 7 * SCALE * k;
  } else {
    currentY += 3 * SCALE * k;
  }

  if (recordMap && anchorRect) {
    mapData.aspectRatio = Number((anchorRect.height / anchorRect.width).toFixed(5));
  }

  danhSachPhan.forEach((phan, secIdx) => {
    if (phan.count <= 0) return;

    const secRecord = recordMap ? {
      sectionIndex: secIdx + 1,
      title: phan.title,
      type: phan.type,
      count: phan.count,
      questions: []
    } : null;

    ctx.fillStyle = '#000000';
    ctx.font = `bold ${Math.round(13.5 * k)}px Arial`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(phan.title, safeLeft, currentY);

    if (phan.type === 'ESSAY') {
      ctx.font = `${Math.round(12 * k)}px Arial`;
      ctx.textAlign = 'right';
      ctx.fillText('Điểm tự luận: ................', safeRight, currentY);
    }

    currentY += 5 * SCALE * k;

    if (phan.type === 'MCQ') {
      const choices = ['A', 'B', 'C', 'D'];
      const numCols = 4;
      const colW = safeWidth / numCols;
      const rowsPerCol = Math.ceil(phan.count / numCols);
      const rowStepY = cellH * 1.12;

      for (let i = 0; i < phan.count; i++) {
        const colIdx = Math.floor(i / rowsPerCol);
        const rowIdx = i % rowsPerCol;
        const baseX = safeLeft + colIdx * colW;
        const cy = currentY + rowIdx * rowStepY + r;

        ctx.font = `bold ${Math.round(12 * k)}px Arial`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${i + 1}.`, baseX + 22 * k, cy);

        const qBubbles = [];
        choices.forEach((ch, cIdx) => {
          const cx = baseX + 36 * k + cIdx * (cellW * 1.05);
          veOTron(cx, cy, r, ch);
          if (recordMap) {
            qBubbles.push({ option: ch, ...chuanHoaToaDo(cx, cy, r, anchorRect) });
          }
        });
        if (recordMap) secRecord.questions.push({ qNum: i + 1, bubbles: qBubbles });
      }
      currentY += rowsPerCol * rowStepY + 8 * SCALE * k;
    }
    else if (phan.type === 'TF') {
      const subLabels = ['a)', 'b)', 'c)', 'd)'];
      const subKeys = ['a', 'b', 'c', 'd'];
      const numCols = 4;
      const colW = safeWidth / numCols;
      const rowStepY = cellH * 1.02;
      const blockH = rowStepY * 5.2;

      for (let i = 0; i < phan.count; i++) {
        const colIdx = i % numCols;
        const blockRow = Math.floor(i / numCols);
        const bx = safeLeft + colIdx * colW;
        const by = currentY + blockRow * blockH;

        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(bx, by - 2, colW - 8 * k, blockH - 6 * k);

        ctx.fillStyle = '#000000';
        ctx.font = `bold ${Math.round(12 * k)}px Arial`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`Câu ${i + 1}`, bx + 6 * k, by + 3 * k);

        const subItemsData = [];
        subLabels.forEach((lbl, sIdx) => {
          const cy = by + (sIdx + 1.35) * rowStepY;
          ctx.font = `${Math.round(12 * k)}px Arial`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, bx + 10 * k, cy);

          const xDung = bx + 42 * k;
          const xSai = bx + 42 * k + cellW * 1.15;
          veOTron(xDung, cy, r * 0.92, 'Đ');
          veOTron(xSai, cy, r * 0.92, 'S');

          if (recordMap) {
            subItemsData.push({
              sub: subKeys[sIdx],
              bubbles: [
                { option: 'D', ...chuanHoaToaDo(xDung, cy, r * 0.92, anchorRect) },
                { option: 'S', ...chuanHoaToaDo(xSai, cy, r * 0.92, anchorRect) }
              ]
            });
          }
        });
        if (recordMap) secRecord.questions.push({ qNum: i + 1, subQuestions: subItemsData });
      }
      const totalBlockRows = Math.ceil(phan.count / numCols);
      currentY += totalBlockRows * blockH + 6 * SCALE * k;
    }
    else if (phan.type === 'SA') {
      const chars = ['-', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      const numCols = isCompact ? 5 : 6;
      const colW = safeWidth / numCols;
      const subCellW = cellW * 0.82;
      const subCellH = cellH * 0.80;
      const subR = r * 0.76;
      const blockH = subCellH * 14.2;

      for (let i = 0; i < phan.count; i++) {
        const colIdx = i % numCols;
        const blockRow = Math.floor(i / numCols);
        const bx = safeLeft + colIdx * colW;
        const by = currentY + blockRow * blockH;

        ctx.fillStyle = '#000000';
        ctx.font = `bold ${Math.round(12 * k)}px Arial`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`Câu ${i + 1}`, bx + 2, by);

        const boxTopY = by + 16 * k;
        const colsData = [];

        for (let c = 0; c < 4; c++) {
          const cx = bx + subCellW * 0.6 + c * subCellW;
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - subCellW / 2, boxTopY, subCellW, subCellH * 0.95);

          const charBubbles = [];
          chars.forEach((ch, rIdx) => {
            const cy = boxTopY + subCellH * 1.55 + rIdx * subCellH;
            veOTron(cx, cy, subR, ch);
            if (recordMap) {
              charBubbles.push({ value: ch, ...chuanHoaToaDo(cx, cy, subR, anchorRect) });
            }
          });
          if (recordMap) colsData.push(charBubbles);
        }
        if (recordMap) secRecord.questions.push({ qNum: i + 1, columns: colsData });
      }
      const totalBlockRows = Math.ceil(phan.count / numCols);
      currentY += totalBlockRows * blockH + 6 * SCALE * k;
    }
    else if (phan.type === 'ESSAY') {
      const lineSpacing = 7.5 * SCALE * k;
      const boxHeight = phan.count * lineSpacing;

      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1;
      ctx.strokeRect(safeLeft, currentY, safeWidth, boxHeight);

      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 0.8;

      for (let lineIdx = 1; lineIdx < phan.count; lineIdx++) {
        const ly = currentY + lineIdx * lineSpacing;
        ctx.beginPath();
        ctx.moveTo(safeLeft + 6 * k, ly);
        ctx.lineTo(safeRight - 6 * k, ly);
        ctx.stroke();
      }
      ctx.restore();

      currentY += boxHeight + 8 * SCALE * k;
    }

    if (recordMap && phan.type !== 'ESSAY') {
      mapData.sections.push(secRecord);
    }
  });

  if (recordMap) {
    currentTemplateMap = mapData;
  }

  return currentY <= maxBottomY;
}

function vePhieuMau() {
  const paperSize = document.getElementById('paperSize').value;
  const infoText = document.getElementById('paperInfoText');
  let fitOk = true;

  function toNenTrang() {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (paperSize === 'A4') {
    canvas.width = 210 * SCALE;
    canvas.height = 297 * SCALE;
    toNenTrang();
    fitOk = veMotPhieu(0, 0, 210, 297, false, true);
    infoText.innerHTML = fitOk
      ? 'Khổ A4 nguyên tờ - Đã sẵn sàng xuất PDF, JSON hoặc lưu thành Kỳ kiểm tra'
      : '<span class="warning-text">Cảnh báo: Nội dung đang vượt quá chiều cao khổ giấy A4!</span>';
  } else if (paperSize === 'A5') {
    canvas.width = 148 * SCALE;
    canvas.height = 210 * SCALE;
    toNenTrang();
    fitOk = veMotPhieu(0, 0, 148, 210, true, true);
    infoText.innerHTML = fitOk
      ? 'Khổ A5 nguyên tờ - Đã sẵn sàng xuất PDF, JSON hoặc lưu thành Kỳ kiểm tra'
      : '<span class="warning-text">Cảnh báo: Nội dung đang vượt quá chiều cao khổ giấy A5!</span>';
  } else if (paperSize === 'A4_2A5') {
    canvas.width = 297 * SCALE;
    canvas.height = 210 * SCALE;
    toNenTrang();

    const fit1 = veMotPhieu(0, 0, 148.5, 210, true, true);
    const fit2 = veMotPhieu(148.5 * SCALE, 0, 148.5, 210, true, false);
    fitOk = fit1 && fit2;

    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(148.5 * SCALE, 0);
    ctx.lineTo(148.5 * SCALE, 210 * SCALE);
    ctx.stroke();
    ctx.restore();

    infoText.innerHTML = fitOk
      ? 'Khổ A4 ngang chia đôi 2 phiếu A5 - Đã sẵn sàng xuất PDF, JSON hoặc lưu thành Kỳ kiểm tra'
      : '<span class="warning-text">Cảnh báo: Nội dung đang vượt quá chiều cao khổ phiếu A5!</span>';
  }
}

function taoTenFileAnToan(rawStr) {
  const base = (rawStr || document.getElementById('examTitle').value.trim() || 'MauPhieuTracNghiem');
  return base
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function xuatFilePDF() {
  if (!window.jspdf) {
    alert('Chưa tải được thư viện xuất PDF!');
    return;
  }
  const { jsPDF } = window.jspdf;
  const paperSize = document.getElementById('paperSize').value;
  const fileName = taoTenFileAnToan() + '.pdf';
  const imgData = canvas.toDataURL('image/png', 1.0);

  let pdf;
  if (paperSize === 'A4') {
    pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  } else if (paperSize === 'A5') {
    pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    pdf.addImage(imgData, 'PNG', 0, 0, 148, 210);
  } else if (paperSize === 'A4_2A5') {
    pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    pdf.addImage(imgData, 'PNG', 0, 0, 297, 210);
  }
  pdf.save(fileName);
}

function xuatFileJSON() {
  if (!currentTemplateMap) return;
  const fileName = taoTenFileAnToan() + '_ToaDo.json';
  const jsonStr = JSON.stringify(currentTemplateMap, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

