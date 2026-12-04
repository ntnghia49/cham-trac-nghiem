// PHẦN 5: QUẢN LÝ DANH SÁCH LỚP, BẢNG ĐIỂM & XUẤT EXCEL - CHẶNG 4
// =========================================================================
function taiFileMauDanhSachExcel() {
  if (typeof XLSX === 'undefined') {
    alert('Thư viện Excel chưa tải xong, thầy thử lại sau giây lát!');
    return;
  }
  const sampleData = [
    { 'Số báo danh': '090101', 'Họ và tên': 'Nguyễn Văn An', 'Lớp': '9A1' },
    { 'Số báo danh': '090102', 'Họ và tên': 'Trần Thị Bình', 'Lớp': '9A1' },
    { 'Số báo danh': '090201', 'Họ và tên': 'Lê Hoàng Cường', 'Lớp': '9A2' }
  ];
  const ws = XLSX.utils.json_to_sheet(sampleData);
  ws['!cols'] = [{ wch: 16 }, { wch: 28 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSachThiSinh');
  XLSX.writeFile(wb, 'Mau_Danh_Sach_Thi_Sinh.xlsx');
}

function chuanHoaSbd(raw) {
  const digits = String(raw || '').trim();
  if (!digits) return '';
  return digits.length < 6 ? digits.padStart(6, '0') : digits.slice(0, 6);
}

function nhapDanhSachTuExcel(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (typeof XLSX === 'undefined') {
    alert('Chưa tải được thư viện đọc Excel!');
    return;
  }

  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

      const studentsToSave = [];
      rows.forEach(row => {
        const keys = Object.keys(row);
        const sbdKey = keys.find(k => /sbd|báo danh|bao danh|mã hs/i.test(k)) || keys[0];
        const nameKey = keys.find(k => /tên|ten|họ/i.test(k)) || keys[1];
        const classKey = keys.find(k => /lớp|lop/i.test(k)) || keys[2];

        const sbd = chuanHoaSbd(row[sbdKey]);
        const fullName = String(row[nameKey] || '').trim();
        const className = String(row[classKey] || '').trim() || 'Chung';

        if (sbd && fullName) {
          studentsToSave.push({ sbd, fullName, className });
        }
      });

      if (studentsToSave.length === 0) {
        alert('Không tìm thấy dữ liệu thí sinh hợp lệ trong file. Thầy kiểm tra lại các cột Số báo danh, Họ và tên, Lớp nhé!');
        return;
      }

      await luuDanhSachThiSinhVaoDB(studentsToSave);
      event.target.value = '';
      alert(`Đã nhập thành công ${studentsToSave.length} thí sinh vào hệ thống!`);
      taiDanhSachThiSinhUI();
    } catch (err) {
      alert('Lỗi khi đọc file Excel: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

async function nhapDanhSachTuVanBan() {
  const rawText = document.getElementById('quickPasteRoster').value.trim();
  if (!rawText) {
    alert('Thầy hãy dán danh sách thí sinh vào ô trước nhé!');
    return;
  }

  const lines = rawText.split(/\r?\n/);
  const studentsToSave = [];

  lines.forEach(line => {
    const parts = line.split(/\t|,|;/).map(p => p.trim());
    if (parts.length >= 2) {
      const sbd = chuanHoaSbd(parts[0]);
      const fullName = parts[1];
      const className = parts[2] || 'Chung';
      if (sbd && fullName) {
        studentsToSave.push({ sbd, fullName, className });
      }
    }
  });

  if (studentsToSave.length === 0) {
    alert('Chưa nhận diện được dòng dữ liệu nào hợp lệ.');
    return;
  }

  await luuDanhSachThiSinhVaoDB(studentsToSave);
  document.getElementById('quickPasteRoster').value = '';
  alert(`Đã lưu ${studentsToSave.length} thí sinh!`);
  taiDanhSachThiSinhUI();
}

async function taiDanhSachThiSinhUI() {
  const students = await layTatCaThiSinhTuDB();
  students.sort((a, b) => a.sbd.localeCompare(b.sbd));

  document.getElementById('totalStudentsBadge').textContent = students.length;
  const tbody = document.getElementById('rosterTableBody');

  if (students.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align: center; color: #64748b;">Chưa có dữ liệu thí sinh</td></tr>';
    return;
  }

  tbody.innerHTML = students.map(st => `
    <tr>
      <td><strong>${st.sbd}</strong></td>
      <td>${st.fullName}</td>
      <td>${st.className}</td>
    </tr>
  `).join('');
}

async function xoaToanBoDanhSachThiSinh() {
  if (!confirm('Thầy có chắc muốn xóa toàn bộ danh sách thí sinh đã nhập không?')) return;
  await xoaTatCaThiSinhTrongDB();
  taiDanhSachThiSinhUI();
}

async function khoiTaoDuLieuTabKetQua() {
  await taiDanhSachThiSinhUI();

  const examSelect = document.getElementById('filterExamSelect');
  const exams = await layTatCaKyThiTuDB();
  const allResults = await layTatCaKetQuaChamTuDB();

  examSelect.innerHTML = '<option value="ALL">Tất cả kỳ kiểm tra</option>';
  exams.sort((a, b) => b.id.localeCompare(a.id));
  exams.forEach(ex => {
    const opt = document.createElement('option');
    opt.value = ex.id;
    opt.textContent = ex.name;
    examSelect.appendChild(opt);
  });

  const students = await layTatCaThiSinhTuDB();
  const classSet = new Set();
  students.forEach(s => { if (s.className) classSet.add(s.className); });
  allResults.forEach(r => { if (r.className && r.className !== 'Chưa rõ') classSet.add(r.className); });

  const classSelect = document.getElementById('filterClassSelect');
  classSelect.innerHTML = '<option value="ALL">Tất cả các lớp</option>';
  Array.from(classSet).sort().forEach(cls => {
    const opt = document.createElement('option');
    opt.value = cls;
    opt.textContent = `Lớp ${cls}`;
    classSelect.appendChild(opt);
  });

  taiBangDiemTongHop();
}

async function layKetQuaDaLoc() {
  const examFilter = document.getElementById('filterExamSelect').value;
  const classFilter = document.getElementById('filterClassSelect').value;
  const allResults = await layTatCaKetQuaChamTuDB();
  const allStudents = await layTatCaThiSinhTuDB();

  const enriched = allResults.map(r => {
    const st = allStudents.find(s => s.sbd === r.sbd);
    return {
      ...r,
      fullName: st ? st.fullName : r.fullName,
      className: st ? st.className : r.className
    };
  });

  return enriched
    .filter(r => examFilter === 'ALL' || r.examId === examFilter)
    .filter(r => classFilter === 'ALL' || r.className === classFilter)
    .sort((a, b) => a.sbd.localeCompare(b.sbd));
}

async function taiBangDiemTongHop() {
  const filtered = await layKetQuaDaLoc();
  const tbody = document.getElementById('gradebookTableBody');
  const statsBox = document.getElementById('gradeSummaryStats');

  if (filtered.length === 0) {
    statsBox.innerHTML = '';
    tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: #64748b;">Chưa có bài làm nào khớp với bộ lọc hiện tại</td></tr>';
    return;
  }

  const scores = filtered.map(r => Number(r.score) || 0);
  const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const maxScore = Math.max(...scores);
  const minScore = Math.min(...scores);
  const passCount = filtered.filter(r => r.score >= (r.maxScore * 0.5)).length;
  const passRate = ((passCount / filtered.length) * 100).toFixed(1);

  statsBox.innerHTML = `
    <div class="mini-stat-card">
      <div class="mini-stat-title">Tổng số bài</div>
      <div class="mini-stat-num">${filtered.length}</div>
    </div>
    <div class="mini-stat-card">
      <div class="mini-stat-title">Điểm trung bình</div>
      <div class="mini-stat-num" style="color: #0f766e;">${avgScore.toFixed(2)}</div>
    </div>
    <div class="mini-stat-card">
      <div class="mini-stat-title">Cao nhất / Thấp nhất</div>
      <div class="mini-stat-num">${maxScore.toFixed(2)} / ${minScore.toFixed(2)}</div>
    </div>
    <div class="mini-stat-card">
      <div class="mini-stat-title">Tỷ lệ từ Trung bình trở lên</div>
      <div class="mini-stat-num" style="color: #15803d;">${passRate}%</div>
    </div>
  `;

  tbody.innerHTML = filtered.map((r, idx) => {
    const secSummary = (r.sectionScores || [])
      .map((s, i) => `P${i + 1}: <strong>${s.earned}</strong>`)
      .join(' | ');

    return `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td><strong>${r.sbd}</strong></td>
        <td>${r.fullName}</td>
        <td>${r.className}</td>
        <td><span class="badge-type">${r.maDe}</span></td>
        <td style="font-size: 12px;">${secSummary}</td>
        <td><strong style="font-size: 15px; color: #15803d;">${r.score.toFixed(2)}</strong> / ${r.maxScore}</td>
        <td style="font-size: 11px; color: #64748b;">${r.timestamp || ''}</td>
        <td style="text-align: center;">
          <button class="btn-remove" onclick="xoaMotBaiCham('${r.id}')">X</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function xoaMotBaiCham(id) {
  if (!confirm('Thầy muốn xóa kết quả bài chấm này?')) return;
  await xoaMotKetQuaTrongDB(id);
  taiBangDiemTongHop();
}

async function xoaKetQuaTheoBoLoc() {
  const filtered = await layKetQuaDaLoc();
  if (filtered.length === 0) return;
  if (!confirm(`Thầy có chắc muốn xóa toàn bộ ${filtered.length} bài chấm đang hiển thị không?`)) return;

  for (const r of filtered) {
    await xoaMotKetQuaTrongDB(r.id);
  }
  taiBangDiemTongHop();
}

async function xuatBangDiemExcel() {
  if (typeof XLSX === 'undefined') {
    alert('Chưa tải được thư viện xuất Excel!');
    return;
  }

  const filtered = await layKetQuaDaLoc();
  if (filtered.length === 0) {
    alert('Chưa có dữ liệu điểm để xuất!');
    return;
  }

  const summaryRows = filtered.map((r, idx) => {
    const rowObj = {
      'STT': idx + 1,
      'Số báo danh': r.sbd,
      'Họ và tên': r.fullName,
      'Lớp': r.className,
      'Kỳ kiểm tra': r.examName,
      'Mã đề': r.maDe
    };
    (r.sectionScores || []).forEach((sec, sIdx) => {
      rowObj[`Điểm Phần ${sIdx + 1}`] = sec.earned;
    });
    rowObj['Tổng điểm'] = r.score;
    rowObj['Thang điểm'] = r.maxScore;
    rowObj['Thời gian chấm'] = r.timestamp || '';
    return rowObj;
  });

  const detailRows = [];
  filtered.forEach(r => {
    (r.details || []).forEach(d => {
      detailRows.push({
        'Số báo danh': r.sbd,
        'Họ và tên': r.fullName,
        'Lớp': r.className,
        'Mã đề': r.maDe,
        'Phần thi': d.section,
        'Câu': d.qNum,
        'Thí sinh chọn': d.studentAns,
        'Đáp án chuẩn': d.correctAns,
        'Điểm câu': d.earned
      });
    });
  });

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(summaryRows);
  ws1['!cols'] = [
    { wch: 6 }, { wch: 14 }, { wch: 26 }, { wch: 10 },
    { wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 14 },
    { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 20 }
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Bang_Diem_Tong_Hop');

  if (detailRows.length > 0) {
    const ws2 = XLSX.utils.json_to_sheet(detailRows);
    XLSX.utils.book_append_sheet(wb, ws2, 'Chi_Tiet_Tung_Cau');
  }

  const fileName = 'BangDiem_' + taoTenFileAnToan(filtered[0].examName) + '.xlsx';
  XLSX.writeFile(wb, fileName);
}

async function xuatBangDiemCSV() {
  const filtered = await layKetQuaDaLoc();
  if (filtered.length === 0) {
    alert('Chưa có dữ liệu điểm để xuất!');
    return;
  }

  const headers = ['STT', 'SBD', 'Ho va ten', 'Lop', 'Ky kiem tra', 'Ma de', 'Tong diem', 'Thang diem', 'Thoi gian'];
  const lines = [headers.join(',')];

  filtered.forEach((r, idx) => {
    const row = [
      idx + 1,
      `"${r.sbd}"`,
      `"${r.fullName.replace(/"/g, '""')}"`,
      `"${r.className}"`,
      `"${r.examName.replace(/"/g, '""')}"`,
      `"${r.maDe}"`,
      r.score,
      r.maxScore,
      `"${r.timestamp || ''}"`
    ];
    lines.push(row.join(','));
  });

  const csvContent = '\uFEFF' + lines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = 'BangDiem_' + taoTenFileAnToan(filtered[0].examName) + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
