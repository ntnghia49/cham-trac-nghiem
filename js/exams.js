// PHẦN 3: QUẢN LÝ KỲ THI, THANG ĐIỂM & ĐÁP ÁN MÃ ĐỀ - CHẶNG 2 + QUÉT MẪU
// =========================================================================
function khoiTaoCauHinhThangDiem(template) {
  const sections = template.sections || [];
  if (sections.length === 0) return [];

  const defaultSectionScore = Number((10 / sections.length).toFixed(2));
  return sections.map((sec, idx) => {
    const isLast = idx === sections.length - 1;
    const allocated = isLast
      ? Number((10 - defaultSectionScore * (sections.length - 1)).toFixed(2))
      : defaultSectionScore;

    return {
      sectionIndex: sec.sectionIndex,
      title: sec.title,
      type: sec.type,
      count: sec.count,
      totalScore: allocated,
      tfMode: 'progressive'
    };
  });
}

function taoKhungDapAnRong(template) {
  const keyData = {};
  (template.sections || []).forEach(sec => {
    const secKey = 'sec_' + sec.sectionIndex;
    keyData[secKey] = {};
    for (let q = 1; q <= sec.count; q++) {
      if (sec.type === 'MCQ') keyData[secKey][q] = '';
      else if (sec.type === 'TF') keyData[secKey][q] = { a: '', b: '', c: '', d: '' };
      else if (sec.type === 'SA') keyData[secKey][q] = '';
    }
  });
  return keyData;
}

async function taoKyThiTuMauHienTai() {
  if (!currentTemplateMap) return;
  const defaultName = document.getElementById('examTitle').value.trim() || 'Kỳ kiểm tra mới';
  const tenKyThi = prompt('Nhập tên cho kỳ kiểm tra này:', defaultName);
  if (!tenKyThi) return;

  const templateCopy = JSON.parse(JSON.stringify(currentTemplateMap));
  const newExam = {
    id: 'exam_' + Date.now(),
    name: tenKyThi.trim(),
    createdAt: new Date().toLocaleDateString('vi-VN'),
    template: templateCopy,
    scoring: khoiTaoCauHinhThangDiem(templateCopy),
    answerKeys: { '000': taoKhungDapAnRong(templateCopy) }
  };

  await luuKyThiVaoDB(newExam);
  selectedExamId = newExam.id;
  selectedMaDe = '000';
  chuyenTab('tabExams');
}

function nhapKyThiTuFileJSON() {
  const nameInput = document.getElementById('newExamName');
  const fileInput = document.getElementById('jsonTemplateInput');

  if (!fileInput.files || fileInput.files.length === 0) {
    alert('Thầy hãy chọn một file tọa độ .JSON trước nhé!');
    return;
  }

  const file = fileInput.files[0];
  const reader = new FileReader();

  reader.onload = async function(e) {
    try {
      const parsedJson = JSON.parse(e.target.result);
      if (!parsedJson.sections) {
        alert('File JSON này không đúng định dạng tọa độ của hệ thống!');
        return;
      }

      const examName = nameInput.value.trim() || parsedJson.examTitle || file.name.replace('.json', '');
      const newExam = {
        id: 'exam_' + Date.now(),
        name: examName,
        createdAt: new Date().toLocaleDateString('vi-VN'),
        template: parsedJson,
        scoring: khoiTaoCauHinhThangDiem(parsedJson),
        answerKeys: { '000': taoKhungDapAnRong(parsedJson) }
      };

      await luuKyThiVaoDB(newExam);
      nameInput.value = '';
      fileInput.value = '';
      selectedExamId = newExam.id;
      selectedMaDe = '000';
      taiDanhSachKyThi();
    } catch (err) {
      alert('Không thể đọc file JSON: ' + err.message);
    }
  };

  reader.readAsText(file);
}

async function taiDanhSachKyThi() {
  const listContainer = document.getElementById('savedExamsList');
  const exams = await layTatCaKyThiTuDB();

  if (exams.length === 0) {
    listContainer.innerHTML = '<div class="empty-state">Chưa có kỳ kiểm tra nào được lưu.</div>';
    document.getElementById('examDetailContainer').innerHTML = `
      <div class="empty-state">Thầy hãy tạo kỳ kiểm tra mới từ mẫu thiết kế hoặc nạp file tọa độ .JSON ở cột bên trái.</div>
    `;
    return;
  }

  exams.sort((a, b) => b.id.localeCompare(a.id));

  if (!selectedExamId || !exams.some(e => e.id === selectedExamId)) {
    selectedExamId = exams[0].id;
  }

  listContainer.innerHTML = '';
  exams.forEach(exam => {
    const isSelected = exam.id === selectedExamId;
    const card = document.createElement('div');
    card.className = 'exam-item-card' + (isSelected ? ' selected' : '');
    card.onclick = () => {
      selectedExamId = exam.id;
      selectedMaDe = null;
      taiDanhSachKyThi();
    };

    const totalQuestions = exam.scoring.reduce((sum, s) => sum + s.count, 0);
    const maDeCount = Object.keys(exam.answerKeys || {}).length;
    card.innerHTML = `
      <div class="exam-item-title">${exam.name}</div>
      <div class="exam-item-meta">
        <span>Khổ ${exam.template.paperSize} • ${totalQuestions} câu • ${maDeCount} mã đề</span>
        <button class="btn-remove" onclick="event.stopPropagation(); xoaKyThi('${exam.id}')">Xóa</button>
      </div>
    `;
    listContainer.appendChild(card);
  });

  const currentExam = exams.find(e => e.id === selectedExamId);
  if (currentExam) {
    hienThiChiTietKyThi(currentExam);
  }
}

async function xoaKyThi(id) {
  if (!confirm('Thầy có chắc muốn xóa kỳ kiểm tra này khỏi bộ nhớ trình duyệt không?')) return;
  await xoaKyThiTrongDB(id);
  if (selectedExamId === id) {
    selectedExamId = null;
    selectedMaDe = null;
  }
  taiDanhSachKyThi();
}

function tenLoaiCauHoi(type) {
  if (type === 'MCQ') return 'Nhiều lựa chọn A, B, C, D';
  if (type === 'TF') return 'Đúng / Sai 4 ý a, b, c, d';
  if (type === 'SA') return 'Trả lời ngắn';
  return type;
}

let selectedGradeFilter = 'ALL';
let selectedAssignGrade = '';

function chuanHoaTenKhoi(raw) {
  const s = (raw || '').trim();
  if (!s) return '';
  const match = s.match(/^(?:khối\s*)?(\d{1,2})/i);
  if (match) return `Khối ${match[1]}`;
  return s;
}

function trichXuatKhoiTuLop(className) {
  const s = (className || '').trim();
  if (!s || s === 'Chưa rõ') return '';
  const match = s.match(/^(\d{1,2})/);
  if (match) return `Khối ${match[1]}`;
  const khoiMatch = s.match(/^khối\s*(\d{1,2})/i);
  if (khoiMatch) return `Khối ${khoiMatch[1]}`;
  return '';
}

function layTatCaKhoiChoKyThi(exam, allStudents) {
  const gradeSet = new Set();
  (allStudents || []).forEach(s => {
    const g = trichXuatKhoiTuLop(s.className);
    if (g) gradeSet.add(g);
  });
  Object.keys(exam.gradeMaDeMap || {}).forEach(g => {
    if (g && g.trim()) gradeSet.add(g.trim());
  });
  return Array.from(gradeSet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
}

function layKhoiCuaMaDe(exam, code) {
  const map = exam.gradeMaDeMap || {};
  const result = [];
  Object.keys(map).forEach(g => {
    if (Array.isArray(map[g]) && map[g].includes(code)) {
      result.push(g);
    }
  });
  return result;
}

async function hienThiChiTietKyThi(exam) {
  const container = document.getElementById('examDetailContainer');

  if (!exam.answerKeys || Object.keys(exam.answerKeys).length === 0) {
    exam.answerKeys = { '000': taoKhungDapAnRong(exam.template) };
  }
  if (!exam.gradeMaDeMap) {
    exam.gradeMaDeMap = {};
  }

  const allStudents = await layTatCaThiSinhTuDB();
  const allGrades = layTatCaKhoiChoKyThi(exam, allStudents);

  if (selectedGradeFilter !== 'ALL' && !allGrades.includes(selectedGradeFilter)) {
    selectedGradeFilter = 'ALL';
  }
  if (!selectedAssignGrade || !allGrades.includes(selectedAssignGrade)) {
    selectedAssignGrade = allGrades.length > 0 ? allGrades[0] : '';
  }

  const allMaDeList = Object.keys(exam.answerKeys);
  const maDeList = (selectedGradeFilter !== 'ALL' && Array.isArray(exam.gradeMaDeMap[selectedGradeFilter]))
    ? allMaDeList.filter(c => exam.gradeMaDeMap[selectedGradeFilter].includes(c))
    : allMaDeList;

  const activeListForSelect = maDeList.length > 0 ? maDeList : allMaDeList;
  if (!selectedMaDe || !allMaDeList.includes(selectedMaDe)) {
    selectedMaDe = activeListForSelect[0];
  } else if (maDeList.length > 0 && !maDeList.includes(selectedMaDe)) {
    selectedMaDe = maDeList[0];
  }

  let rowsHtml = '';
  let tongDiemToanBai = 0;

  exam.scoring.forEach((sec, idx) => {
    tongDiemToanBai += Number(sec.totalScore) || 0;
    const diemMoiCau = sec.count > 0 ? (sec.totalScore / sec.count) : 0;

    let ruleHtml = '';
    if (sec.type === 'MCQ' || sec.type === 'SA') {
      ruleHtml = `Mỗi câu đúng: <strong>${diemMoiCau.toFixed(3)}</strong> đ`;
    } else if (sec.type === 'TF') {
      ruleHtml = `
        <select id="tfMode_${idx}" onchange="capNhatThangDiemTam('${exam.id}')" style="margin-bottom: 4px;">
          <option value="progressive" ${sec.tfMode === 'progressive' ? 'selected' : ''}>Lũy tiến: 1 ý 10%, 2 ý 25%, 3 ý 50%, 4 ý 100%</option>
          <option value="equal" ${sec.tfMode === 'equal' ? 'selected' : ''}>Chia đều mỗi ý 25% điểm câu</option>
        </select>
        <div style="font-size: 12px; color: #374151;">Tối đa mỗi câu: <strong>${diemMoiCau.toFixed(3)}</strong> đ</div>
      `;
    }

    rowsHtml += `
      <tr>
        <td>
          <strong>${sec.title}</strong><br>
          <span class="badge-type">${tenLoaiCauHoi(sec.type)}</span>
        </td>
        <td style="text-align: center; font-weight: bold;">${sec.count} câu</td>
        <td style="width: 110px;">
          <input type="number" step="0.25" min="0" max="100" id="secScore_${idx}"
            value="${sec.totalScore}" oninput="capNhatThangDiemTam('${exam.id}')">
        </td>
        <td id="secDetail_${idx}">${ruleHtml}</td>
      </tr>
    `;
  });

  let maDePillsHtml = '';
  const listToRender = maDeList.length > 0 ? maDeList : [];
  if (listToRender.length === 0) {
    maDePillsHtml = `<span style="font-size: 12px; color: #b45309;">${selectedGradeFilter} chưa được gán mã đề nào. Hãy chọn mã đề ở khung bên dưới!</span>`;
  } else {
    listToRender.forEach(code => {
      const isActive = code === selectedMaDe;
      const assignedGrades = layKhoiCuaMaDe(exam, code);
      const gradeBadge = assignedGrades.length > 0
        ? `<span class="ma-de-class-badge">${assignedGrades.join(', ')}</span>`
        : '';
      const delBtn = allMaDeList.length > 1
        ? `<button class="ma-de-del" title="Xóa mã đề ${code}" onclick="event.stopPropagation(); xoaMaDe('${exam.id}', '${code}')">×</button>`
        : '';
      maDePillsHtml += `
        <div class="ma-de-pill ${isActive ? 'active' : ''}" onclick="chonMaDe('${exam.id}', '${code}')">
          <span>Mã đề ${code}</span>
          ${gradeBadge}
          ${delBtn}
        </div>
      `;
    });
  }

  let gradeFilterOpts = '<option value="ALL">Tất cả các khối</option>';
  allGrades.forEach(g => {
    const countG = (exam.gradeMaDeMap[g] || []).length;
    gradeFilterOpts += `<option value="${g}" ${selectedGradeFilter === g ? 'selected' : ''}>${g} (${countG} mã)</option>`;
  });

  let assignGradeOpts = '';
  allGrades.forEach(g => {
    assignGradeOpts += `<option value="${g}" ${selectedAssignGrade === g ? 'selected' : ''}>${g}</option>`;
  });

  const assignedForSelectedGrade = selectedAssignGrade ? (exam.gradeMaDeMap[selectedAssignGrade] || []) : [];
  let assignCheckboxesHtml = '';
  if (selectedAssignGrade) {
    allMaDeList.forEach(code => {
      const checked = assignedForSelectedGrade.includes(code) ? 'checked' : '';
      assignCheckboxesHtml += `
        <label class="class-made-check">
          <input type="checkbox" ${checked} onchange="capNhatGanMaDeChoKhoi('${exam.id}', '${selectedAssignGrade}', '${code}', this.checked)">
          <span>Mã ${code}</span>
        </label>
      `;
    });
  } else {
    assignCheckboxesHtml = '<span style="font-size: 12px; color: #64748b;">Nhập khối (VD: Khối 9, Khối 7) hoặc thêm danh sách thí sinh ở Tab 4 để gán mã đề.</span>';
  }

  const mappedGrades = Object.keys(exam.gradeMaDeMap).filter(g => (exam.gradeMaDeMap[g] || []).length > 0);
  let gradeSummaryHtml = '';
  if (mappedGrades.length > 0) {
    gradeSummaryHtml = '<div class="class-made-summary">' + mappedGrades.map(g => `
      <span class="class-made-tag">
        <strong>${g}:</strong> ${exam.gradeMaDeMap[g].join(', ')}
        <button type="button" title="Bỏ phân bổ ${g}" onclick="xoaKhoiKhoiMaDe('${exam.id}', '${g}')">×</button>
      </span>
    `).join('') + '</div>';
  }

  const currentAnswers = exam.answerKeys[selectedMaDe] || {};
  let answerBoardHtml = '';

  (exam.template.sections || []).forEach(sec => {
    const secKey = 'sec_' + sec.sectionIndex;
    const secAns = currentAnswers[secKey] || {};
    let innerHtml = '';

    if (sec.type === 'MCQ') {
      innerHtml += '<div class="mcq-grid">';
      for (let q = 1; q <= sec.count; q++) {
        const chosen = secAns[q] || '';
        const btns = ['A', 'B', 'C', 'D'].map(opt => {
          const selClass = chosen === opt ? 'selected' : '';
          return `<button type="button" class="bubble-btn ${selClass}"
            onclick="chonDapAnMCQ('${exam.id}', '${secKey}', ${q}, '${opt}')">${opt}</button>`;
        }).join('');

        innerHtml += `
          <div class="mcq-item">
            <span class="q-num-label">Câu ${q}:</span>
            ${btns}
          </div>
        `;
      }
      innerHtml += '</div>';
    }
    else if (sec.type === 'TF') {
      innerHtml += '<div class="tf-grid">';
      for (let q = 1; q <= sec.count; q++) {
        const qObj = secAns[q] || { a: '', b: '', c: '', d: '' };
        const subRows = ['a', 'b', 'c', 'd'].map(sub => {
          const val = qObj[sub] || '';
          return `
            <div class="tf-sub-row">
              <span style="font-weight: 600; font-size: 13px;">Ý ${sub}:</span>
              <div class="tf-btn-group">
                <button type="button" class="bubble-btn ${val === 'D' ? 'selected' : ''}"
                  onclick="chonDapAnTF('${exam.id}', '${secKey}', ${q}, '${sub}', 'D')">Đ</button>
                <button type="button" class="bubble-btn ${val === 'S' ? 'selected' : ''}"
                  onclick="chonDapAnTF('${exam.id}', '${secKey}', ${q}, '${sub}', 'S')">S</button>
              </div>
            </div>
          `;
        }).join('');

        innerHtml += `
          <div class="tf-card">
            <div class="tf-card-title">Câu ${q}</div>
            ${subRows}
          </div>
        `;
      }
      innerHtml += '</div>';
    }
    else if (sec.type === 'SA') {
      innerHtml += '<div class="sa-grid">';
      for (let q = 1; q <= sec.count; q++) {
        const val = secAns[q] || '';
        innerHtml += `
          <div class="sa-card">
            <div style="font-weight: bold; font-size: 13px; color: #1e40af;">Câu ${q}</div>
            <input type="text" class="sa-input" maxlength="4" value="${val}" placeholder="----"
              oninput="nhapDapAnSA('${exam.id}', '${secKey}', ${q}, this)">
            <div class="sa-hint">Tối đa 4 ký tự: số, dấu - hoặc ,</div>
          </div>
        `;
      }
      innerHtml += '</div>';
    }

    answerBoardHtml += `
      <div class="answer-section-box">
        <div class="answer-section-title">${sec.title}</div>
        ${innerHtml}
      </div>
    `;
  });

  container.innerHTML = `
    <h2>1. Thang điểm bài kiểm tra: ${exam.name}</h2>
    <table class="scoring-table">
      <thead>
        <tr>
          <th>Phần thi</th>
          <th style="text-align: center;">Số lượng</th>
          <th>Tổng điểm</th>
          <th>Quy tắc tính điểm</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="summary-score-box">
      <span>TỔNG ĐIỂM TRẮC NGHIỆM: <span id="totalScoreDisplay" style="font-size: 17px;">${tongDiemToanBai.toFixed(2)}</span> điểm</span>
      <button class="btn-save-db" onclick="luuCauHinhThangDiem('${exam.id}')">Lưu thang điểm</button>
    </div>

    <h2 style="margin-top: 24px;">
      <span>2. Quản lý Mã đề & Đáp án chuẩn</span>
      <div style="display: flex; flex-wrap: wrap; gap: 8px;">
        <label class="btn-add" style="background-color: #7c3aed; margin: 0; cursor: pointer;">
          Quét phiếu đáp án mẫu
          <input type="file" accept="image/*" style="display: none;" onchange="xuLyQuetPhieuDapAnMau(event, '${exam.id}')">
        </label>
        <button class="btn-add" onclick="themMaDeMoi('${exam.id}')">+ Thêm mã đề</button>
      </div>
    </h2>

    <div class="ma-de-bar">
      <span style="font-size: 13px; font-weight: 600; color: #374151;">Lọc theo khối:</span>
      <select onchange="chuyenBoLocKhoiMaDe('${exam.id}', this.value)" style="width: auto; min-width: 150px; padding: 5px 8px; font-size: 12px;">
        ${gradeFilterOpts}
      </select>
      <span style="font-size: 13px; font-weight: 600; color: #374151;">Chọn mã đề đang nhập:</span>
      ${maDePillsHtml}
    </div>

    <div class="class-made-panel">
      <div class="class-made-header">
        <strong>Phân bổ mã đề theo khối lớp:</strong>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
          <select id="assignGradeSelect" onchange="chonKhoiGanMaDe('${exam.id}', this.value)" style="width: auto; min-width: 110px; padding: 4px 8px; font-size: 12px;">
            ${assignGradeOpts || '<option value="">-- Chưa có khối --</option>'}
          </select>
          <input type="text" id="newGradeMaDeInput" placeholder="Thêm khối (VD: 9, Khối 7)" style="width: 150px; padding: 4px 8px; font-size: 12px;">
          <button type="button" class="btn-add" style="padding: 5px 10px; font-size: 12px;" onclick="themKhoiChoMaDe('${exam.id}')">+ Thêm khối</button>
        </div>
      </div>
      <div class="class-made-checks">
        ${assignCheckboxesHtml}
      </div>
      ${gradeSummaryHtml}
    </div>

    <div style="margin-bottom: 10px; font-size: 13px; color: #059669; font-weight: 600;">
      Đang nhập đáp án cho Mã đề ${selectedMaDe} - Mọi thao tác bấm đều được tự động lưu ngay lập tức!
    </div>

    ${answerBoardHtml}
  `;
}

async function xuLyQuetPhieuDapAnMau(event, examId) {
  const file = event.target.files[0];
  if (!file) return;

  if (!isCvReady) {
    alert('Lõi xử lý ảnh OpenCV.js chưa sẵn sàng, thầy chờ trạng thái chuyển sang màu xanh rồi thử lại nhé!');
    event.target.value = '';
    return;
  }

  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  try {
    const sourceCanvas = await taiAnhLenCanvas(file);
    const extracted = trichXuatAnhPhieuDaKeoPhang(sourceCanvas, exam.template);
    if (!extracted.success) {
      alert('Không quét được phiếu đáp án mẫu: ' + extracted.errorMsg);
      event.target.value = '';
      return;
    }

    const { warpedThresh, warpedGray, warpedBg, dstWidth, dstHeight } = extracted;
    const omrSource = (warpedGray && warpedBg)
      ? { binary: warpedThresh, gray: warpedGray, bg: warpedBg }
      : warpedThresh;
    const template = exam.template;

    // Đọc mã đề trên phiếu mẫu nếu có
    let readMaDe = '';
    if (template.maDe && template.maDe.length > 0) {
      template.maDe.forEach(colBubbles => {
        const measured = colBubbles.map(b => ({
          item: b,
          ratio: doDoDamOTron(omrSource, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth)
        }));
        const res = xacDinhLuaChonTrongNhom(measured);
        readMaDe += (res.status === 'OK' && res.chosen) ? res.chosen.value : '?';
      });
    }

    let targetCode = selectedMaDe;
    if (readMaDe && !readMaDe.includes('?')) {
      targetCode = readMaDe;
    }

    const newKeyObj = taoKhungDapAnRong(template);
    (template.sections || []).forEach(sec => {
      const secKey = 'sec_' + sec.sectionIndex;
      if (sec.type === 'MCQ') {
        sec.questions.forEach(q => {
          const measured = q.bubbles.map(b => ({
            item: b,
            ratio: doDoDamOTron(omrSource, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth)
          }));
          const res = xacDinhLuaChonTrongNhom(measured);
          if (res.status === 'OK' && res.chosen) {
            newKeyObj[secKey][q.qNum] = res.chosen.option;
          }
        });
      } else if (sec.type === 'TF') {
        sec.questions.forEach(q => {
          q.subQuestions.forEach(sq => {
            const measured = sq.bubbles.map(b => ({
              item: b,
              ratio: doDoDamOTron(omrSource, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth)
            }));
            const res = xacDinhLuaChonTrongNhom(measured);
            if (res.status === 'OK' && res.chosen) {
              newKeyObj[secKey][q.qNum][sq.sub] = res.chosen.option;
            }
          });
        });
      } else if (sec.type === 'SA') {
        sec.questions.forEach(q => {
          let str = '';
          q.columns.forEach(colBubbles => {
            const measured = colBubbles.map(b => ({
              item: b,
              ratio: doDoDamOTron(omrSource, b.nx * dstWidth, b.ny * dstHeight, b.nr * dstWidth)
            }));
            const res = xacDinhLuaChonTrongNhom(measured);
            if (res.status === 'OK' && res.chosen) {
              str += res.chosen.value;
            }
          });
          newKeyObj[secKey][q.qNum] = str;
        });
      }
    });

    warpedThresh.delete();
    if (warpedGray) warpedGray.delete();
    if (warpedBg) warpedBg.delete();
    exam.answerKeys[targetCode] = newKeyObj;
    await luuKyThiVaoDB(exam);
    selectedMaDe = targetCode;
    event.target.value = '';
    alert(`Đã nhận diện và nạp xong đáp án cho Mã đề ${targetCode} từ phiếu mẫu! Thầy kiểm tra lại các nút màu xanh bên dưới nhé.`);
    taiDanhSachKyThi();
  } catch (err) {
    alert('Lỗi khi quét phiếu mẫu: ' + err.message);
    event.target.value = '';
  }
}

async function themMaDeMoi(examId) {
  const code = prompt('Nhập mã đề gồm 3 chữ số (ví dụ: 101, 102, 201):');
  if (!code) return;
  const cleanCode = code.trim().slice(0, 3).padStart(3, '0');

  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  if (exam.answerKeys[cleanCode]) {
    alert(`Mã đề ${cleanCode} đã tồn tại!`);
    selectedMaDe = cleanCode;
    hienThiChiTietKyThi(exam);
    return;
  }

  exam.answerKeys[cleanCode] = taoKhungDapAnRong(exam.template);
  await luuKyThiVaoDB(exam);
  selectedMaDe = cleanCode;
  taiDanhSachKyThi();
}

async function chonMaDe(examId, code) {
  selectedMaDe = code;
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (exam) hienThiChiTietKyThi(exam);
}

async function xoaMaDe(examId, code) {
  if (!confirm(`Thầy muốn xóa toàn bộ đáp án của Mã đề ${code}?`)) return;
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  delete exam.answerKeys[code];
  if (exam.gradeMaDeMap) {
    Object.keys(exam.gradeMaDeMap).forEach(g => {
      if (Array.isArray(exam.gradeMaDeMap[g])) {
        exam.gradeMaDeMap[g] = exam.gradeMaDeMap[g].filter(c => c !== code);
      }
    });
  }
  if (selectedMaDe === code) {
    selectedMaDe = Object.keys(exam.answerKeys)[0];
  }
  await luuKyThiVaoDB(exam);
  taiDanhSachKyThi();
}

async function chuyenBoLocKhoiMaDe(examId, gradeName) {
  selectedGradeFilter = gradeName;
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (exam) hienThiChiTietKyThi(exam);
}

async function chonKhoiGanMaDe(examId, gradeName) {
  selectedAssignGrade = gradeName;
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (exam) hienThiChiTietKyThi(exam);
}

async function themKhoiChoMaDe(examId) {
  const input = document.getElementById('newGradeMaDeInput');
  const cleanGrade = chuanHoaTenKhoi(input ? input.value : '');
  if (!cleanGrade) {
    alert('Vui lòng nhập tên khối (ví dụ: 9, Khối 7).');
    return;
  }

  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  if (!exam.gradeMaDeMap) exam.gradeMaDeMap = {};
  if (!exam.gradeMaDeMap[cleanGrade]) {
    exam.gradeMaDeMap[cleanGrade] = [];
  }
  selectedAssignGrade = cleanGrade;
  await luuKyThiVaoDB(exam);
  hienThiChiTietKyThi(exam);
}

async function capNhatGanMaDeChoKhoi(examId, gradeName, code, isChecked) {
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  if (!exam.gradeMaDeMap) exam.gradeMaDeMap = {};
  if (!Array.isArray(exam.gradeMaDeMap[gradeName])) exam.gradeMaDeMap[gradeName] = [];

  if (isChecked) {
    if (!exam.gradeMaDeMap[gradeName].includes(code)) {
      exam.gradeMaDeMap[gradeName].push(code);
      exam.gradeMaDeMap[gradeName].sort();
    }
  } else {
    exam.gradeMaDeMap[gradeName] = exam.gradeMaDeMap[gradeName].filter(c => c !== code);
  }

  await luuKyThiVaoDB(exam);
  hienThiChiTietKyThi(exam);
}

async function xoaKhoiKhoiMaDe(examId, gradeName) {
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam || !exam.gradeMaDeMap) return;

  delete exam.gradeMaDeMap[gradeName];
  if (selectedGradeFilter === gradeName) selectedGradeFilter = 'ALL';
  await luuKyThiVaoDB(exam);
  hienThiChiTietKyThi(exam);
}

async function chonDapAnMCQ(examId, secKey, qNum, option) {
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  const currentVal = exam.answerKeys[selectedMaDe][secKey][qNum];
  exam.answerKeys[selectedMaDe][secKey][qNum] = (currentVal === option) ? '' : option;

  await luuKyThiVaoDB(exam);
  hienThiChiTietKyThi(exam);
}

async function chonDapAnTF(examId, secKey, qNum, subKey, option) {
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  if (!exam.answerKeys[selectedMaDe][secKey][qNum]) {
    exam.answerKeys[selectedMaDe][secKey][qNum] = { a: '', b: '', c: '', d: '' };
  }

  const currentVal = exam.answerKeys[selectedMaDe][secKey][qNum][subKey];
  exam.answerKeys[selectedMaDe][secKey][qNum][subKey] = (currentVal === option) ? '' : option;

  await luuKyThiVaoDB(exam);
  hienThiChiTietKyThi(exam);
}

async function nhapDapAnSA(examId, secKey, qNum, inputEl) {
  const sanitized = inputEl.value.replace(/[^0-9\-,]/g, '').slice(0, 4);
  inputEl.value = sanitized;

  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  exam.answerKeys[selectedMaDe][secKey][qNum] = sanitized;
  await luuKyThiVaoDB(exam);
}

async function capNhatThangDiemTam(examId) {
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  let sum = 0;
  exam.scoring.forEach((sec, idx) => {
    const val = parseFloat(document.getElementById(`secScore_${idx}`).value) || 0;
    sum += val;
    const diemMoiCau = sec.count > 0 ? (val / sec.count) : 0;
    const detailCell = document.getElementById(`secDetail_${idx}`);

    if (sec.type === 'MCQ' || sec.type === 'SA') {
      detailCell.innerHTML = `Mỗi câu đúng: <strong>${diemMoiCau.toFixed(3)}</strong> đ`;
    } else if (sec.type === 'TF') {
      const modeEl = document.getElementById(`tfMode_${idx}`);
      const modeVal = modeEl ? modeEl.value : 'progressive';
      detailCell.innerHTML = `
        <select id="tfMode_${idx}" onchange="capNhatThangDiemTam('${exam.id}')" style="margin-bottom: 4px;">
          <option value="progressive" ${modeVal === 'progressive' ? 'selected' : ''}>Lũy tiến: 1 ý 10%, 2 ý 25%, 3 ý 50%, 4 ý 100%</option>
          <option value="equal" ${modeVal === 'equal' ? 'selected' : ''}>Chia đều mỗi ý 25% điểm câu</option>
        </select>
        <div style="font-size: 12px; color: #374151;">Tối đa mỗi câu: <strong>${diemMoiCau.toFixed(3)}</strong> đ</div>
      `;
    }
  });

  document.getElementById('totalScoreDisplay').textContent = sum.toFixed(2);
}

async function luuCauHinhThangDiem(examId) {
  const exams = await layTatCaKyThiTuDB();
  const exam = exams.find(e => e.id === examId);
  if (!exam) return;

  exam.scoring.forEach((sec, idx) => {
    const val = parseFloat(document.getElementById(`secScore_${idx}`).value) || 0;
    sec.totalScore = val;
    if (sec.type === 'TF') {
      const modeEl = document.getElementById(`tfMode_${idx}`);
      if (modeEl) sec.tfMode = modeEl.value;
    }
  });

  await luuKyThiVaoDB(exam);
  alert('Đã lưu cấu hình thang điểm thành công!');
  taiDanhSachKyThi();
}

