// PHẦN 2: LOGIC THIẾT KẾ MẪU PHIẾU - CHẶNG 1
// =========================================================================
const canvas = document.getElementById('sheetCanvas');
const ctx = canvas.getContext('2d');
const SCALE = 10; // ~254 DPI cho bản in PDF sắc nét
let currentTemplateMap = null;
let blockOffsets = {};
let blockSizes = {};
let blockStyleOverrides = {};
let blockHitboxes = [];
let selectedBlockKey = null;
let activeDragState = null;

function layStyleKhoi(key, defaultAlign = 'left') {
  const ov = blockStyleOverrides[key] || {};
  return {
    fontScale: ov.fontScale || 1,
    align: ov.align || defaultAlign
  };
}

function capNhatStyleKhoiDangChon(prop, value) {
  if (!selectedBlockKey) return;
  if (!blockStyleOverrides[selectedBlockKey]) {
    blockStyleOverrides[selectedBlockKey] = {};
  }
  blockStyleOverrides[selectedBlockKey][prop] = value;
  capNhatThanhKhoiDangChon();
  vePhieuMau();
}

function veDongCham(targetCtx, prefixText, x, y, maxRightX) {
  const prefixW = targetCtx.measureText(prefixText).width;
  const dotW = Math.max(1, targetCtx.measureText('.').width);
  const availW = maxRightX - (x + prefixW);
  const dotCount = availW > dotW ? Math.floor(availW / dotW) : 0;
  targetCtx.fillText(prefixText + '.'.repeat(dotCount), x, y);
}

const BLOCK_LABELS = {
  headerLeft: 'Tiêu đề Đơn vị / Trường',
  headerRight: 'Tiêu đề Phiếu / Môn / Ngày',
  cbct: 'Khung Chữ ký CBCT 1 & 2',
  fillGuide: 'Minh họa Tô đúng / Tô sai',
  infoBox: 'Khung Thông tin thí sinh',
  noteBox: 'Khung Thí sinh lưu ý',
  sbd: 'Khối Số báo danh',
  made: 'Khối Mã đề'
};

function doiKieuBoCucDauPhieu() {
  const preset = document.getElementById('layoutPreset')?.value || 'basic';
  const extraBox = document.getElementById('moetExtraControls');
  if (extraBox) {
    extraBox.style.display = preset === 'moet' ? 'block' : 'none';
  }
  blockOffsets = {};
  blockSizes = {};
  selectedBlockKey = null;
  capNhatThanhKhoiDangChon();
  vePhieuMau();
}

function datLaiMotKhoi() {
  if (!selectedBlockKey) return;
  delete blockOffsets[selectedBlockKey];
  delete blockSizes[selectedBlockKey];
  delete blockStyleOverrides[selectedBlockKey];
  capNhatThanhKhoiDangChon();
  vePhieuMau();
}

function datLaiViTriKhoi() {
  blockOffsets = {};
  blockSizes = {};
  blockStyleOverrides = {};
  selectedBlockKey = null;
  capNhatThanhKhoiDangChon();
  vePhieuMau();
}

function layOffsetKhoi(key) {
  const off = blockOffsets[key];
  return off ? { dx: off.dx * SCALE, dy: off.dy * SCALE } : { dx: 0, dy: 0 };
}

function layKichThuocKhoi(key, defaultW, defaultH) {
  const sz = blockSizes[key];
  return {
    w: Math.max(18 * SCALE, defaultW + (sz ? sz.dw * SCALE : 0)),
    h: Math.max(10 * SCALE, defaultH + (sz ? sz.dh * SCALE : 0))
  };
}

function capNhatThanhKhoiDangChon() {
  const infoEl = document.getElementById('selectedBlockInfo');
  const btnOne = document.getElementById('btnResetOneBlock');
  const ctrlEl = document.getElementById('selectedBlockControls');
  const fontInput = document.getElementById('selBlockFontScale');
  if (!infoEl) return;

  if (!selectedBlockKey) {
    infoEl.textContent = 'Bấm vào một khối trên phiếu để kéo di chuyển hoặc kéo góc dưới-phải để đổi kích thước.';
    if (btnOne) btnOne.style.display = 'none';
    if (ctrlEl) ctrlEl.style.display = 'none';
    return;
  }
  const label = BLOCK_LABELS[selectedBlockKey] || selectedBlockKey;
  const off = blockOffsets[selectedBlockKey] || { dx: 0, dy: 0 };
  const sz = blockSizes[selectedBlockKey] || { dw: 0, dh: 0 };
  const st = layStyleKhoi(selectedBlockKey, 'left');
  infoEl.innerHTML = `Đang chọn: <strong>${label}</strong> (Dịch: ${off.dx}mm, ${off.dy}mm | Giãn: ${sz.dw}mm, ${sz.dh}mm)`;
  if (btnOne) btnOne.style.display = 'inline-block';
  if (ctrlEl) ctrlEl.style.display = 'flex';
  if (fontInput) fontInput.value = String(st.fontScale);
  ['Left', 'Center', 'Right'].forEach(dir => {
    const b = document.getElementById('btnAlign' + dir);
    if (b) b.classList.toggle('active', st.align === dir.toLowerCase());
  });
}

function veVanBanNgatDong(targetCtx, text, x, y, maxW, lineH, maxY) {
  const paragraphs = (text || '').split('\n');
  let curY = y;
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const testLine = line ? (line + ' ' + words[i]) : words[i];
      if (targetCtx.measureText(testLine).width > maxW && line) {
        if (maxY && curY > maxY) return curY;
        targetCtx.fillText(line, x, curY);
        curY += lineH;
        line = words[i];
      } else {
        line = testLine;
      }
    }
    if (line) {
      if (maxY && curY > maxY) return curY;
      targetCtx.fillText(line, x, curY);
      curY += lineH;
    }
  }
  return curY;
}

let componentStyles = {
  school: { fontFamily: "'Segoe UI', Arial, sans-serif", textColor: '#1f2937', fontScale: 1 },
  title: { fontFamily: "'Segoe UI', Arial, sans-serif", textColor: '#111827', fontScale: 1 },
  info: { fontFamily: "'Segoe UI', Arial, sans-serif", textColor: '#374151', fontScale: 1 },
  sbdMade: { fontFamily: "'Segoe UI', Arial, sans-serif", textColor: '#111827', fontScale: 1 },
  section: { fontFamily: "'Segoe UI', Arial, sans-serif", textColor: '#111827', fontScale: 1 }
};

function layStyleThanhPhan(key) {
  return componentStyles[key] || componentStyles.section;
}

function chonThanhPhanThietKe() {
  const sel = document.getElementById('designComponentSelect');
  const key = sel ? sel.value : 'school';
  const st = layStyleThanhPhan(key);

  const fontFamilyEl = document.getElementById('designFontFamily');
  const textColorEl = document.getElementById('designTextColor');
  const fontScaleEl = document.getElementById('designFontScale');
  if (fontFamilyEl) fontFamilyEl.value = st.fontFamily;
  if (textColorEl) textColorEl.value = st.textColor;
  if (fontScaleEl) fontScaleEl.value = String(st.fontScale);
  capNhatNhanThietKe();
}

function capNhatStyleThanhPhan() {
  const sel = document.getElementById('designComponentSelect');
  const key = sel ? sel.value : 'school';
  const fontFamilyEl = document.getElementById('designFontFamily');
  const textColorEl = document.getElementById('designTextColor');
  const fontScaleEl = document.getElementById('designFontScale');

  componentStyles[key] = {
    fontFamily: fontFamilyEl ? fontFamilyEl.value : "'Segoe UI', Arial, sans-serif",
    textColor: textColorEl ? textColorEl.value : '#111827',
    fontScale: fontScaleEl ? (parseFloat(fontScaleEl.value) || 1) : 1
  };
  capNhatNhanThietKe();
}

function layCauHinhThietKe() {
  const bubbleScaleEl = document.getElementById('designBubbleScale');
  const secSt = layStyleThanhPhan('section');
  return {
    fontFamily: secSt.fontFamily,
    textColor: secSt.textColor,
    fontScale: secSt.fontScale,
    bubbleScale: bubbleScaleEl ? (parseFloat(bubbleScaleEl.value) || 1) : 1
  };
}

function capNhatNhanThietKe() {
  const fontScaleEl = document.getElementById('designFontScale');
  const bubbleScaleEl = document.getElementById('designBubbleScale');
  const fVal = document.getElementById('designFontScaleVal');
  const bVal = document.getElementById('designBubbleScaleVal');
  if (fVal && fontScaleEl) fVal.textContent = `${Math.round((parseFloat(fontScaleEl.value) || 1) * 100)}%`;
  if (bVal && bubbleScaleEl) bVal.textContent = `${Math.round((parseFloat(bubbleScaleEl.value) || 1) * 100)}%`;
}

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
      <input type="text" value="${(phan.note || '').replace(/"/g, '&quot;')}" placeholder="Lưu ý cho phần này (tùy chọn)..."
        oninput="capNhatPhan(${phan.id}, 'note', this.value)" style="margin-top: 6px; font-size: 12px;">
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
  const cfg = layCauHinhThietKe();
  targetCtx.beginPath();
  targetCtx.arc(x, y, radius, 0, Math.PI * 2);
  targetCtx.strokeStyle = '#111827';
  targetCtx.lineWidth = Math.max(1.2, 1.1 * (SCALE / 5));
  targetCtx.stroke();

  if (label !== '') {
    targetCtx.fillStyle = cfg.textColor || '#374151';
    targetCtx.font = `bold ${Math.round(radius * 1.1)}px ${cfg.fontFamily}`;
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

function veMocCucBo(tlX, tlY, brX, brY, anchorRect, recordMap, k) {
  const mSize = 2.6 * SCALE * k;
  const half = mSize / 2;
  ctx.fillStyle = '#000000';
  ctx.fillRect(tlX - half, tlY - half, mSize, mSize);
  ctx.fillRect(brX - half, brY - half, mSize, mSize);
  if (!recordMap || !anchorRect) return null;
  return {
    tl: {
      nx: Number(((tlX - anchorRect.left) / anchorRect.width).toFixed(5)),
      ny: Number(((tlY - anchorRect.top) / anchorRect.height).toFixed(5))
    },
    br: {
      nx: Number(((brX - anchorRect.left) / anchorRect.width).toFixed(5)),
      ny: Number(((brY - anchorRect.top) / anchorRect.height).toFixed(5))
    }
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

  const cfg = layCauHinhThietKe();
  if (recordMap) {
    blockHitboxes = [];
  }
  const fScale = cfg.fontScale * (SCALE / 5);
  const bScale = cfg.bubbleScale;

  const layoutPreset = document.getElementById('layoutPreset')?.value || 'basic';
  const accentColor = document.getElementById('headerAccentColor')?.value || '#111827';
  const schoolSt = layStyleThanhPhan('school');
  const titleSt = layStyleThanhPhan('title');
  const infoSt = layStyleThanhPhan('info');

  const r = 2.35 * SCALE * k * bScale;
  const cellW = 5.6 * SCALE * k;
  const cellH = 5.3 * SCALE * k;

  let anchorRect = null;
  if (!enablePhach) {
    anchorRect = veBonGocDinhVi(offsetX, offsetY, width, height);
  }

  let topBlockY = offsetY + 24 * SCALE;
  let headerHeight = 24 * SCALE * k;
  let curRightX = safeLeft + 100 * SCALE;
  let customHeaderBottomY = null;

  if (layoutPreset === 'moet') {
    const governingBody = (document.getElementById('governingBody')?.value || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO').trim();
    const moetSubject = (document.getElementById('moetSubject')?.value || '').trim();
    const moetDate = (document.getElementById('moetDate')?.value || '').trim();
    const showCbct = document.getElementById('showCbctBox')?.checked !== false;
    const showFillGuide = document.getElementById('showFillGuideBox')?.checked !== false;
    const showNoteBox = document.getElementById('showNoteBox')?.checked !== false;
    const moetNoteLines = document.getElementById('moetNoteLines')?.value || '';

    // Tầng trên trái: Cơ quan chủ quản + Trường
    const hlOff = layOffsetKhoi('headerLeft');
    const hlStyle = layStyleKhoi('headerLeft', 'center');
    const hlX = safeLeft + 6 * SCALE * k + hlOff.dx;
    const hlY = offsetY + 10 * SCALE + hlOff.dy;
    const hlW = safeWidth * 0.46;
    const hlAnchorX = hlStyle.align === 'center' ? (hlX + hlW / 2) : (hlStyle.align === 'right' ? (hlX + hlW) : hlX);
    ctx.fillStyle = schoolSt.textColor === '#1f2937' ? accentColor : schoolSt.textColor;
    ctx.font = `bold ${Math.round(9.5 * k * schoolSt.fontScale * hlStyle.fontScale * (SCALE / 5))}px ${schoolSt.fontFamily}`;
    ctx.textAlign = hlStyle.align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(governingBody.toUpperCase(), hlAnchorX, hlY);

    if (schoolName) {
      ctx.fillText(`TRƯỜNG: ${schoolName.toUpperCase()}`, hlAnchorX, hlY + 5.5 * SCALE * k * hlStyle.fontScale);
    } else {
      ctx.textAlign = 'left';
      veDongCham(ctx, 'TRƯỜNG: ', hlX, hlY + 5.5 * SCALE * k * hlStyle.fontScale, hlX + hlW);
    }
    if (recordMap) {
      blockHitboxes.push({ key: 'headerLeft', x: hlX - 2 * SCALE, y: hlY - 5 * SCALE, w: hlW + 4 * SCALE, h: 13 * SCALE, resizable: false });
    }

    // Tầng trên phải: Tiêu đề phiếu + Môn + Ngày thi
    const hrOff = layOffsetKhoi('headerRight');
    const hrStyle = layStyleKhoi('headerRight', 'left');
    const hrX = safeLeft + safeWidth * 0.52 + hrOff.dx;
    const hrY = offsetY + 10 * SCALE + hrOff.dy;
    const hrW = safeWidth * 0.48;
    const hrAnchorX = hrStyle.align === 'center' ? (hrX + hrW / 2) : (hrStyle.align === 'right' ? (hrX + hrW) : hrX);
    ctx.fillStyle = titleSt.textColor === '#111827' ? accentColor : titleSt.textColor;
    ctx.font = `bold ${Math.round(13 * k * titleSt.fontScale * hrStyle.fontScale * (SCALE / 5))}px ${titleSt.fontFamily}`;
    ctx.textAlign = hrStyle.align;
    ctx.fillText(examTitle.toUpperCase(), hrAnchorX, hrY);
    ctx.font = `${Math.round(9.5 * k * infoSt.fontScale * hrStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
    if (moetSubject) {
      ctx.fillText(`Môn thi: ${moetSubject}`, hrAnchorX, hrY + 5 * SCALE * k * hrStyle.fontScale);
    } else {
      ctx.textAlign = 'left';
      veDongCham(ctx, 'Môn thi: ', hrX, hrY + 5 * SCALE * k * hrStyle.fontScale, hrX + hrW);
    }
    ctx.textAlign = hrStyle.align;
    if (moetDate) {
      ctx.fillText(`Ngày thi: ${moetDate}`, hrAnchorX, hrY + 9.5 * SCALE * k * hrStyle.fontScale);
    } else {
      ctx.textAlign = 'left';
      veDongCham(ctx, 'Ngày thi: ', hrX, hrY + 9.5 * SCALE * k * hrStyle.fontScale, hrX + hrW);
    }
    if (recordMap) {
      blockHitboxes.push({ key: 'headerRight', x: hrX - 2 * SCALE, y: hrY - 5 * SCALE, w: hrW + 2 * SCALE, h: 17 * SCALE, resizable: false });
    }

    topBlockY = Math.max(hlY + 9 * SCALE * k, hrY + 13 * SCALE * k);

    let sbdMadeW = 0;
    if (showSbd) sbdMadeW += 6.6 * cellW;
    if (showMaDe) sbdMadeW += 3.4 * cellW;
    if (showScoreBox) sbdMadeW += 26 * SCALE * k;

    const leftAndMidW = Math.max(80 * SCALE, safeWidth - sbdMadeW - 6 * SCALE);
    const col1W = (showCbct || showFillGuide) ? leftAndMidW * 0.36 : 0;
    const col2W = col1W > 0 ? (leftAndMidW - col1W - 3 * SCALE) : leftAndMidW;

    let col1Bottom = topBlockY;
    if (showCbct) {
      const cbctOff = layOffsetKhoi('cbct');
      const cbStyle = layStyleKhoi('cbct', 'center');
      const cbctSz = layKichThuocKhoi('cbct', col1W, 42 * SCALE * k);
      const cx0 = safeLeft + cbctOff.dx;
      const cy0 = topBlockY + cbctOff.dy;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 0.9 * (SCALE / 5);
      ctx.strokeRect(cx0, cy0, cbctSz.w, cbctSz.h);
      ctx.beginPath();
      ctx.moveTo(cx0, cy0 + cbctSz.h / 2);
      ctx.lineTo(cx0 + cbctSz.w, cy0 + cbctSz.h / 2);
      ctx.stroke();

      const cbAnchorX = cbStyle.align === 'center' ? (cx0 + cbctSz.w / 2) : (cbStyle.align === 'right' ? (cx0 + cbctSz.w - 2 * SCALE * k) : (cx0 + 2 * SCALE * k));
      ctx.fillStyle = accentColor;
      ctx.font = `bold ${Math.round(8.5 * k * infoSt.fontScale * cbStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
      ctx.textAlign = cbStyle.align;
      ctx.textBaseline = 'top';
      ctx.fillText('Chữ ký CBCT 1', cbAnchorX, cy0 + 2 * SCALE * k);
      ctx.fillText('Chữ ký CBCT 2', cbAnchorX, cy0 + cbctSz.h / 2 + 2 * SCALE * k);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.font = `${Math.round(8 * k * infoSt.fontScale * cbStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
      veDongCham(ctx, 'Họ tên: ', cx0 + 2 * SCALE * k, cy0 + cbctSz.h / 2 - 1.5 * SCALE * k, cx0 + cbctSz.w - 2 * SCALE * k);
      veDongCham(ctx, 'Họ tên: ', cx0 + 2 * SCALE * k, cy0 + cbctSz.h - 1.5 * SCALE * k, cx0 + cbctSz.w - 2 * SCALE * k);

      if (recordMap) {
        blockHitboxes.push({ key: 'cbct', x: cx0, y: cy0, w: cbctSz.w, h: cbctSz.h, resizable: true });
      }
      col1Bottom = Math.max(col1Bottom, cy0 + cbctSz.h + 2 * SCALE * k);
    }

    if (showFillGuide) {
      const fgOff = layOffsetKhoi('fillGuide');
      const fgSz = layKichThuocKhoi('fillGuide', col1W, 13 * SCALE * k);
      const fx0 = safeLeft + fgOff.dx;
      const fy0 = col1Bottom + fgOff.dy;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 0.9 * (SCALE / 5);
      ctx.strokeRect(fx0, fy0, fgSz.w, fgSz.h);
      const splitX = fx0 + fgSz.w * 0.36;
      ctx.beginPath();
      ctx.moveTo(splitX, fy0);
      ctx.lineTo(splitX, fy0 + fgSz.h);
      ctx.stroke();

      ctx.fillStyle = accentColor;
      ctx.font = `bold ${Math.round(8 * k * (SCALE / 5))}px ${infoSt.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Tô đúng', fx0 + (splitX - fx0) / 2, fy0 + 1.5 * SCALE * k);
      ctx.fillText('Tô sai', splitX + (fx0 + fgSz.w - splitX) / 2, fy0 + 1.5 * SCALE * k);

      const demoY = fy0 + fgSz.h * 0.68;
      const demoR = 1.9 * SCALE * k;
      ctx.beginPath();
      ctx.arc(fx0 + (splitX - fx0) / 2, demoY, demoR, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();

      const wrongW = fgSz.w - (splitX - fx0);
      const wrongXs = [0.18, 0.40, 0.62, 0.84].map(p => splitX + wrongW * p);
      wrongXs.forEach((wx, wIdx) => {
        ctx.beginPath();
        ctx.arc(wx, demoY, demoR, 0, Math.PI * 2);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 0.8 * (SCALE / 5);
        ctx.stroke();
        ctx.beginPath();
        if (wIdx === 0) {
          ctx.moveTo(wx - demoR * 0.6, demoY);
          ctx.lineTo(wx - demoR * 0.1, demoY + demoR * 0.6);
          ctx.lineTo(wx + demoR * 0.7, demoY - demoR * 0.6);
          ctx.stroke();
        } else if (wIdx === 1) {
          ctx.moveTo(wx - demoR * 0.6, demoY - demoR * 0.6);
          ctx.lineTo(wx + demoR * 0.6, demoY + demoR * 0.6);
          ctx.moveTo(wx + demoR * 0.6, demoY - demoR * 0.6);
          ctx.lineTo(wx - demoR * 0.6, demoY + demoR * 0.6);
          ctx.stroke();
        } else if (wIdx === 2) {
          ctx.arc(wx, demoY, demoR * 0.9, 0, Math.PI);
          ctx.fillStyle = '#111827';
          ctx.fill();
        } else {
          ctx.arc(wx, demoY, demoR * 0.35, 0, Math.PI * 2);
          ctx.fillStyle = '#111827';
          ctx.fill();
        }
      });

      if (recordMap) {
        blockHitboxes.push({ key: 'fillGuide', x: fx0, y: fy0, w: fgSz.w, h: fgSz.h, resizable: true });
      }
      col1Bottom = Math.max(col1Bottom, fy0 + fgSz.h);
    }

    const col2X = safeLeft + (col1W > 0 ? col1W + 3 * SCALE : 0);
    const ibOff = layOffsetKhoi('infoBox');
    const ibStyle = layStyleKhoi('infoBox', 'left');
    const ibDefH = Math.max(33 * SCALE * k, danhSachThongTin.length * 5.6 * SCALE * k + 6 * SCALE * k);
    const ibSz = layKichThuocKhoi('infoBox', col2W, ibDefH);
    const ix0 = col2X + ibOff.dx;
    const iy0 = topBlockY + ibOff.dy;

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 0.9 * (SCALE / 5);
    ctx.strokeRect(ix0, iy0, ibSz.w, ibSz.h);

    ctx.fillStyle = infoSt.textColor === '#374151' ? accentColor : infoSt.textColor;
    ctx.font = `${Math.round(8.8 * k * infoSt.fontScale * ibStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
    ctx.textBaseline = 'top';
    const lineStep = Math.min(6 * SCALE * k * ibStyle.fontScale, (ibSz.h - 7 * SCALE * k) / Math.max(1, danhSachThongTin.length));
    danhSachThongTin.forEach((item, idx) => {
      const ly = iy0 + 2.5 * SCALE * k + idx * lineStep;
      const rawLbl = (item.label || '').trim();
      const prefix = `${idx + 1}. ${rawLbl}${rawLbl && !/[:.?…]$/.test(rawLbl) ? ':' : ''} `;
      if (ibStyle.align === 'left') {
        ctx.textAlign = 'left';
        if (rawLbl.includes('...')) {
          ctx.fillText(`${idx + 1}. ${rawLbl}`, ix0 + 2.5 * SCALE * k, ly, ibSz.w - 5 * SCALE * k);
        } else {
          veDongCham(ctx, prefix, ix0 + 2.5 * SCALE * k, ly, ix0 + ibSz.w - 2.5 * SCALE * k);
        }
      } else {
        const ax = ibStyle.align === 'center' ? (ix0 + ibSz.w / 2) : (ix0 + ibSz.w - 2.5 * SCALE * k);
        ctx.textAlign = ibStyle.align;
        ctx.fillText(rawLbl.includes('...') ? `${idx + 1}. ${rawLbl}` : prefix, ax, ly, ibSz.w - 5 * SCALE * k);
      }
    });
    ctx.font = `bold ${Math.round(8.2 * k * infoSt.fontScale * ibStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Chữ ký thí sinh', ix0 + ibSz.w / 2, iy0 + ibSz.h - 1.5 * SCALE * k);

    if (recordMap) {
      blockHitboxes.push({ key: 'infoBox', x: ix0, y: iy0, w: ibSz.w, h: ibSz.h, resizable: true });
    }
    let col2Bottom = iy0 + ibSz.h + 2 * SCALE * k;

    if (showNoteBox) {
      const nbOff = layOffsetKhoi('noteBox');
      const nbStyle = layStyleKhoi('noteBox', 'left');
      const nbSz = layKichThuocKhoi('noteBox', col2W, 22 * SCALE * k);
      const nx0 = col2X + nbOff.dx;
      const ny0 = col2Bottom + nbOff.dy;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 0.9 * (SCALE / 5);
      ctx.strokeRect(nx0, ny0, nbSz.w, nbSz.h);

      ctx.fillStyle = accentColor;
      ctx.font = `bold italic ${Math.round(8.5 * k * nbStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Thí sinh lưu ý', nx0 + nbSz.w / 2, ny0 + 1.5 * SCALE * k);

      ctx.font = `${Math.round(7.4 * k * infoSt.fontScale * nbStyle.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
      ctx.textAlign = nbStyle.align;
      const nbTextX = nbStyle.align === 'center' ? (nx0 + nbSz.w / 2) : (nbStyle.align === 'right' ? (nx0 + nbSz.w - 2.2 * SCALE * k) : (nx0 + 2.2 * SCALE * k));
      veVanBanNgatDong(ctx, moetNoteLines, nbTextX, ny0 + 5.8 * SCALE * k * nbStyle.fontScale, nbSz.w - 4.4 * SCALE * k, 3.6 * SCALE * k * nbStyle.fontScale, ny0 + nbSz.h - 3 * SCALE * k);

      if (recordMap) {
        blockHitboxes.push({ key: 'noteBox', x: nx0, y: ny0, w: nbSz.w, h: nbSz.h, resizable: true });
      }
      col2Bottom = ny0 + nbSz.h;
    }

    curRightX = safeLeft + leftAndMidW + 6 * SCALE;
    headerHeight = Math.max(col1Bottom - topBlockY, col2Bottom - topBlockY, (showSbd || showMaDe) ? cellH * 11.2 : 24 * SCALE * k);
    customHeaderBottomY = topBlockY + headerHeight;
  } else {
    let headerTextY = offsetY + 11 * SCALE;
    if (schoolName) {
      ctx.fillStyle = schoolSt.textColor;
      ctx.font = `bold ${Math.round(12 * k * schoolSt.fontScale * (SCALE / 5))}px ${schoolSt.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(schoolName.toUpperCase(), offsetX + width / 2, headerTextY);
      headerTextY += 6.5 * SCALE * k * schoolSt.fontScale;
    } else {
      headerTextY += 3 * SCALE;
    }

    ctx.fillStyle = titleSt.textColor;
    ctx.font = `bold ${Math.round(17 * k * titleSt.fontScale * (SCALE / 5))}px ${titleSt.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(examTitle.toUpperCase(), offsetX + width / 2, headerTextY);

    topBlockY = headerTextY + 6 * SCALE * k;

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
    headerHeight = Math.max(minInfoHeight, minGridHeight);

    const ibOff = layOffsetKhoi('infoBox');
    const ibSz = layKichThuocKhoi('infoBox', infoBoxWidth, headerHeight);
    const ix0 = safeLeft + ibOff.dx;
    const iy0 = topBlockY + ibOff.dy;

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(ix0, iy0, ibSz.w, ibSz.h);

    if (infoRows.length > 0) {
      const rowH = ibSz.h / infoRows.length;
      infoRows.forEach((rowItems, rIdx) => {
        const ry = iy0 + rIdx * rowH;
        if (rIdx > 0) {
          ctx.beginPath();
          ctx.moveTo(ix0, ry);
          ctx.lineTo(ix0 + ibSz.w, ry);
          ctx.stroke();
        }
        let curX = ix0;
        rowItems.forEach((cellItem, cIdx) => {
          const cw = (cellItem.span === 'half' && rowItems.length > 1) ? ibSz.w / 2 : ibSz.w;
          if (cIdx > 0) {
            ctx.beginPath();
            ctx.moveTo(curX, ry);
            ctx.lineTo(curX, ry + rowH);
            ctx.stroke();
          }
          ctx.fillStyle = infoSt.textColor;
          ctx.font = `bold ${Math.round(9.5 * k * infoSt.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(cellItem.label, curX + 6 * k * (SCALE / 5), ry + rowH / 2);
          curX += cw;
        });
      });
    }
    if (recordMap) {
      blockHitboxes.push({ key: 'infoBox', x: ix0, y: iy0, w: ibSz.w, h: ibSz.h, resizable: true });
    }
    curRightX = safeLeft + infoBoxWidth + 7 * SCALE;
    customHeaderBottomY = Math.max(topBlockY + headerHeight, iy0 + ibSz.h);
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
    sections: [],
    designState: {
      paperSize: document.getElementById('paperSize').value,
      layoutPreset: document.getElementById('layoutPreset')?.value || 'basic',
      headerAccentColor: document.getElementById('headerAccentColor')?.value || '#111827',
      governingBody: document.getElementById('governingBody')?.value || '',
      moetSubject: document.getElementById('moetSubject')?.value || '',
      moetDate: document.getElementById('moetDate')?.value || '',
      showCbctBox: document.getElementById('showCbctBox')?.checked !== false,
      showFillGuideBox: document.getElementById('showFillGuideBox')?.checked !== false,
      showNoteBox: document.getElementById('showNoteBox')?.checked !== false,
      moetNoteLines: document.getElementById('moetNoteLines')?.value || '',
      schoolName: document.getElementById('schoolName').value,
      examTitle: document.getElementById('examTitle').value,
      generalNote: document.getElementById('generalNote')?.value || '',
      showSbd: showSbd,
      showMaDe: showMaDe,
      showScoreBox: showScoreBox,
      enablePhach: enablePhach,
      bubbleScale: document.getElementById('designBubbleScale')?.value || '1',
      danhSachThongTin: JSON.parse(JSON.stringify(danhSachThongTin)),
      danhSachPhan: JSON.parse(JSON.stringify(danhSachPhan)),
      componentStyles: JSON.parse(JSON.stringify(componentStyles)),
      blockOffsets: JSON.parse(JSON.stringify(blockOffsets)),
      blockSizes: JSON.parse(JSON.stringify(blockSizes)),
      blockStyleOverrides: JSON.parse(JSON.stringify(blockStyleOverrides))
    }
  } : null;

  if (showSbd) {
    const sbdOff = layOffsetKhoi('sbd');
    const sbdX = curRightX + sbdOff.dx;
    const sbdY = topBlockY + sbdOff.dy;
    const sbdSt = layStyleThanhPhan('sbdMade');
    ctx.fillStyle = sbdSt.textColor;
    ctx.font = `bold ${Math.round(10.5 * k * sbdSt.fontScale * (SCALE / 5))}px ${sbdSt.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('SỐ BÁO DANH', sbdX + cellW * 2.5, sbdY - 3 * (SCALE / 5));
    if (recordMap) {
      blockHitboxes.push({
        key: 'sbd',
        x: sbdX - cellW / 2,
        y: sbdY - 5 * SCALE,
        w: 6 * cellW,
        h: cellH * 11.2
      });
    }

    for (let row = 0; row < 10; row++) {
      const cy = sbdY + cellH * 1.55 + row * cellH;
      ctx.fillStyle = sbdSt.textColor;
      ctx.font = `bold ${Math.round(8.5 * k * sbdSt.fontScale * (SCALE / 5))}px ${sbdSt.fontFamily}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.toString(), sbdX - cellW * 0.62, cy);
      if (!showMaDe) {
        ctx.textAlign = 'left';
        ctx.fillText(row.toString(), sbdX + 5.62 * cellW, cy);
      }
    }

    for (let col = 0; col < 6; col++) {
      const cx = sbdX + col * cellW;
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 0.8 * (SCALE / 5);
      ctx.strokeRect(cx - cellW / 2, sbdY, cellW, cellH);
      const colBubbles = [];
      for (let row = 0; row < 10; row++) {
        const cy = sbdY + cellH * 1.55 + row * cellH;
        veOTron(cx, cy, r * 0.88, '');
        if (recordMap && anchorRect) {
          colBubbles.push({ value: row.toString(), ...chuanHoaToaDo(cx, cy, r * 0.88, anchorRect) });
        }
      }
      if (recordMap && anchorRect) mapData.sbd.push(colBubbles);
    }
    const sbdAnchors = veMocCucBo(
      sbdX - cellW * 1.05,
      sbdY - 1.5 * SCALE * k,
      sbdX + (showMaDe ? 5.72 : 6.05) * cellW,
      sbdY + cellH * 10.9,
      anchorRect,
      recordMap,
      k
    );
    if (recordMap && sbdAnchors) mapData.sbdAnchors = sbdAnchors;
    curRightX += 6.6 * cellW;
  }

  if (showMaDe) {
    const madeOff = layOffsetKhoi('made');
    const madeX = curRightX + madeOff.dx;
    const madeY = topBlockY + madeOff.dy;
    const mdSt = layStyleThanhPhan('sbdMade');
    ctx.fillStyle = mdSt.textColor;
    ctx.font = `bold ${Math.round(10.5 * k * mdSt.fontScale * (SCALE / 5))}px ${mdSt.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('MÃ ĐỀ', madeX + cellW, madeY - 3 * (SCALE / 5));
    if (recordMap) {
      blockHitboxes.push({
        key: 'made',
        x: madeX - cellW / 2,
        y: madeY - 5 * SCALE,
        w: 3 * cellW,
        h: cellH * 11.2
      });
    }

    for (let row = 0; row < 10; row++) {
      const cy = madeY + cellH * 1.55 + row * cellH;
      ctx.fillStyle = mdSt.textColor;
      ctx.font = `bold ${Math.round(8.5 * k * mdSt.fontScale * (SCALE / 5))}px ${mdSt.fontFamily}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.toString(), madeX + 2.62 * cellW, cy);
      if (!showSbd) {
        ctx.textAlign = 'right';
        ctx.fillText(row.toString(), madeX - cellW * 0.62, cy);
      }
    }

    for (let col = 0; col < 3; col++) {
      const cx = madeX + col * cellW;
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 0.8 * (SCALE / 5);
      ctx.strokeRect(cx - cellW / 2, madeY, cellW, cellH);
      const colBubbles = [];
      for (let row = 0; row < 10; row++) {
        const cy = madeY + cellH * 1.55 + row * cellH;
        veOTron(cx, cy, r * 0.88, '');
        if (recordMap && anchorRect) {
          colBubbles.push({ value: row.toString(), ...chuanHoaToaDo(cx, cy, r * 0.88, anchorRect) });
        }
      }
      if (recordMap && anchorRect) mapData.maDe.push(colBubbles);
    }
    const maDeAnchors = veMocCucBo(
      madeX - (showSbd ? 0.72 : 1.05) * cellW,
      madeY - 1.5 * SCALE * k,
      madeX + 3.05 * cellW,
      madeY + cellH * 10.9,
      anchorRect,
      recordMap,
      k
    );
    if (recordMap && maDeAnchors) mapData.maDeAnchors = maDeAnchors;
    curRightX += 3 * cellW + 4 * SCALE;
  }

  if (showScoreBox) {
    const scoreW = 25 * SCALE * k;
    const scoreBoxX = safeRight - scoreW;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1 * (SCALE / 5);
    ctx.strokeRect(scoreBoxX, topBlockY, scoreW, headerHeight);

    const midY = topBlockY + headerHeight * 0.42;
    ctx.beginPath();
    ctx.moveTo(scoreBoxX, midY);
    ctx.lineTo(scoreBoxX + scoreW, midY);
    ctx.stroke();

    const infoSt = layStyleThanhPhan('info');
    ctx.fillStyle = infoSt.textColor;
    ctx.font = `bold ${Math.round(11 * k * infoSt.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('ĐIỂM SỐ', scoreBoxX + scoreW / 2, topBlockY + 5 * k * (SCALE / 5));
    ctx.fillText('CHỮ KÝ GK', scoreBoxX + scoreW / 2, midY + 5 * k * (SCALE / 5));
  }

  let currentY = (customHeaderBottomY || (topBlockY + headerHeight)) + 7 * SCALE * k;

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

  const generalNoteEl = document.getElementById('generalNote');
  const generalNoteText = generalNoteEl ? generalNoteEl.value.trim() : '';
  if (generalNoteText) {
    const infoSt = layStyleThanhPhan('info');
    ctx.fillStyle = infoSt.textColor;
    ctx.font = `italic ${Math.round(9.5 * k * infoSt.fontScale * (SCALE / 5))}px ${infoSt.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(generalNoteText, safeLeft, currentY);
    currentY += 5.5 * SCALE * k;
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

    const secTitleSt = layStyleThanhPhan('section');
    ctx.fillStyle = secTitleSt.textColor;
    ctx.font = `bold ${Math.round(13.5 * k * secTitleSt.fontScale * (SCALE / 5))}px ${secTitleSt.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(phan.title, safeLeft, currentY);

    if (phan.type === 'ESSAY') {
      ctx.font = `${Math.round(12 * k * secTitleSt.fontScale * (SCALE / 5))}px ${secTitleSt.fontFamily}`;
      ctx.textAlign = 'right';
      ctx.fillText('Điểm tự luận: ................', safeRight, currentY);
    }

    if (phan.note && phan.note.trim()) {
      currentY += 4.2 * SCALE * k;
      ctx.fillStyle = secTitleSt.textColor;
      ctx.font = `italic ${Math.round(9.5 * k * secTitleSt.fontScale * (SCALE / 5))}px ${secTitleSt.fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(phan.note.trim(), safeLeft, currentY);
    }

    currentY += 5 * SCALE * k;

    if (phan.type === 'MCQ') {
      const choices = ['A', 'B', 'C', 'D'];
      const numCols = 4;
      const colW = safeWidth / numCols;
      const rowsPerCol = Math.ceil(phan.count / numCols);
      const activeCols = Math.ceil(phan.count / rowsPerCol);
      const rowStepY = cellH * 1.12;
      const secSt = layStyleThanhPhan('section');

      // Hàng chữ cái A B C D ở đầu từng cột
      const headerY = currentY + 1.8 * SCALE * k;
      ctx.fillStyle = secSt.textColor;
      ctx.font = `bold ${Math.round(11.5 * k * secSt.fontScale * (SCALE / 5))}px ${secSt.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let cCol = 0; cCol < activeCols; cCol++) {
        const colBaseX = safeLeft + cCol * colW;
        choices.forEach((ch, cIdx) => {
          const cx = colBaseX + 9.2 * SCALE * k + cIdx * (cellW * 1.05);
          ctx.fillText(ch, cx, headerY);
        });
      }

      const mcqStartY = currentY + cellH * 0.85;
      for (let i = 0; i < phan.count; i++) {
        const colIdx = Math.floor(i / rowsPerCol);
        const rowIdx = i % rowsPerCol;
        const baseX = safeLeft + colIdx * colW;
        const cy = mcqStartY + rowIdx * rowStepY + r;

        ctx.fillStyle = secSt.textColor;
        ctx.font = `bold ${Math.round(12 * k * secSt.fontScale * (SCALE / 5))}px ${secSt.fontFamily}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${i + 1}.`, baseX + 5.5 * SCALE * k, cy);

        const qBubbles = [];
        choices.forEach((ch, cIdx) => {
          const cx = baseX + 9.2 * SCALE * k + cIdx * (cellW * 1.05);
          veOTron(cx, cy, r, '');
          if (recordMap) {
            qBubbles.push({ option: ch, ...chuanHoaToaDo(cx, cy, r, anchorRect) });
          }
        });
        if (recordMap) secRecord.questions.push({ qNum: i + 1, bubbles: qBubbles });
      }
      const mcqAnchors = veMocCucBo(
        safeLeft - 2.5 * SCALE * k,
        mcqStartY - 1.5 * SCALE * k,
        safeRight + 2 * SCALE * k,
        mcqStartY + rowsPerCol * rowStepY,
        anchorRect,
        recordMap,
        k
      );
      if (recordMap && mcqAnchors) secRecord.anchors = mcqAnchors;
      currentY = mcqStartY + rowsPerCol * rowStepY + 8 * SCALE * k;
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

        const secStTf = layStyleThanhPhan('section');
        ctx.fillStyle = secStTf.textColor;
        ctx.font = `bold ${Math.round(10.5 * k * secStTf.fontScale * (SCALE / 5))}px ${secStTf.fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`Câu ${i + 1}`, bx + 3 * SCALE * k, by + 1.5 * SCALE * k);

        ctx.textAlign = 'center';
        const xDungHead = bx + 11 * SCALE * k;
        const xSaiHead = bx + 11 * SCALE * k + cellW * 1.15;
        ctx.fillText('Đ', xDungHead, by + 1.5 * SCALE * k);
        ctx.fillText('S', xSaiHead, by + 1.5 * SCALE * k);

        const subItemsData = [];
        subLabels.forEach((lbl, sIdx) => {
          const cy = by + (sIdx + 1.45) * rowStepY;
          ctx.font = `${Math.round(11 * k * secStTf.fontScale * (SCALE / 5))}px ${secStTf.fontFamily}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, bx + 3 * SCALE * k, cy);

          const xDung = xDungHead;
          const xSai = xSaiHead;
          veOTron(xDung, cy, r * 0.92, '');
          veOTron(xSai, cy, r * 0.92, '');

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
      const tfAnchors = veMocCucBo(
        safeLeft - 2.5 * SCALE * k,
        currentY - 1.5 * SCALE * k,
        safeRight + 2 * SCALE * k,
        currentY + totalBlockRows * blockH,
        anchorRect,
        recordMap,
        k
      );
      if (recordMap && tfAnchors) secRecord.anchors = tfAnchors;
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

        const secStSa = layStyleThanhPhan('section');
        ctx.fillStyle = secStSa.textColor;
        ctx.font = `bold ${Math.round(10.5 * k * secStSa.fontScale * (SCALE / 5))}px ${secStSa.fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`Câu ${i + 1}`, bx + 2 * (SCALE / 5), by);

        const boxTopY = by + 4.5 * SCALE * k;
        const colsData = [];

        chars.forEach((ch, rIdx) => {
          const cy = boxTopY + subCellH * 1.55 + rIdx * subCellH;
          ctx.fillStyle = secStSa.textColor;
          ctx.font = `bold ${Math.round(8 * k * (SCALE / 5))}px ${secStSa.fontFamily}`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(ch, bx + subCellW * 0.42, cy);
        });

        for (let c = 0; c < 4; c++) {
          const cx = bx + subCellW * 1.05 + c * subCellW;
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 1 * (SCALE / 5);
          ctx.strokeRect(cx - subCellW / 2, boxTopY, subCellW, subCellH * 0.95);

          const charBubbles = [];
          chars.forEach((ch, rIdx) => {
            const cy = boxTopY + subCellH * 1.55 + rIdx * subCellH;
            veOTron(cx, cy, subR, '');
            if (recordMap) {
              charBubbles.push({ value: ch, ...chuanHoaToaDo(cx, cy, subR, anchorRect) });
            }
          });
          if (recordMap) colsData.push(charBubbles);
        }
        if (recordMap) secRecord.questions.push({ qNum: i + 1, columns: colsData });
      }
      const totalBlockRows = Math.ceil(phan.count / numCols);
      const tfAnchors = veMocCucBo(
        safeLeft - 2.5 * SCALE * k,
        currentY - 1.5 * SCALE * k,
        safeRight + 2 * SCALE * k,
        currentY + totalBlockRows * blockH,
        anchorRect,
        recordMap,
        k
      );
      if (recordMap && tfAnchors) secRecord.anchors = tfAnchors;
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

function veKhungChonKhoi() {
  if (!selectedBlockKey || !blockHitboxes) return;
  const box = blockHitboxes.find(b => b.key === selectedBlockKey);
  if (!box) return;

  ctx.save();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1.6 * (SCALE / 5);
  ctx.setLineDash([5 * (SCALE / 5), 4 * (SCALE / 5)]);
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.setLineDash([]);

  if (box.resizable) {
    const hs = 4.2 * SCALE;
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(box.x + box.w - hs / 2, box.y + box.h - hs / 2, hs, hs);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2 * (SCALE / 5);
    ctx.strokeRect(box.x + box.w - hs / 2, box.y + box.h - hs / 2, hs, hs);
  }
  ctx.restore();
}

function vePhieuMau(forExport = false) {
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

  if (!forExport) {
    veKhungChonKhoi();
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
  vePhieuMau(true);
  const imgData = canvas.toDataURL('image/png', 1.0);
  vePhieuMau(false);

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

async function napMauPhieuTuJSON(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || (!data.designState && !Array.isArray(data.sections))) {
      alert('Tệp JSON không đúng định dạng mẫu phiếu của ứng dụng!');
      return;
    }

    const setVal = (id, val) => { const el = document.getElementById(id); if (el && val !== undefined) el.value = val; };
    const setChk = (id, val) => { const el = document.getElementById(id); if (el && val !== undefined) el.checked = Boolean(val); };

    if (data.designState) {
      const ds = data.designState;
      setVal('paperSize', ds.paperSize);
      setVal('layoutPreset', ds.layoutPreset || 'basic');
      const extraBox = document.getElementById('moetExtraControls');
      if (extraBox) extraBox.style.display = (ds.layoutPreset === 'moet') ? 'block' : 'none';

      setVal('headerAccentColor', ds.headerAccentColor);
      setVal('governingBody', ds.governingBody);
      setVal('moetSubject', ds.moetSubject);
      setVal('moetDate', ds.moetDate);
      setChk('showCbctBox', ds.showCbctBox);
      setChk('showFillGuideBox', ds.showFillGuideBox);
      setChk('showNoteBox', ds.showNoteBox);
      setVal('moetNoteLines', ds.moetNoteLines);
      setVal('schoolName', ds.schoolName);
      setVal('examTitle', ds.examTitle);
      setVal('generalNote', ds.generalNote);
      setChk('showSbd', ds.showSbd);
      setChk('showMaDe', ds.showMaDe);
      setChk('showScoreBox', ds.showScoreBox);
      setChk('enablePhach', ds.enablePhach);
      setVal('designBubbleScale', ds.bubbleScale);

      if (Array.isArray(ds.danhSachThongTin)) danhSachThongTin = ds.danhSachThongTin;
      if (Array.isArray(ds.danhSachPhan)) danhSachPhan = ds.danhSachPhan;
      if (ds.componentStyles) componentStyles = Object.assign({}, componentStyles, ds.componentStyles);
      blockOffsets = ds.blockOffsets || {};
      blockSizes = ds.blockSizes || {};
      blockStyleOverrides = ds.blockStyleOverrides || {};
    } else {
      // Tương thích với tệp _ToaDo.json phiên bản cũ chưa có designState
      setVal('paperSize', data.paperSize || 'A4');
      setVal('layoutPreset', 'basic');
      const extraBox = document.getElementById('moetExtraControls');
      if (extraBox) extraBox.style.display = 'none';
      setVal('schoolName', data.schoolName || '');
      setVal('examTitle', data.examTitle || 'PHIẾU TRẢ LỜI KIỂM TRA');
      setChk('enablePhach', data.hasPhach);
      setChk('showSbd', Array.isArray(data.sbd) && data.sbd.length > 0);
      setChk('showMaDe', Array.isArray(data.maDe) && data.maDe.length > 0);
      if (Array.isArray(data.sections) && data.sections.length > 0) {
        danhSachPhan = data.sections.map((s, idx) => ({
          id: Date.now() + idx,
          type: s.type || 'MCQ',
          title: s.title || `PHẦN ${idx + 1}`,
          count: Number(s.count) || 10
        }));
      }
      blockOffsets = {};
      blockSizes = {};
      blockStyleOverrides = {};
    }

    selectedBlockKey = null;
    capNhatThanhKhoiDangChon();
    chonThanhPhanThietKe();
    renderDanhSachThongTin();
    renderDanhSachPhan();
    alert('Đã nạp lại mẫu phiếu từ tệp JSON thành công!');
  } catch (err) {
    alert('Lỗi khi đọc tệp JSON mẫu phiếu: ' + err.message);
  }
}

// Kéo thả & Kéo giãn kích thước các khối trên phiếu xem trước
if (canvas) {
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', (e) => {
    if (!blockHitboxes || blockHitboxes.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);

    // Ưu tiên kiểm tra tay nắm resize ở góc dưới-phải của khối đang chọn
    if (selectedBlockKey) {
      const selBox = blockHitboxes.find(b => b.key === selectedBlockKey && b.resizable);
      if (selBox) {
        const hx = selBox.x + selBox.w;
        const hy = selBox.y + selBox.h;
        if (Math.hypot(cx - hx, cy - hy) <= 6 * SCALE) {
          const curSz = blockSizes[selBox.key] || { dw: 0, dh: 0 };
          activeDragState = {
            mode: 'resize',
            key: selBox.key,
            startX: cx,
            startY: cy,
            origDw: curSz.dw,
            origDh: curSz.dh
          };
          canvas.style.cursor = 'nwse-resize';
          canvas.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    let hitBox = null;
    for (let i = blockHitboxes.length - 1; i >= 0; i--) {
      const box = blockHitboxes[i];
      if (cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h) {
        hitBox = box;
        break;
      }
    }

    if (hitBox) {
      selectedBlockKey = hitBox.key;
      const curOff = blockOffsets[hitBox.key] || { dx: 0, dy: 0 };
      activeDragState = {
        mode: 'move',
        key: hitBox.key,
        startX: cx,
        startY: cy,
        origDx: curOff.dx,
        origDy: curOff.dy
      };
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
      capNhatThanhKhoiDangChon();
      vePhieuMau();
    } else if (selectedBlockKey) {
      selectedBlockKey = null;
      capNhatThanhKhoiDangChon();
      vePhieuMau();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!activeDragState) return;
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);

    const deltaXMm = Math.round((cx - activeDragState.startX) / SCALE);
    const deltaYMm = Math.round((cy - activeDragState.startY) / SCALE);

    if (activeDragState.mode === 'resize') {
      blockSizes[activeDragState.key] = {
        dw: activeDragState.origDw + deltaXMm,
        dh: activeDragState.origDh + deltaYMm
      };
    } else {
      blockOffsets[activeDragState.key] = {
        dx: activeDragState.origDx + deltaXMm,
        dy: activeDragState.origDy + deltaYMm
      };
    }
    capNhatThanhKhoiDangChon();
    vePhieuMau();
  });

  const endDrag = () => {
    if (!activeDragState) return;
    activeDragState = null;
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
}

