// PHẦN 4: NHẬN DIỆN Ô TÔ OMR, CHẤM LẺ & CHẤM HÀNG LOẠT PDF / NHIỀU ẢNH
// =========================================================================
let cameraStream = null;
let isBatchStopped = false;
let batchHistoryRecords = [];

async function napDanhSachKyThiChoTabQuet() {
  const select = document.getElementById('scanExamSelect');
  const exams = await layTatCaKyThiTuDB();
  select.innerHTML = '';

  if (exams.length === 0) {
    select.innerHTML = '<option value="">-- Chưa có kỳ thi nào (Dùng mẫu ở Tab 1) --</option>';
    capNhatDanhSachMaDeTabQuet(null);
    return;
  }

  exams.sort((a, b) => b.id.localeCompare(a.id));
  exams.forEach(exam => {
    const opt = document.createElement('option');
    opt.value = exam.id;
    opt.textContent = `${exam.name} (Khổ ${exam.template.paperSize})`;
    select.appendChild(opt);
  });

  select.onchange = () => capNhatDanhSachMaDeTabQuet(select.value);
  capNhatDanhSachMaDeTabQuet(select.value);
}

async function capNhatDanhSachMaDeTabQuet(examId) {
  const maDeSelect = document.getElementById('manualMaDeOverride');
  maDeSelect.innerHTML = '<option value="AUTO">Tự động đọc trên phiếu</option>';

  if (!examId) return;
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam || !exam.answerKeys) return;

  Object.keys(exam.answerKeys).forEach(code => {
    const opt = document.createElement('option');
    opt.value = code;
    const assignedGrades = (typeof layKhoiCuaMaDe === 'function') ? layKhoiCuaMaDe(exam, code) : [];
    const gradeText = assignedGrades.length > 0 ? ` (${assignedGrades.join(', ')})` : '';
    opt.textContent = `Cố định Mã đề ${code}${gradeText}`;
    maDeSelect.appendChild(opt);
  });
}

let camAutoTimer = null;
let camStableHits = 0;
let lastCamCorners = null;
let isCamPopupOpen = false;
let isCamGrading = false;
const camDetectCanvas = document.createElement('canvas');

let camGuideScale = (() => {
  try {
    const saved = parseInt(localStorage.getItem('camGuideScale'), 10);
    return (!isNaN(saved) && saved >= 55 && saved <= 96) ? saved : 84;
  } catch (e) {
    return 84;
  }
})();

function capNhatKichThuocKhungCamera(val) {
  const num = parseInt(val, 10);
  if (isNaN(num)) return;
  camGuideScale = Math.min(96, Math.max(55, num));
  try {
    localStorage.setItem('camGuideScale', String(camGuideScale));
  } catch (e) {}

  const frame = document.getElementById('camGuideFrame');
  if (frame) {
    frame.style.width = `min(${camGuideScale}vw, 620px)`;
    frame.style.height = `min(${Math.round(camGuideScale * 0.85)}vh, 760px)`;
  }
  const slider = document.getElementById('camGuideSizeSlider');
  if (slider) slider.value = String(camGuideScale);
  const label = document.getElementById('camGuideSizeVal');
  if (label) label.textContent = `${camGuideScale}%`;
}

function dungVongLapNhanDienCamera() {
  if (camAutoTimer) {
    clearInterval(camAutoTimer);
    camAutoTimer = null;
  }
  camStableHits = 0;
  lastCamCorners = null;
}

function kiemTra4GocTrongKhung(canvas) {
  if (!isCvReady || typeof cv === 'undefined') return false;
  let src = null, gray = null, blurred = null, thresh = null, contours = null, hierarchy = null;
  try {
    src = cv.imread(canvas);
    gray = new cv.Mat();
    blurred = new cv.Mat();
    thresh = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.adaptiveThreshold(blurred, thresh, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 41, 15);

    contours = new cv.MatVector();
    hierarchy = new cv.Mat();
    cv.findContours(thresh, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    const imgArea = src.rows * src.cols;
    const candidates = [];
    for (let i = 0; i < contours.size(); ++i) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);
      if (area > imgArea * 0.00015 && area < imgArea * 0.035) {
        const rotatedRect = cv.minAreaRect(cnt);
        const w = rotatedRect.size.width;
        const h = rotatedRect.size.height;
        if (w > 0 && h > 0) {
          const aspectRatio = Math.max(w, h) / Math.min(w, h);
          const extent = area / (w * h);
          if (aspectRatio <= 1.38 && extent >= 0.72) {
            candidates.push({ x: rotatedRect.center.x, y: rotatedRect.center.y });
          }
        }
      }
      cnt.delete();
    }

    if (candidates.length < 4) return false;
    let tl = candidates[0], tr = candidates[0], bl = candidates[0], br = candidates[0];
    candidates.forEach(pt => {
      if (pt.x + pt.y < tl.x + tl.y) tl = pt;
      if (pt.x - pt.y > tr.x - tr.y) tr = pt;
      if (pt.y - pt.x > bl.y - bl.x) bl = pt;
      if (pt.x + pt.y > br.x + br.y) br = pt;
    });

    const uniquePts = new Set([
      `${Math.round(tl.x)},${Math.round(tl.y)}`,
      `${Math.round(tr.x)},${Math.round(tr.y)}`,
      `${Math.round(bl.x)},${Math.round(bl.y)}`,
      `${Math.round(br.x)},${Math.round(br.y)}`
    ]);
    if (uniquePts.size !== 4) return null;

    const W = src.cols;
    const H = src.rows;
    const inQuadrants =
      tl.x < W * 0.48 && tl.y < H * 0.48 &&
      tr.x > W * 0.52 && tr.y < H * 0.48 &&
      bl.x < W * 0.48 && bl.y > H * 0.52 &&
      br.x > W * 0.52 && br.y > H * 0.52;

    const bigEnough = (tr.x - tl.x) > W * 0.20 && (bl.y - tl.y) > H * 0.20;
    if (!inQuadrants || !bigEnough) return null;

    return { tl, tr, bl, br };
  } catch (e) {
    return null;
  } finally {
    if (src) src.delete();
    if (gray) gray.delete();
    if (blurred) blurred.delete();
    if (thresh) thresh.delete();
    if (contours) contours.delete();
    if (hierarchy) hierarchy.delete();
  }
}

function batDauVongLapNhanDienCamera() {
  dungVongLapNhanDienCamera();
  camAutoTimer = setInterval(() => {
    if (!cameraStream || isCamPopupOpen || isCamGrading) return;
    const autoChk = document.getElementById('camAutoCaptureCheckbox');
    if (autoChk && !autoChk.checked) return;

    const video = document.getElementById('cameraVideo');
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const targetW = 400;
    const targetH = Math.round(video.videoHeight * (targetW / video.videoWidth));
    camDetectCanvas.width = targetW;
    camDetectCanvas.height = targetH;
    camDetectCanvas.getContext('2d').drawImage(video, 0, 0, targetW, targetH);

    const corners = kiemTra4GocTrongKhung(camDetectCanvas);
    const guideFrame = document.getElementById('camGuideFrame');
    const statusPill = document.getElementById('camAutoStatus');

    if (corners) {
      let isSteady = true;
      if (lastCamCorners) {
        const maxShift = Math.max(
          Math.hypot(corners.tl.x - lastCamCorners.tl.x, corners.tl.y - lastCamCorners.tl.y),
          Math.hypot(corners.tr.x - lastCamCorners.tr.x, corners.tr.y - lastCamCorners.tr.y),
          Math.hypot(corners.bl.x - lastCamCorners.bl.x, corners.bl.y - lastCamCorners.bl.y),
          Math.hypot(corners.br.x - lastCamCorners.br.x, corners.br.y - lastCamCorners.br.y)
        );
        if (maxShift > 10) isSteady = false;
      }
      lastCamCorners = corners;
      camStableHits = isSteady ? (camStableHits + 1) : 1;

      if (guideFrame) guideFrame.classList.add('aligned');
      if (statusPill) {
        statusPill.classList.add('aligned');
        statusPill.textContent = `Đã khớp 4 góc (${camStableHits}/2) — Giữ yên để tự động chấm...`;
      }
      if (camStableHits >= 2) {
        camStableHits = 0;
        lastCamCorners = null;
        chupAnhTuCamera();
      }
    } else {
      camStableHits = 0;
      lastCamCorners = null;
      if (guideFrame) guideFrame.classList.remove('aligned');
      if (statusPill) {
        statusPill.classList.remove('aligned');
        statusPill.textContent = 'Căn 4 dấu đen vào 4 khung góc để tự động chấm';
      }
    }
  }, 220);
}

async function batTatCamera() {
  const btn = document.getElementById('btnToggleCamera');
  const box = document.getElementById('cameraBox');
  const video = document.getElementById('cameraVideo');
  const popup = document.getElementById('camResultPopup');

  if (cameraStream) {
    dungVongLapNhanDienCamera();
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
    isCamPopupOpen = false;
    if (popup) popup.style.display = 'none';
    box.classList.remove('fullscreen-cam');
    box.style.display = 'none';
    btn.textContent = 'Mở Camera quét phiếu';
    btn.classList.remove('stop');
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    video.srcObject = cameraStream;
    isCamPopupOpen = false;
    if (popup) popup.style.display = 'none';
    box.classList.add('fullscreen-cam');
    box.style.display = 'flex';
    btn.textContent = 'Tắt Camera';
    btn.classList.add('stop');
    capNhatKichThuocKhungCamera(camGuideScale);
    batDauVongLapNhanDienCamera();
  } catch (err) {
    alert('Không mở được Camera trên thiết bị này: ' + err.message);
  }
}

async function chupAnhTuCamera() {
  if (isCamGrading) return;
  const video = document.getElementById('cameraVideo');
  if (!video.videoWidth) return;

  isCamGrading = true;
  try {
    const inputCanvas = document.getElementById('inputImageCanvas');
    const maxDim = 1280;
    let cw = video.videoWidth;
    let ch = video.videoHeight;
    if (cw > maxDim || ch > maxDim) {
      if (cw > ch) {
        ch = Math.round(ch * maxDim / cw);
        cw = maxDim;
      } else {
        cw = Math.round(cw * maxDim / ch);
        ch = maxDim;
      }
    }
    inputCanvas.width = cw;
    inputCanvas.height = ch;
    const inCtx = inputCanvas.getContext('2d');
    inCtx.drawImage(video, 0, 0, cw, ch);

    await xuLyVaChamPhieu(inputCanvas, { fromCameraPopup: true });
  } finally {
    isCamGrading = false;
  }
}

function hienThiPopupKetQuaCamera(resData, warpedDataUrl) {
  const popup = document.getElementById('camResultPopup');
  if (!popup) return;
  const counts = resData.summaryCounts || { correct: 0, wrong: 0, error: 0, empty: 0 };
  const lists = resData.summaryLists || { correct: [], wrong: [], error: [], empty: [] };

  document.getElementById('camPopupMeta').textContent = `SBD: ${resData.sbd} - ${resData.fullName} | Mã đề: ${resData.maDe}`;
  document.getElementById('camPopupScore').textContent = `${resData.score.toFixed(2)} / ${resData.maxScore.toFixed(2)} đ`;
  document.getElementById('camStatCorrect').textContent = String(counts.correct);
  document.getElementById('camStatWrong').textContent = String(counts.wrong);
  document.getElementById('camStatError').textContent = String(counts.error);
  document.getElementById('camStatEmpty').textContent = String(counts.empty);

  const setListText = (id, arr) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = (arr && arr.length > 0) ? `Câu: ${arr.join(', ')}` : '';
  };
  setListText('camListCorrect', lists.correct);
  setListText('camListWrong', lists.wrong);
  setListText('camListError', lists.error);
  setListText('camListEmpty', lists.empty);

  const warnEl = document.getElementById('camPopupWarning');
  if (warnEl) {
    if (resData.maDeWarning) {
      warnEl.textContent = resData.maDeWarning;
      warnEl.style.display = 'block';
    } else {
      warnEl.textContent = '';
      warnEl.style.display = 'none';
    }
  }

  const previewImg = document.getElementById('camPopupPreviewImg');
  if (previewImg) {
    if (warpedDataUrl) {
      previewImg.src = warpedDataUrl;
      previewImg.style.display = 'block';
    } else {
      previewImg.style.display = 'none';
    }
  }

  isCamPopupOpen = true;
  popup.style.display = 'flex';
}

function tiepTucQuetCamera() {
  const popup = document.getElementById('camResultPopup');
  if (popup) popup.style.display = 'none';
  isCamPopupOpen = false;
  camStableHits = 0;
}

function dongCameraXemChiTiet() {
  if (cameraStream) {
    batTatCamera();
  }
}

function xuLyAnhTaiLen(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const inputCanvas = document.getElementById('inputImageCanvas');
      const maxDim = 1600;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round(h * maxDim / w);
          w = maxDim;
        } else {
          w = Math.round(w * maxDim / h);
          h = maxDim;
        }
      }
      inputCanvas.width = w;
      inputCanvas.height = h;
      const inCtx = inputCanvas.getContext('2d');
      inCtx.drawImage(img, 0, 0, w, h);

      xuLyVaChamPhieu(inputCanvas);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function dungAnhPhieuTuTemplate(template) {
  const tempSheet = document.createElement('canvas');
  const paperSize = template.paperSize || 'A4';
  const wMm = paperSize === 'A5' ? 148 : (paperSize === 'A4_2A5' ? 148.5 : 210);
  const hMm = paperSize === 'A4' ? 297 : 210;

  tempSheet.width = wMm * SCALE;
  tempSheet.height = hMm * SCALE;
  const tCtx = tempSheet.getContext('2d');

  tCtx.fillStyle = '#ffffff';
  tCtx.fillRect(0, 0, tempSheet.width, tempSheet.height);

  const margin = 8 * SCALE;
  const markerSize = 6 * SCALE;
  const half = markerSize / 2;

  const anchorW = (tempSheet.width - margin - markerSize + half) - (margin + half);
  const anchorH = Math.round(anchorW * (template.aspectRatio || 1.414));
  const blY = tempSheet.height - margin - markerSize;
  const anchorTop = (blY + half) - anchorH;
  const anchorLeft = margin + half;

  tCtx.fillStyle = '#000000';
  tCtx.fillRect(anchorLeft - half, anchorTop - half, markerSize, markerSize);
  tCtx.fillRect(anchorLeft + anchorW - half, anchorTop - half, markerSize, markerSize);
  tCtx.fillRect(anchorLeft - half, anchorTop + anchorH - half, markerSize, markerSize);
  tCtx.fillRect(anchorLeft + anchorW - half, anchorTop + anchorH - half, markerSize, markerSize);

  tCtx.fillStyle = '#000000';
  tCtx.font = 'bold 16px Arial';
  tCtx.textAlign = 'center';
  tCtx.fillText((template.examTitle || 'PHIẾU TRẢ LỜI KIỂM TRA').toUpperCase(), tempSheet.width / 2, 16 * SCALE);

  function toPx(nx, ny, nr) {
    return {
      x: anchorLeft + nx * anchorW,
      y: anchorTop + ny * anchorH,
      r: nr * anchorW
    };
  }

  if (template.sbd) {
    template.sbd.forEach(col => col.forEach(b => {
      const p = toPx(b.nx, b.ny, b.nr);
      veOTron(p.x, p.y, p.r, b.value, tCtx);
    }));
  }
  if (template.maDe) {
    template.maDe.forEach(col => col.forEach(b => {
      const p = toPx(b.nx, b.ny, b.nr);
      veOTron(p.x, p.y, p.r, b.value, tCtx);
    }));
  }
  (template.sections || []).forEach(sec => {
    tCtx.fillStyle = '#000000';
    tCtx.font = 'bold 13px Arial';
    tCtx.textAlign = 'left';

    if (sec.type === 'MCQ' && sec.questions.length > 0) {
      const first = toPx(sec.questions[0].bubbles[0].nx, sec.questions[0].bubbles[0].ny, sec.questions[0].bubbles[0].nr);
      tCtx.fillText(sec.title, 16 * SCALE, first.y - 18);
      sec.questions.forEach(q => {
        q.bubbles.forEach(b => {
          const p = toPx(b.nx, b.ny, b.nr);
          veOTron(p.x, p.y, p.r, b.option, tCtx);
        });
      });
    } else if (sec.type === 'TF' && sec.questions.length > 0) {
      const first = toPx(sec.questions[0].subQuestions[0].bubbles[0].nx, sec.questions[0].subQuestions[0].bubbles[0].ny, sec.questions[0].subQuestions[0].bubbles[0].nr);
      tCtx.fillText(sec.title, 16 * SCALE, first.y - 28);
      sec.questions.forEach(q => {
        q.subQuestions.forEach(sq => {
          sq.bubbles.forEach(b => {
            const p = toPx(b.nx, b.ny, b.nr);
            veOTron(p.x, p.y, p.r, b.option === 'D' ? 'Đ' : 'S', tCtx);
          });
        });
      });
    } else if (sec.type === 'SA' && sec.questions.length > 0) {
      const first = toPx(sec.questions[0].columns[0][0].nx, sec.questions[0].columns[0][0].ny, sec.questions[0].columns[0][0].nr);
      tCtx.fillText(sec.title, 16 * SCALE, first.y - 34);
      sec.questions.forEach(q => {
        q.columns.forEach(col => {
          col.forEach(b => {
            const p = toPx(b.nx, b.ny, b.nr);
            veOTron(p.x, p.y, p.r, b.value, tCtx);
          });
        });
      });
    }
  });

  return { tempSheet, anchorLeft, anchorTop, anchorW, anchorH };
}

async function thuNghiemGiaLapBaiLam() {
  let activeExam = null;
  const examId = document.getElementById('scanExamSelect').value;
  if (examId) {
    const exams = await layTatCaKyThiTuDB();
    activeExam = exams.find(e => e.id === examId);
  }

  const template = activeExam ? activeExam.template : currentTemplateMap;
  if (!template) {
    alert('Chưa có mẫu phiếu nào để giả lập!');
    return;
  }

  const { tempSheet, anchorLeft, anchorTop, anchorW, anchorH } = dungAnhPhieuTuTemplate(template);
  const tCtx = tempSheet.getContext('2d');

  function toMucDen(bubble) {
    const px = anchorLeft + bubble.nx * anchorW;
    const py = anchorTop + bubble.ny * anchorH;
    const pr = bubble.nr * anchorW * 0.85;
    tCtx.beginPath();
    tCtx.arc(px, py, pr, 0, Math.PI * 2);
    tCtx.fillStyle = '#111827';
    tCtx.fill();
  }

  const allStudents = await layTatCaThiSinhTuDB();
  let sbdStr = '0901' + String(Math.floor(10 + Math.random() * 89));
  if (allStudents.length > 0) {
    const randomSt = allStudents[Math.floor(Math.random() * allStudents.length)];
    if (randomSt.sbd && randomSt.sbd.length === 6) {
      sbdStr = randomSt.sbd;
    }
  }

  if (template.sbd && template.sbd.length === 6) {
    template.sbd.forEach((colBubbles, cIdx) => {
      const target = colBubbles.find(b => b.value === sbdStr[cIdx]);
      if (target) toMucDen(target);
    });
  }

  const overrideCode = document.getElementById('manualMaDeOverride').value;
  const availableMaDe = activeExam ? Object.keys(activeExam.answerKeys || {}) : ['000'];
  const chosenMaDe = (overrideCode !== 'AUTO') ? overrideCode : (availableMaDe[0] || '000');

  if (template.maDe && template.maDe.length === 3) {
    template.maDe.forEach((colBubbles, cIdx) => {
      const target = colBubbles.find(b => b.value === chosenMaDe[cIdx]);
      if (target) toMucDen(target);
    });
  }

  const keyObj = (activeExam && activeExam.answerKeys[chosenMaDe]) ? activeExam.answerKeys[chosenMaDe] : {};
  (template.sections || []).forEach(sec => {
    const secKey = 'sec_' + sec.sectionIndex;
    const secAns = keyObj[secKey] || {};

    if (sec.type === 'MCQ') {
      const opts = ['A', 'B', 'C', 'D'];
      sec.questions.forEach(q => {
        const trueOpt = secAns[q.qNum];
        const pick = (trueOpt && Math.random() < 0.75) ? trueOpt : opts[Math.floor(Math.random() * 4)];
        const b = q.bubbles.find(item => item.option === pick);
        if (b) toMucDen(b);
      });
    } else if (sec.type === 'TF') {
      sec.questions.forEach(q => {
        const qTrue = secAns[q.qNum] || {};
        q.subQuestions.forEach(sq => {
          const trueOpt = qTrue[sq.sub];
          const pick = (trueOpt && Math.random() < 0.75) ? trueOpt : (Math.random() < 0.5 ? 'D' : 'S');
          const b = sq.bubbles.find(item => item.option === pick);
          if (b) toMucDen(b);
        });
      });
    } else if (sec.type === 'SA') {
      sec.questions.forEach(q => {
        const trueStr = (secAns[q.qNum] || '12,5').padEnd(4, ' ');
        q.columns.forEach((colBubbles, cIdx) => {
          const ch = trueStr[cIdx];
          if (ch && ch !== ' ') {
            const b = colBubbles.find(item => item.value === ch);
            if (b) toMucDen(b);
          }
        });
      });
    }
  });

  const inputCanvas = document.getElementById('inputImageCanvas');
  const pad = 180;
  inputCanvas.width = tempSheet.width + pad * 2;
  inputCanvas.height = tempSheet.height + pad * 2;
  const inCtx = inputCanvas.getContext('2d');

  inCtx.fillStyle = '#475569';
  inCtx.fillRect(0, 0, inputCanvas.width, inputCanvas.height);

  inCtx.save();
  inCtx.translate(inputCanvas.width / 2, inputCanvas.height / 2);
  inCtx.rotate(6 * Math.PI / 180);
  inCtx.drawImage(tempSheet, -tempSheet.width / 2, -tempSheet.height / 2);
  inCtx.restore();

  xuLyVaChamPhieu(inputCanvas);
}

function doDoDamOTron(omrSource, cx, cy, radius) {
  const hasGray = omrSource && omrSource.binary && omrSource.gray;
  const binaryMat = hasGray ? omrSource.binary : omrSource;
  const grayMat = hasGray ? omrSource.gray : null;

  const rInner = Math.max(2, Math.floor(radius * 0.76));
  const x0 = Math.max(0, Math.round(cx - rInner));
  const y0 = Math.max(0, Math.round(cy - rInner));
  const x1 = Math.min(binaryMat.cols - 1, Math.round(cx + rInner));
  const y1 = Math.min(binaryMat.rows - 1, Math.round(cy + rInner));

  let darkPixels = 0;
  let totalPixels = 0;
  let sumGray = 0;
  const rSq = rInner * rInner;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rSq) {
        totalPixels++;
        if (binaryMat.ucharPtr(y, x)[0] > 0) {
          darkPixels++;
        }
        if (hasGray) {
          sumGray += grayMat.ucharPtr(y, x)[0];
        }
      }
    }
  }

  if (totalPixels === 0) return hasGray ? { binRatio: 0, meanGray: 255, ratio: 0 } : 0;
  const binRatio = darkPixels / totalPixels;
  if (!hasGray) return binRatio;

  const meanGray = sumGray / totalPixels;
  return { binRatio, meanGray, ratio: binRatio };
}

// Tự động hiệu chuẩn ngưỡng OMR dựa trên phân bố thực tế của từng tờ phiếu
function tinhNguongTuDongChoPhieu(allGroupMeasurements) {
  const defaultParams = { threshold: 0.24, contrastDelta: 0.12 };
  if (!allGroupMeasurements || allGroupMeasurements.length === 0) return defaultParams;

  const emptyScores = [];
  const filledScores = [];

  allGroupMeasurements.forEach(group => {
    const scored = chuanHoaDiemNhom(group);
    if (scored.length < 2) return;
    const sorted = [...scored].sort((a, b) => b.score - a.score);
    const darkest = sorted[0].score;
    const lightest = sorted[sorted.length - 1].score;
    emptyScores.push(lightest);
    if (darkest - lightest >= 0.14 && darkest >= 0.18) {
      filledScores.push(darkest);
    }
  });

  if (emptyScores.length === 0) return defaultParams;
  emptyScores.sort((a, b) => a - b);
  const emptyBaseline = emptyScores[Math.floor(emptyScores.length * 0.5)];

  if (filledScores.length === 0) {
    return {
      threshold: Math.min(0.36, Math.max(0.24, Number((emptyBaseline + 0.18).toFixed(2)))),
      contrastDelta: 0.14
    };
  }

  filledScores.sort((a, b) => a - b);
  const typicalFilled = filledScores[Math.floor(filledScores.length * 0.25)];
  const autoThresh = Math.min(
    0.30,
    Math.max(emptyBaseline + 0.12, Number((emptyBaseline * 0.72 + typicalFilled * 0.28).toFixed(2)))
  );
  const autoDelta = Math.max(0.11, Number(((typicalFilled - emptyBaseline) * 0.22).toFixed(2)));

  return {
    threshold: autoThresh,
    contrastDelta: Math.min(0.16, autoDelta)
  };
}

function chuanHoaDiemNhom(measuredList) {
  if (!measuredList || measuredList.length === 0) return [];
  const hasGray = measuredList.some(m => m && m.ratio && typeof m.ratio === 'object');
  if (!hasGray) {
    return measuredList.map(m => ({
      ...m,
      score: typeof m.ratio === 'number' ? m.ratio : 0
    }));
  }

  const maxMeanGray = Math.max(...measuredList.map(m => m.ratio.meanGray || 0));
  return measuredList.map(m => {
    const binRatio = m.ratio.binRatio || 0;
    const grayDrop = Math.max(0, maxMeanGray - (m.ratio.meanGray || maxMeanGray));
    const grayScore = Math.min(1, grayDrop / 32);
    const score = 0.65 * grayScore + 0.35 * binRatio;
    return { ...m, score };
  });
}

function xacDinhLuaChonTrongNhom(measuredList, autoParams = null) {
  if (!measuredList || measuredList.length === 0) return { status: 'EMPTY', chosen: null };

  const threshold = autoParams ? autoParams.threshold : 0.24;
  const contrastDelta = autoParams ? autoParams.contrastDelta : 0.12;

  const scored = chuanHoaDiemNhom(measuredList);
  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const lightest = sorted[sorted.length - 1].score;
  const darkest = sorted[0];

  const isDarkEnough = darkest.score >= threshold && (darkest.score - lightest) >= contrastDelta;
  if (!isDarkEnough) {
    return { status: 'EMPTY', chosen: null };
  }

  if (sorted.length > 1) {
    const second = sorted[1];
    const doubleGapLimit = Math.max(0.12, (darkest.score - lightest) * 0.35);
    const secondIsFilled =
      second.score >= threshold &&
      (second.score - lightest) >= contrastDelta &&
      (darkest.score - second.score) < doubleGapLimit;
    if (secondIsFilled) {
      return { status: 'DOUBLE', chosen: null, items: [darkest.item, second.item] };
    }
  }

  return { status: 'OK', chosen: darkest.item };
}

function veVongDanhDauKetQua(ctxOverlay, x, y, r, color, lineWidth = 3, fillAlpha = 0) {
  ctxOverlay.save();
  ctxOverlay.beginPath();
  ctxOverlay.arc(x, y, r, 0, Math.PI * 2);
  if (fillAlpha > 0) {
    ctxOverlay.fillStyle = color;
    ctxOverlay.globalAlpha = fillAlpha;
    ctxOverlay.fill();
    ctxOverlay.globalAlpha = 1.0;
  }
  ctxOverlay.strokeStyle = color;
  ctxOverlay.lineWidth = lineWidth;
  ctxOverlay.stroke();
  ctxOverlay.restore();
}

// Lõi tìm 4 góc định vị và kéo phẳng ảnh phiếu
function trichXuatAnhPhieuDaKeoPhang(sourceCanvas, template, drawTargetCanvas = null) {
  const targetAspectRatio = template.aspectRatio || 1.414;
  let src = null, gray = null, blurred = null, thresh = null, contours = null, hierarchy = null;
  let warped = null, warpedGray = null, warpedBlur = null, warpedThresh = null, openKernel = null;

  try {
    src = cv.imread(sourceCanvas);
    gray = new cv.Mat();
    blurred = new cv.Mat();
    thresh = new cv.Mat();

    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.adaptiveThreshold(blurred, thresh, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 91, 15);

    contours = new cv.MatVector();
    hierarchy = new cv.Mat();
    cv.findContours(thresh, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    const imgArea = src.rows * src.cols;
    const candidates = [];

    for (let i = 0; i < contours.size(); ++i) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);

      if (area > imgArea * 0.00015 && area < imgArea * 0.035) {
        const rotatedRect = cv.minAreaRect(cnt);
        const w = rotatedRect.size.width;
        const h = rotatedRect.size.height;

        if (w > 0 && h > 0) {
          const aspectRatio = Math.max(w, h) / Math.min(w, h);
          const rectArea = w * h;
          const extent = area / rectArea;

          if (aspectRatio <= 1.38 && extent >= 0.72) {
            const peri = cv.arcLength(cnt, true);
            const approx = new cv.Mat();
            cv.approxPolyDP(cnt, approx, 0.05 * peri, true);

            if (approx.rows >= 4 && approx.rows <= 6 && cv.isContourConvex(approx)) {
              const m = cv.moments(cnt);
              const cx = m.m00 > 0 ? (m.m10 / m.m00) : rotatedRect.center.x;
              const cy = m.m00 > 0 ? (m.m01 / m.m00) : rotatedRect.center.y;
              candidates.push({ x: cx, y: cy, area: area });
            }
            approx.delete();
          }
        }
      }
      cnt.delete();
    }

    if (candidates.length < 4) {
      return {
        success: false,
        errorMsg: `Mới tìm thấy ${candidates.length}/4 ô vuông định vị ở góc.`
      };
    }

    candidates.sort((a, b) => b.area - a.area);
    let bestGroup = candidates;
    for (let i = 0; i < candidates.length; i++) {
      const refArea = candidates[i].area;
      const group = candidates.filter(c => c.area >= refArea * 0.5 && c.area <= refArea * 1.6);
      if (group.length >= 4) {
        bestGroup = group;
        break;
      }
    }

    let tl = bestGroup[0], tr = bestGroup[0], bl = bestGroup[0], br = bestGroup[0];
    bestGroup.forEach(pt => {
      if (pt.x + pt.y < tl.x + tl.y) tl = pt;
      if (pt.x - pt.y > tr.x - tr.y) tr = pt;
      if (pt.y - pt.x > bl.y - bl.x) bl = pt;
      if (pt.x + pt.y > br.x + br.y) br = pt;
    });

    const uniquePts = new Set([
      `${Math.round(tl.x)},${Math.round(tl.y)}`,
      `${Math.round(tr.x)},${Math.round(tr.y)}`,
      `${Math.round(bl.x)},${Math.round(bl.y)}`,
      `${Math.round(br.x)},${Math.round(br.y)}`
    ]);

    if (uniquePts.size < 4) {
      return {
        success: false,
        errorMsg: 'Chưa xác định đủ 4 góc tách biệt của phiếu.'
      };
    }

    const inCtx = sourceCanvas.getContext('2d');
    inCtx.strokeStyle = '#16a34a';
    inCtx.fillStyle = '#22c55e';
    inCtx.lineWidth = 5;
    [tl, tr, bl, br].forEach(pt => {
      inCtx.beginPath();
      inCtx.arc(pt.x, pt.y, 18, 0, Math.PI * 2);
      inCtx.stroke();
      inCtx.beginPath();
      inCtx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      inCtx.fill();
    });

    const dstWidth = 1000;
    const dstHeight = Math.round(dstWidth * targetAspectRatio);

    const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
      tl.x, tl.y,
      tr.x, tr.y,
      br.x, br.y,
      bl.x, bl.y
    ]);

    const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0, 0,
      dstWidth, 0,
      dstWidth, dstHeight,
      0, dstHeight
    ]);

    const M = cv.getPerspectiveTransform(srcTri, dstTri);
    warped = new cv.Mat();
    cv.warpPerspective(src, warped, M, new cv.Size(dstWidth, dstHeight), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());

    if (drawTargetCanvas) {
      cv.imshow(drawTargetCanvas, warped);
    }

    warpedGray = new cv.Mat();
    warpedBlur = new cv.Mat();
    warpedThresh = new cv.Mat();
    cv.cvtColor(warped, warpedGray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(warpedGray, warpedBlur, new cv.Size(3, 3), 0);
    cv.adaptiveThreshold(warpedBlur, warpedThresh, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 65, 8);

    srcTri.delete();
    dstTri.delete();
    M.delete();

    return {
      success: true,
      warpedThresh: warpedThresh,
      warpedGray: warpedGray,
      dstWidth: dstWidth,
      dstHeight: dstHeight
    };
  } catch (err) {
    if (warpedThresh) warpedThresh.delete();
    if (warpedGray) warpedGray.delete();
    return {
      success: false,
      errorMsg: err.message
    };
  } finally {
    if (src) src.delete();
    if (gray) gray.delete();
    if (blurred) blurred.delete();
    if (thresh) thresh.delete();
    if (contours) contours.delete();
    if (hierarchy) hierarchy.delete();
    if (warped) warped.delete();
    if (warpedBlur) warpedBlur.delete();
    if (openKernel) openKernel.delete();
  }
}

function timMocCucBo(warpedThresh, expX, expY, searchR = 24) {
  const x0 = Math.max(0, Math.round(expX - searchR));
  const y0 = Math.max(0, Math.round(expY - searchR));
  const x1 = Math.min(warpedThresh.cols, Math.round(expX + searchR));
  const y1 = Math.min(warpedThresh.rows, Math.round(expY + searchR));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 10 || h < 10) return null;

  let roi = null, contours = null, hierarchy = null;
  try {
    roi = warpedThresh.roi(new cv.Rect(x0, y0, w, h));
    contours = new cv.MatVector();
    hierarchy = new cv.Mat();
    cv.findContours(roi, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    let bestPt = null;
    let bestDist = Infinity;
    for (let i = 0; i < contours.size(); ++i) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);
      if (area >= 40 && area <= 500) {
        const rr = cv.minAreaRect(cnt);
        const rw = rr.size.width;
        const rh = rr.size.height;
        if (rw > 0 && rh > 0) {
          const ar = Math.max(rw, rh) / Math.min(rw, rh);
          const extent = area / (rw * rh);
          if (ar <= 1.6 && extent >= 0.52) {
            const m = cv.moments(cnt);
            const cx = x0 + (m.m00 > 0 ? (m.m10 / m.m00) : rr.center.x);
            const cy = y0 + (m.m00 > 0 ? (m.m01 / m.m00) : rr.center.y);
            const d = Math.hypot(cx - expX, cy - expY);
            if (d < bestDist) {
              bestDist = d;
              bestPt = { x: cx, y: cy };
            }
          }
        }
      }
      cnt.delete();
    }
    return bestPt;
  } catch (e) {
    return null;
  } finally {
    if (roi) roi.delete();
    if (contours) contours.delete();
    if (hierarchy) hierarchy.delete();
  }
}

function taoHamAnhXaCucBo(warpedThresh, dstWidth, dstHeight, anchors, wCtx = null) {
  const defaultMap = (nx, ny) => ({ px: nx * dstWidth, py: ny * dstHeight });
  if (!anchors || !anchors.tl || !anchors.br) return defaultMap;

  const spanX = anchors.br.nx - anchors.tl.nx;
  const spanY = anchors.br.ny - anchors.tl.ny;
  if (Math.abs(spanX) < 0.01 || Math.abs(spanY) < 0.01) return defaultMap;

  const expTL = { x: anchors.tl.nx * dstWidth, y: anchors.tl.ny * dstHeight };
  const expBR = { x: anchors.br.nx * dstWidth, y: anchors.br.ny * dstHeight };
  const actualTL = timMocCucBo(warpedThresh, expTL.x, expTL.y);
  const actualBR = timMocCucBo(warpedThresh, expBR.x, expBR.y);

  if (!actualTL || !actualBR) return defaultMap;

  const expW = expBR.x - expTL.x;
  const expH = expBR.y - expTL.y;
  const actW = actualBR.x - actualTL.x;
  const actH = actualBR.y - actualTL.y;

  if (Math.abs(actW - expW) > Math.abs(expW) * 0.12 || Math.abs(actH - expH) > Math.abs(expH) * 0.12) {
    return defaultMap;
  }

  if (wCtx) {
    wCtx.save();
    wCtx.fillStyle = '#06b6d4';
    [actualTL, actualBR].forEach(pt => {
      wCtx.beginPath();
      wCtx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      wCtx.fill();
    });
    wCtx.restore();
  }

  return (nx, ny) => ({
    px: actualTL.x + ((nx - anchors.tl.nx) / spanX) * actW,
    py: actualTL.y + ((ny - anchors.tl.ny) / spanY) * actH
  });
}

async function phanTichVaChamMotCanvas(sourceCanvas, activeExam, template, allStudents) {
  const warpedCanvas = document.getElementById('warpedSheetCanvas');
  const extracted = trichXuatAnhPhieuDaKeoPhang(sourceCanvas, template, warpedCanvas);

  if (!extracted.success) {
    return {
      success: false,
      errorMsg: extracted.errorMsg
    };
  }

  const { warpedThresh, warpedGray, dstWidth, dstHeight } = extracted;
  const omrSource = warpedGray ? { binary: warpedThresh, gray: warpedGray } : warpedThresh;
  const wCtx = warpedCanvas.getContext('2d');

  try {
    // Pass 1: Thu thập mẫu độ đậm toàn phiếu để tự động hiệu chuẩn ngưỡng tối ưu
    const sampleGroups = [];
    (template.sections || []).forEach(sec => {
      const mapPre = taoHamAnhXaCucBo(warpedThresh, dstWidth, dstHeight, sec.anchors, null);
      if (sec.type === 'MCQ') {
        (sec.questions || []).forEach(q => {
          sampleGroups.push(q.bubbles.map(b => {
            const { px, py } = mapPre(b.nx, b.ny);
            return { ratio: doDoDamOTron(omrSource, px, py, b.nr * dstWidth) };
          }));
        });
      } else if (sec.type === 'TF') {
        (sec.questions || []).forEach(q => {
          (q.subQuestions || []).forEach(sq => {
            sampleGroups.push(sq.bubbles.map(b => {
              const { px, py } = mapPre(b.nx, b.ny);
              return { ratio: doDoDamOTron(omrSource, px, py, b.nr * dstWidth) };
            }));
          });
        });
      }
    });
    const autoOmrParams = tinhNguongTuDongChoPhieu(sampleGroups);

    let detectedSbd = '';
    if (template.sbd && template.sbd.length > 0) {
      const mapSbd = taoHamAnhXaCucBo(warpedThresh, dstWidth, dstHeight, template.sbdAnchors, wCtx);
      template.sbd.forEach(colBubbles => {
        const measured = colBubbles.map(b => {
          const { px, py } = mapSbd(b.nx, b.ny);
          const pr = b.nr * dstWidth;
          return { item: b, px, py, pr, ratio: doDoDamOTron(omrSource, px, py, pr) };
        });
        const res = xacDinhLuaChonTrongNhom(measured, autoOmrParams);
        if (res.status === 'OK' && res.chosen) {
          detectedSbd += res.chosen.value;
          const { px, py } = mapSbd(res.chosen.nx, res.chosen.ny);
          veVongDanhDauKetQua(wCtx, px, py, res.chosen.nr * dstWidth + 2, '#9333ea', 2.5, 0.2);
        } else {
          detectedSbd += '?';
        }
      });
    } else {
      detectedSbd = '000000';
    }

    const matchedStudent = allStudents.find(s => s.sbd === detectedSbd);
    const studentName = matchedStudent ? matchedStudent.fullName : 'Chưa có trong danh sách';
    const studentClass = matchedStudent ? matchedStudent.className : 'Chưa rõ';

    let detectedMaDe = '';
    if (template.maDe && template.maDe.length > 0) {
      const mapMaDe = taoHamAnhXaCucBo(warpedThresh, dstWidth, dstHeight, template.maDeAnchors, wCtx);
      template.maDe.forEach(colBubbles => {
        const measured = colBubbles.map(b => {
          const { px, py } = mapMaDe(b.nx, b.ny);
          const pr = b.nr * dstWidth;
          return { item: b, px, py, pr, ratio: doDoDamOTron(omrSource, px, py, pr) };
        });
        const res = xacDinhLuaChonTrongNhom(measured, autoOmrParams);
        if (res.status === 'OK' && res.chosen) {
          detectedMaDe += res.chosen.value;
          const { px, py } = mapMaDe(res.chosen.nx, res.chosen.ny);
          veVongDanhDauKetQua(wCtx, px, py, res.chosen.nr * dstWidth + 2, '#9333ea', 2.5, 0.2);
        } else {
          detectedMaDe += '?';
        }
      });
    } else {
      detectedMaDe = '000';
    }

    const overrideCode = document.getElementById('manualMaDeOverride').value;
    let finalMaDe = (overrideCode !== 'AUTO') ? overrideCode : detectedMaDe;
    let answerKeyForCode = null;
    let maDeWarning = '';
    const isMaDeMissing = Boolean(template.maDe && template.maDe.length > 0 && overrideCode === 'AUTO' && detectedMaDe.includes('?'));
    const missingPrefix = isMaDeMissing
      ? (/^\?+$/.test(detectedMaDe) ? '⚠️ Chưa tô Mã đề! ' : `⚠️ Tô thiếu Mã đề (${detectedMaDe})! `)
      : '';

    if (activeExam && activeExam.answerKeys) {
      const studentGrade = (matchedStudent && typeof trichXuatKhoiTuLop === 'function')
        ? trichXuatKhoiTuLop(studentClass)
        : '';
      const allowedCodes = (studentGrade && activeExam.gradeMaDeMap && Array.isArray(activeExam.gradeMaDeMap[studentGrade]))
        ? activeExam.gradeMaDeMap[studentGrade]
        : [];

      if (overrideCode === 'AUTO' && (!finalMaDe || finalMaDe.includes('?') || !activeExam.answerKeys[finalMaDe]) && allowedCodes.length === 1 && activeExam.answerKeys[allowedCodes[0]]) {
        finalMaDe = allowedCodes[0];
        answerKeyForCode = activeExam.answerKeys[finalMaDe];
        maDeWarning = `${missingPrefix}Tự động đối chiếu theo mã ${finalMaDe} của ${studentGrade}.`;
      } else if (activeExam.answerKeys[finalMaDe]) {
        answerKeyForCode = activeExam.answerKeys[finalMaDe];
        if (allowedCodes.length > 0 && !allowedCodes.includes(finalMaDe)) {
          maDeWarning = `⚠️ Mã đề ${finalMaDe} không thuộc danh sách mã đề của ${studentGrade} (${allowedCodes.join(', ')}).`;
        }
      } else {
        const fallbackCode = (allowedCodes.length > 0 && activeExam.answerKeys[allowedCodes[0]])
          ? allowedCodes[0]
          : Object.keys(activeExam.answerKeys)[0];
        answerKeyForCode = activeExam.answerKeys[fallbackCode];
        maDeWarning = isMaDeMissing
          ? `${missingPrefix}Đang tạm đối chiếu theo mã ${fallbackCode}.`
          : `⚠️ Không tìm thấy mã đề "${finalMaDe}" trong ngân hàng đáp án, đang tạm đối chiếu theo mã ${fallbackCode}.`;
        finalMaDe = fallbackCode;
      }
    } else if (isMaDeMissing) {
      maDeWarning = `${missingPrefix}Vui lòng kiểm tra lại phần tô Mã đề trên phiếu.`;
    }

    let tongDiemDatDuoc = 0;
    let tongDiemToiDa = 0;
    let detailRowsHtml = '';
    const sectionScoresList = [];
    const questionDetailsList = [];
    const summaryCounts = { correct: 0, wrong: 0, error: 0, empty: 0 };
    const summaryLists = { correct: [], wrong: [], error: [], empty: [] };

    (template.sections || []).forEach((sec, sIdx) => {
      const mapSec = taoHamAnhXaCucBo(warpedThresh, dstWidth, dstHeight, sec.anchors, wCtx);
      const secKey = 'sec_' + sec.sectionIndex;
      const secAnswerKey = answerKeyForCode ? (answerKeyForCode[secKey] || {}) : {};
      const scoreRule = (activeExam && activeExam.scoring && activeExam.scoring[sIdx])
        ? activeExam.scoring[sIdx]
        : { totalScore: 10 / (template.sections.length || 1), tfMode: 'progressive' };

      const secMaxScore = Number(scoreRule.totalScore) || 0;
      const perQuestionMax = sec.count > 0 ? (secMaxScore / sec.count) : 0;
      tongDiemToiDa += secMaxScore;

      let secEarnedScore = 0;

      if (sec.type === 'MCQ') {
        sec.questions.forEach(q => {
          const measured = q.bubbles.map(b => {
            const { px, py } = mapSec(b.nx, b.ny);
            const pr = b.nr * dstWidth;
            return { item: b, px, py, pr, ratio: doDoDamOTron(omrSource, px, py, pr) };
          });

          const res = xacDinhLuaChonTrongNhom(measured, autoOmrParams);
          const trueOpt = secAnswerKey[q.qNum] || '';
          let studentOpt = '';
          let isRight = false;

          if (res.status === 'OK' && res.chosen) {
            studentOpt = res.chosen.option;
            if (trueOpt && studentOpt === trueOpt) {
              isRight = true;
              secEarnedScore += perQuestionMax;
              veVongDanhDauKetQua(wCtx, res.chosen.nx * dstWidth, res.chosen.ny * dstHeight, res.chosen.nr * dstWidth + 2, '#16a34a', 3, 0.25);
            } else {
              veVongDanhDauKetQua(wCtx, res.chosen.nx * dstWidth, res.chosen.ny * dstHeight, res.chosen.nr * dstWidth + 2, '#dc2626', 3, 0.25);
            }
          } else if (res.status === 'DOUBLE') {
            studentOpt = 'Tô đúp';
            res.items.forEach(b => {
              veVongDanhDauKetQua(wCtx, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth + 2, '#dc2626', 3, 0.25);
            });
          } else {
            studentOpt = 'Bỏ trống';
          }

          if (!isRight && trueOpt) {
            const trueBubble = q.bubbles.find(b => b.option === trueOpt);
            if (trueBubble) {
              veVongDanhDauKetQua(wCtx, trueBubble.nx * dstWidth, trueBubble.ny * dstHeight, trueBubble.nr * dstWidth + 2, '#2563eb', 2.5, 0.15);
            }
          }

          questionDetailsList.push({
            section: sec.title,
            qNum: q.qNum,
            studentAns: studentOpt,
            correctAns: trueOpt,
            earned: isRight ? Number(perQuestionMax.toFixed(3)) : 0
          });

          detailRowsHtml += `
            <tr>
              <td>${sec.title} - Câu ${q.qNum}</td>
              <td><strong>${studentOpt}</strong></td>
              <td><strong>${trueOpt || 'Chưa nhập'}</strong></td>
              <td>${isRight ? '<span class="tag-ok">Đúng +' + perQuestionMax.toFixed(2) + '</span>' : '<span class="tag-err">Sai 0</span>'}</td>
            </tr>
          `;
        });
      }
      else if (sec.type === 'TF') {
        sec.questions.forEach(q => {
          const qTrueObj = secAnswerKey[q.qNum] || {};
          let subCorrect = 0;
          let studentSummary = [];
          let trueSummary = [];

          q.subQuestions.forEach(sq => {
            const measured = sq.bubbles.map(b => {
              const { px, py } = mapSec(b.nx, b.ny);
              const pr = b.nr * dstWidth;
              return { item: b, px, py, pr, ratio: doDoDamOTron(omrSource, px, py, pr) };
            });

            const res = xacDinhLuaChonTrongNhom(measured, autoOmrParams);
            const trueOpt = qTrueObj[sq.sub] || '';
            trueSummary.push(`${sq.sub}:${trueOpt === 'D' ? 'Đ' : (trueOpt === 'S' ? 'S' : '-')}`);

            let subRight = false;
            if (res.status === 'OK' && res.chosen) {
              const labelVN = res.chosen.option === 'D' ? 'Đ' : 'S';
              studentSummary.push(`${sq.sub}:${labelVN}`);
              if (trueOpt && res.chosen.option === trueOpt) {
                subRight = true;
                subCorrect++;
                veVongDanhDauKetQua(wCtx, res.chosen.nx * dstWidth, res.chosen.ny * dstHeight, res.chosen.nr * dstWidth + 2, '#16a34a', 2.8, 0.25);
              } else {
                veVongDanhDauKetQua(wCtx, res.chosen.nx * dstWidth, res.chosen.ny * dstHeight, res.chosen.nr * dstWidth + 2, '#dc2626', 2.8, 0.25);
              }
            } else {
              studentSummary.push(`${sq.sub}:-`);
            }

            if (!subRight && trueOpt) {
              const trueBubble = sq.bubbles.find(b => b.option === trueOpt);
              if (trueBubble) {
                veVongDanhDauKetQua(wCtx, trueBubble.nx * dstWidth, trueBubble.ny * dstHeight, trueBubble.nr * dstWidth + 2, '#2563eb', 2.2, 0.15);
              }
            }
          });

          let qScore = 0;
          if (scoreRule.tfMode === 'equal') {
            qScore = perQuestionMax * (subCorrect / 4);
          } else {
            const ratios = [0, 0.1, 0.25, 0.5, 1.0];
            qScore = perQuestionMax * ratios[subCorrect];
          }
          secEarnedScore += qScore;

          questionDetailsList.push({
            section: sec.title,
            qNum: q.qNum,
            studentAns: studentSummary.join(' | '),
            correctAns: trueSummary.join(' | '),
            earned: Number(qScore.toFixed(3))
          });

          detailRowsHtml += `
            <tr>
              <td>${sec.title} - Câu ${q.qNum}</td>
              <td><strong>${studentSummary.join(' | ')}</strong></td>
              <td><strong>${trueSummary.join(' | ')}</strong></td>
              <td><span class="${subCorrect === 4 ? 'tag-ok' : 'tag-err'}">Đúng ${subCorrect}/4 ý +${qScore.toFixed(2)}</span></td>
            </tr>
          `;
        });
      }
      else if (sec.type === 'SA') {
        sec.questions.forEach(q => {
          let studentStr = '';
          const chosenBubbles = [];

          q.columns.forEach(colBubbles => {
            const measured = colBubbles.map(b => {
              const { px, py } = mapSec(b.nx, b.ny);
              const pr = b.nr * dstWidth;
              return { item: b, px, py, pr, ratio: doDoDamOTron(omrSource, px, py, pr) };
            });

            const res = xacDinhLuaChonTrongNhom(measured, autoOmrParams);
            if (res.status === 'OK' && res.chosen) {
              studentStr += res.chosen.value;
              chosenBubbles.push(res.chosen);
            }
          });

          const trueStr = (secAnswerKey[q.qNum] || '').trim();
          const normStudent = studentStr.replace(',', '.');
          const normTrue = trueStr.replace(',', '.');
          const isRight = (trueStr !== '' && studentStr !== '') &&
            (studentStr === trueStr || (!isNaN(Number(normStudent)) && !isNaN(Number(normTrue)) && Number(normStudent) === Number(normTrue)));

          if (isRight) {
            secEarnedScore += perQuestionMax;
            chosenBubbles.forEach(b => {
              veVongDanhDauKetQua(wCtx, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth + 2, '#16a34a', 2.5, 0.25);
            });
          } else {
            chosenBubbles.forEach(b => {
              veVongDanhDauKetQua(wCtx, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth + 2, '#dc2626', 2.5, 0.25);
            });
            if (trueStr) {
              const paddedTrue = trueStr.padEnd(4, ' ');
              q.columns.forEach((colBubbles, cIdx) => {
                const ch = paddedTrue[cIdx];
                if (ch && ch !== ' ') {
                  const tb = colBubbles.find(item => item.value === ch);
                  if (tb) {
                    veVongDanhDauKetQua(wCtx, tb.nx * dstWidth, tb.ny * dstHeight, tb.nr * dstWidth + 2, '#2563eb', 2.2, 0.15);
                  }
                }
              });
            }
          }

          questionDetailsList.push({
            section: sec.title,
            qNum: q.qNum,
            studentAns: studentStr || 'Bỏ trống',
            correctAns: trueStr,
            earned: isRight ? Number(perQuestionMax.toFixed(3)) : 0
          });

          detailRowsHtml += `
            <tr>
              <td>${sec.title} - Câu ${q.qNum}</td>
              <td><strong>${studentStr || 'Bỏ trống'}</strong></td>
              <td><strong>${trueStr || 'Chưa nhập'}</strong></td>
              <td>${isRight ? '<span class="tag-ok">Đúng +' + perQuestionMax.toFixed(2) + '</span>' : '<span class="tag-err">Sai 0</span>'}</td>
            </tr>
          `;
        });
      }

      tongDiemDatDuoc += secEarnedScore;
      sectionScoresList.push({
        title: sec.title,
        earned: Number(secEarnedScore.toFixed(2)),
        max: Number(secMaxScore.toFixed(2))
      });
    });

    const uniqueSections = Array.from(new Set(questionDetailsList.map(i => i.section)));
    const multiSec = uniqueSections.length > 1;
    questionDetailsList.forEach(item => {
      const secIdx = uniqueSections.indexOf(item.section);
      const qLabel = multiSec ? `P${secIdx + 1}.${item.qNum}` : `${item.qNum}`;
      const ans = (item.studentAns || '').toLowerCase();
      if (ans.includes('tô đúp') || ans.includes('lỗi')) {
        summaryCounts.error++;
        summaryLists.error.push(qLabel);
      } else if (ans === 'bỏ trống' || ans === 'chưa tô' || ans === '') {
        summaryCounts.empty++;
        summaryLists.empty.push(qLabel);
      } else if ((item.earned || 0) > 0) {
        summaryCounts.correct++;
        summaryLists.correct.push(qLabel);
      } else {
        summaryCounts.wrong++;
        summaryLists.wrong.push(qLabel);
      }
    });

    const resultData = {
      examId: activeExam ? activeExam.id : 'unassigned_exam',
      examName: activeExam ? activeExam.name : (template.examTitle || 'Bài kiểm tra chưa đặt tên'),
      sbd: detectedSbd,
      fullName: studentName,
      className: studentClass,
      detectedMaDe: detectedMaDe,
      maDe: finalMaDe,
      isMaDeMissing: isMaDeMissing,
      maDeWarning: maDeWarning,
      score: Number(tongDiemDatDuoc.toFixed(2)),
      maxScore: Number(tongDiemToiDa.toFixed(2)),
      summaryCounts: summaryCounts,
      summaryLists: summaryLists,
      sectionScores: sectionScoresList,
      details: questionDetailsList,
      detailRowsHtml: detailRowsHtml
    };

    return {
      success: true,
      resultObj: resultData,
      inputDataUrl: sourceCanvas.toDataURL('image/jpeg', 0.85),
      warpedDataUrl: warpedCanvas.toDataURL('image/jpeg', 0.85)
    };
  } finally {
    if (warpedThresh) warpedThresh.delete();
    if (warpedGray) warpedGray.delete();
  }
}

function hienThiChiTietMotBaiChamLenUI(resData) {
  const resultCard = document.getElementById('gradeResultCard');
  lastGradedResult = resData;

  const romanLabels = ['I', 'II', 'III', 'IV', 'V'];
  const partsCardsHtml = (resData.sectionScores || []).map((sec, idx) => {
    const partTag = romanLabels[idx] ? `PHẦN ${romanLabels[idx]}` : `PHẦN ${idx + 1}`;
    return `
      <div class="big-part-box">
        <div class="big-part-label">${partTag}</div>
        <div class="big-part-number">${sec.earned.toFixed(2)}</div>
        <div class="big-part-max">Tối đa: ${sec.max.toFixed(2)} đ</div>
      </div>
    `;
  }).join('');

  resultCard.style.display = 'block';
  resultCard.innerHTML = `
    <div class="big-score-showcase">
      <div class="big-total-box">
        <div class="big-total-label">TỔNG ĐIỂM TRẮC NGHIỆM</div>
        <div class="big-total-number">${resData.score.toFixed(2)}</div>
        <div style="font-size: 13px; font-weight: 600;">Thang điểm: ${resData.maxScore.toFixed(2)}</div>
      </div>
      ${partsCardsHtml}
    </div>

    <div class="grade-header-grid">
      <div class="grade-stat-box">
        <div class="grade-stat-label">THÍ SINH & LỚP</div>
        <div class="grade-stat-value" id="previewStudentName" style="font-size: 16px;">${resData.fullName}</div>
        <div style="font-size: 12px; color: #475569; margin-top: 2px;">Lớp: <strong id="previewStudentClass">${resData.className}</strong></div>
      </div>
      <div class="grade-stat-box">
        <div class="grade-stat-label">SỐ BÁO DANH NHẬN DIỆN</div>
        <div class="grade-stat-value">${resData.sbd}</div>
      </div>
      <div class="grade-stat-box">
        <div class="grade-stat-label">MÃ ĐỀ ÁP DỤNG</div>
        <div class="grade-stat-value">${resData.maDe}</div>
        <div style="font-size: 11px; color: #64748b;">Đọc trên phiếu: ${resData.detectedMaDe}</div>
      </div>
    </div>

    <div class="save-result-bar">
      <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center;">
        <label style="margin: 0; font-size: 13px;">Xác nhận SBD trước khi lưu:</label>
        <input type="text" id="confirmSbdInput" value="${resData.sbd}" maxlength="6"
          style="width: 110px; font-weight: bold; text-align: center; letter-spacing: 2px;"
          oninput="capNhatThongTinThiSinhTheoSbd(this.value)">
        <span id="saveGradeFeedback" style="font-size: 13px; font-weight: bold; color: #15803d;"></span>
      </div>
      <button class="btn-save-db" style="background-color: #16a34a; padding: 10px 18px;" onclick="luuKetQuaHienTaiVaoBangDiem(false)">
        Lưu điểm vào bảng điểm
      </button>
    </div>

    ${resData.maDeWarning ? `<div style="color: #b45309; font-size: 13px; font-weight: 600; margin-bottom: 10px;">${resData.maDeWarning}</div>` : ''}
    <details>
      <summary style="cursor: pointer; font-weight: bold; color: #1e3a8a; margin-bottom: 8px;">Xem chi tiết đối chiếu từng câu</summary>
      <table class="detail-grade-table">
        <thead>
          <tr>
            <th>Câu hỏi</th>
            <th>Thí sinh tô</th>
            <th>Đáp án chuẩn</th>
            <th>Kết quả</th>
          </tr>
        </thead>
        <tbody>
          ${resData.detailRowsHtml}
        </tbody>
      </table>
    </details>
  `;
}

async function xuLyVaChamPhieu(sourceCanvas, options = {}) {
  const statusBanner = document.getElementById('visionStatusBanner');
  const resultCard = document.getElementById('gradeResultCard');

  if (!isCvReady) {
    statusBanner.className = 'vision-status-banner error';
    statusBanner.textContent = 'Lõi xử lý ảnh OpenCV.js chưa sẵn sàng. Thầy kiểm tra trạng thái trên thanh tiêu đề nhé!';
    return;
  }

  let activeExam = null;
  const examId = document.getElementById('scanExamSelect').value;
  if (examId) {
    const exams = await layTatCaKyThiTuDB();
    activeExam = exams.find(e => e.id === examId);
  }

  const template = activeExam ? activeExam.template : currentTemplateMap;
  if (!template) {
    statusBanner.className = 'vision-status-banner error';
    statusBanner.textContent = 'Không tìm thấy cấu trúc mẫu phiếu để đối chiếu!';
    return;
  }

  const allStudents = await layTatCaThiSinhTuDB();
  const outcome = await phanTichVaChamMotCanvas(sourceCanvas, activeExam, template, allStudents);

  if (!outcome.success) {
    statusBanner.className = 'vision-status-banner error';
    statusBanner.textContent = outcome.errorMsg;
    resultCard.style.display = 'none';
    return;
  }

  const resData = outcome.resultObj;
  hienThiChiTietMotBaiChamLenUI(resData);

  const autoSave = document.getElementById('autoSaveGradeCheckbox').checked;
  if (autoSave) {
    await luuKetQuaHienTaiVaoBangDiem(true);
  }

  statusBanner.className = 'vision-status-banner success';
  const warnSuffix = resData.maDeWarning ? ` | ${resData.maDeWarning}` : '';
  statusBanner.textContent = `Chấm xong! SBD: ${resData.sbd} - ${resData.fullName} | Mã đề: ${resData.maDe} | Điểm số: ${resData.score.toFixed(2)} / ${resData.maxScore.toFixed(2)} điểm.${warnSuffix}`;

  if (options.fromCameraPopup) {
    hienThiPopupKetQuaCamera(resData, outcome.warpedDataUrl);
  }
}

// ==================== CHẤM HÀNG LOẠT PDF NHIỀU TRANG & NHIỀU ẢNH ====================
function dungChamHangLoat() {
  isBatchStopped = true;
}

function catNuaTrangCanvas(fullCanvas, isLeftHalf) {
  const halfW = Math.round(fullCanvas.width * 0.52);
  const startX = isLeftHalf ? 0 : (fullCanvas.width - halfW);
  const subCanvas = document.createElement('canvas');
  subCanvas.width = halfW;
  subCanvas.height = fullCanvas.height;
  const sCtx = subCanvas.getContext('2d');
  sCtx.drawImage(fullCanvas, startX, 0, halfW, fullCanvas.height, 0, 0, halfW, fullCanvas.height);
  return subCanvas;
}

function taiAnhLenCanvas(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        const c = document.createElement('canvas');
        const maxDim = 1800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round(h * maxDim / w);
            w = maxDim;
          } else {
            w = Math.round(w * maxDim / h);
            h = maxDim;
          }
        }
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c);
      };
      img.onerror = () => reject(new Error('Không đọc được ảnh ' + file.name));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Lỗi mở tệp ' + file.name));
    reader.readAsDataURL(file);
  });
}

async function xuLyChamHangLoat(event) {
  const files = Array.from(event.target.files || []);
  if (files.length === 0) return;

  if (!isCvReady) {
    alert('Lõi xử lý ảnh OpenCV.js chưa sẵn sàng. Thầy chờ trạng thái chuyển sang màu xanh rồi thử lại nhé!');
    event.target.value = '';
    return;
  }

  let activeExam = null;
  const examId = document.getElementById('scanExamSelect').value;
  if (examId) {
    const exams = await layTatCaKyThiTuDB();
    activeExam = exams.find(e => e.id === examId);
  }

  const template = activeExam ? activeExam.template : currentTemplateMap;
  if (!template) {
    alert('Chưa có mẫu phiếu hoặc kỳ kiểm tra để đối chiếu!');
    event.target.value = '';
    return;
  }

  const allStudents = await layTatCaThiSinhTuDB();
  isBatchStopped = false;
  batchHistoryRecords = [];

  const card = document.getElementById('batchProgressCard');
  const titleEl = document.getElementById('batchProgressTitle');
  const barEl = document.getElementById('batchProgressBar');
  const summaryEl = document.getElementById('batchSummaryLine');
  const tbody = document.getElementById('batchLogTableBody');
  const btnStop = document.getElementById('btnStopBatch');

  card.style.display = 'block';
  btnStop.style.display = 'inline-block';
  tbody.innerHTML = '';
  barEl.style.width = '0%';

  const workItems = [];
  titleEl.textContent = 'Đang phân tích danh sách tệp tải lên...';

  for (const file of files) {
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      if (typeof pdfjsLib === 'undefined') {
        alert('Thư viện đọc PDF chưa tải xong, thầy kiểm tra kết nối mạng nhé!');
        continue;
      }
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await pdfjsLib.getDocument({
        data: arrayBuffer,
        disableWorker: true
      }).promise;

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        workItems.push({
          type: 'pdf_page',
          label: `${file.name} - Trang ${pageNum}`,
          pdfDoc: pdfDoc,
          pageNum: pageNum
        });
      }
    } else {
      workItems.push({
        type: 'image_file',
        label: file.name,
        file: file
      });
    }
  }

  if (workItems.length === 0) {
    titleEl.textContent = 'Không tìm thấy trang bài làm hợp lệ.';
    btnStop.style.display = 'none';
    event.target.value = '';
    return;
  }

  let totalSheetsGraded = 0;
  let successCount = 0;
  let warnCount = 0;
  let errorCount = 0;

  for (let idx = 0; idx < workItems.length; idx++) {
    if (isBatchStopped) {
      titleEl.textContent = `Đã dừng quét tại mục ${idx}/${workItems.length}.`;
      break;
    }

    const item = workItems[idx];
    const percent = Math.round(((idx + 1) / workItems.length) * 100);
    titleEl.textContent = `Đang chấm ${idx + 1} / ${workItems.length}: ${item.label}`;
    barEl.style.width = percent + '%';

    await new Promise(r => setTimeout(r, 20));

    let pageCanvas = null;
    try {
      if (item.type === 'pdf_page') {
        const page = await item.pdfDoc.getPage(item.pageNum);
        const unscaledVp = page.getViewport({ scale: 1.0 });
        const targetScale = Math.max(1.8, Math.min(2.6, 1750 / Math.max(unscaledVp.width, unscaledVp.height)));
        const viewport = page.getViewport({ scale: targetScale });

        pageCanvas = document.createElement('canvas');
        pageCanvas.width = Math.round(viewport.width);
        pageCanvas.height = Math.round(viewport.height);
        await page.render({
          canvasContext: pageCanvas.getContext('2d'),
          viewport: viewport
        }).promise;
      } else {
        pageCanvas = await taiAnhLenCanvas(item.file);
      }
    } catch (renderErr) {
      errorCount++;
      const trErr = document.createElement('tr');
      trErr.className = 'row-err';
      trErr.innerHTML = `
        <td>${item.label}</td>
        <td><span class="tag-err">Lỗi đọc trang</span></td>
        <td colspan="6">${renderErr.message}</td>
      `;
      tbody.appendChild(trErr);
      continue;
    }

    const sheetList = [];
    if (template.paperSize === 'A4_2A5' && pageCanvas.width > pageCanvas.height * 1.15) {
      sheetList.push({
        subLabel: `${item.label} - Phiếu trái`,
        canvas: catNuaTrangCanvas(pageCanvas, true)
      });
      sheetList.push({
        subLabel: `${item.label} - Phiếu phải`,
        canvas: catNuaTrangCanvas(pageCanvas, false)
      });
    } else {
      sheetList.push({
        subLabel: item.label,
        canvas: pageCanvas
      });
    }

    for (const sheet of sheetList) {
      totalSheetsGraded++;
      const inputCanvas = document.getElementById('inputImageCanvas');
      inputCanvas.width = sheet.canvas.width;
      inputCanvas.height = sheet.canvas.height;
      inputCanvas.getContext('2d').drawImage(sheet.canvas, 0, 0);

      const outcome = await phanTichVaChamMotCanvas(inputCanvas, activeExam, template, allStudents);

      if (!outcome.success) {
        errorCount++;
        const recIdx = batchHistoryRecords.length;
        batchHistoryRecords.push({
          inputDataUrl: sheet.canvas.toDataURL('image/jpeg', 0.8),
          warpedDataUrl: null,
          resData: null
        });

        const tr = document.createElement('tr');
        tr.className = 'row-err';
        tr.innerHTML = `
          <td>${sheet.subLabel}</td>
          <td><span class="tag-err">Lỗi định vị</span></td>
          <td colspan="5">${outcome.errorMsg}</td>
          <td><button class="btn-add" style="padding: 3px 8px; font-size: 11px;" onclick="xemLaiAnhTrongLo(${recIdx})">Xem ảnh</button></td>
        `;
        tbody.appendChild(tr);
        continue;
      }

      const resData = outcome.resultObj;
      const hasInvalidSbd = resData.sbd.includes('?');

      const existingResults = await layTatCaKetQuaChamTuDB();
      let recordId = 'res_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
      if (!hasInvalidSbd) {
        const dup = existingResults.find(r => r.examId === resData.examId && r.sbd === resData.sbd);
        if (dup) recordId = dup.id;
      }

      const savedRecord = {
        ...resData,
        id: recordId,
        timestamp: new Date().toLocaleString('vi-VN')
      };
      await luuKetQuaChamVaoDB(savedRecord);

      const recIdx = batchHistoryRecords.length;
      batchHistoryRecords.push({
        recordId: recordId,
        inputDataUrl: outcome.inputDataUrl,
        warpedDataUrl: outcome.warpedDataUrl,
        resData: savedRecord
      });

      const tr = document.createElement('tr');
      if (hasInvalidSbd) {
        warnCount++;
        tr.className = 'row-warn';
        tr.innerHTML = `
          <td>${sheet.subLabel}</td>
          <td><span class="tag-warn">Mờ SBD</span></td>
          <td>
            <div style="display: flex; gap: 4px;">
              <input type="text" id="batchSbdInput_${recIdx}" value="${resData.sbd}" maxlength="6" style="width: 76px; padding: 3px 5px; font-weight: bold;">
              <button class="btn-save-db" style="padding: 3px 7px; font-size: 11px;" onclick="capNhatSbdTrongLo(${recIdx})">Lưu</button>
            </div>
          </td>
          <td id="batchNameCell_${recIdx}">${resData.fullName}</td>
          <td id="batchClassCell_${recIdx}">${resData.className}</td>
          <td>${resData.maDe}</td>
          <td><strong>${resData.score.toFixed(2)}</strong> / ${resData.maxScore}</td>
          <td><button class="btn-add" style="padding: 3px 8px; font-size: 11px;" onclick="xemLaiAnhTrongLo(${recIdx})">Xem ảnh</button></td>
        `;
      } else {
        successCount++;
        tr.innerHTML = `
          <td>${sheet.subLabel}</td>
          <td><span class="tag-ok">Đã lưu</span></td>
          <td><strong>${resData.sbd}</strong></td>
          <td>${resData.fullName}</td>
          <td>${resData.className}</td>
          <td>${resData.maDe}</td>
          <td><strong style="color: #15803d;">${resData.score.toFixed(2)}</strong> / ${resData.maxScore}</td>
          <td><button class="btn-add" style="padding: 3px 8px; font-size: 11px;" onclick="xemLaiAnhTrongLo(${recIdx})">Xem ảnh</button></td>
        `;
      }
      tbody.appendChild(tr);
    }

    summaryEl.textContent = `Tổng số phiếu đã xử lý: ${totalSheetsGraded} | Hợp lệ & Đã lưu: ${successCount} | Cần kiểm tra SBD: ${warnCount} | Lỗi ảnh: ${errorCount}`;
  }

  if (!isBatchStopped) {
    titleEl.textContent = `Hoàn tất chấm hàng loạt ${workItems.length} trang!`;
  }
  btnStop.style.display = 'none';
  event.target.value = '';

  const statusBanner = document.getElementById('visionStatusBanner');
  statusBanner.className = 'vision-status-banner success';
  statusBanner.textContent = `Hoàn tất chấm hàng loạt ${totalSheetsGraded} phiếu! Hợp lệ: ${successCount}, mờ SBD: ${warnCount}, lỗi ảnh: ${errorCount}. Toàn bộ điểm đã được lưu sang Tab 4.`;
}

async function capNhatSbdTrongLo(recIdx) {
  const entry = batchHistoryRecords[recIdx];
  if (!entry || !entry.resData) return;

  const inputEl = document.getElementById(`batchSbdInput_${recIdx}`);
  const newSbd = chuanHoaSbd(inputEl.value);
  if (!newSbd) return;

  const allStudents = await layTatCaThiSinhTuDB();
  const matched = allStudents.find(s => s.sbd === newSbd);

  entry.resData.sbd = newSbd;
  entry.resData.fullName = matched ? matched.fullName : 'Chưa có trong danh sách';
  entry.resData.className = matched ? matched.className : 'Chưa rõ';

  await luuKetQuaChamVaoDB(entry.resData);

  document.getElementById(`batchNameCell_${recIdx}`).textContent = entry.resData.fullName;
  document.getElementById(`batchClassCell_${recIdx}`).textContent = entry.resData.className;
  inputEl.value = newSbd;
  alert(`Đã cập nhật SBD ${newSbd} - ${entry.resData.fullName} vào bảng điểm!`);
}

function xemLaiAnhTrongLo(recIdx) {
  const entry = batchHistoryRecords[recIdx];
  if (!entry) return;

  if (entry.inputDataUrl) {
    const img1 = new Image();
    img1.onload = () => {
      const c1 = document.getElementById('inputImageCanvas');
      c1.width = img1.width;
      c1.height = img1.height;
      c1.getContext('2d').drawImage(img1, 0, 0);
    };
    img1.src = entry.inputDataUrl;
  }

  if (entry.warpedDataUrl) {
    const img2 = new Image();
    img2.onload = () => {
      const c2 = document.getElementById('warpedSheetCanvas');
      c2.width = img2.width;
      c2.height = img2.height;
      c2.getContext('2d').drawImage(img2, 0, 0);
    };
    img2.src = entry.warpedDataUrl;
  }

  if (entry.resData) {
    hienThiChiTietMotBaiChamLenUI(entry.resData);
  }

  document.getElementById('inputImageCanvas').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function capNhatThongTinThiSinhTheoSbd(newSbd) {
  if (!lastGradedResult) return;
  const cleanSbd = newSbd.trim();
  lastGradedResult.sbd = cleanSbd;

  const allStudents = await layTatCaThiSinhTuDB();
  const matched = allStudents.find(s => s.sbd === cleanSbd);
  lastGradedResult.fullName = matched ? matched.fullName : 'Chưa có trong danh sách';
  lastGradedResult.className = matched ? matched.className : 'Chưa rõ';

  const nameEl = document.getElementById('previewStudentName');
  const classEl = document.getElementById('previewStudentClass');
  if (nameEl) nameEl.textContent = lastGradedResult.fullName;
  if (classEl) classEl.textContent = lastGradedResult.className;
}

async function luuKetQuaHienTaiVaoBangDiem(isSilentAuto) {
  if (!lastGradedResult) return;

  const sbdInput = document.getElementById('confirmSbdInput');
  if (sbdInput) {
    await capNhatThongTinThiSinhTheoSbd(sbdInput.value);
  }

  const existingResults = await layTatCaKetQuaChamTuDB();
  const duplicate = existingResults.find(
    r => r.examId === lastGradedResult.examId && r.sbd === lastGradedResult.sbd && !lastGradedResult.sbd.includes('?')
  );

  let recordId = 'res_' + Date.now();
  if (duplicate) {
    if (!isSilentAuto) {
      const ok = confirm(`SBD ${lastGradedResult.sbd} đã có điểm ${duplicate.score} đ trong kỳ thi này. Thầy muốn ghi đè điểm mới ${lastGradedResult.score} đ không?`);
      if (!ok) return;
    }
    recordId = duplicate.id;
  }

  const recordToSave = {
    ...lastGradedResult,
    id: recordId,
    timestamp: new Date().toLocaleString('vi-VN')
  };

  await luuKetQuaChamVaoDB(recordToSave);
  const feedback = document.getElementById('saveGradeFeedback');
  if (feedback) {
    feedback.textContent = `✓ Đã lưu điểm của SBD ${recordToSave.sbd} vào bảng điểm!`;
  }
}

