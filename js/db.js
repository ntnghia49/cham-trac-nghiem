// PHẦN 1: QUẢN LÝ CƠ SỞ DỮ LIỆU INDEXEDDB
// =========================================================================
const DB_NAME = 'UngDungChamTracNghiemDB';
const DB_VERSION = 2;
let db = null;
let selectedExamId = null;
let selectedMaDe = null;
let lastGradedResult = null;

function khoiTaoDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = function(event) {
      const database = event.target.result;
      if (!database.objectStoreNames.contains('exams')) {
        database.createObjectStore('exams', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('students')) {
        database.createObjectStore('students', { keyPath: 'sbd' });
      }
      if (!database.objectStoreNames.contains('results')) {
        database.createObjectStore('results', { keyPath: 'id' });
      }
    };
    request.onsuccess = function(event) {
      db = event.target.result;
      resolve(db);
    };
    request.onerror = function(event) {
      reject(event.target.error);
    };
  });
}

function luuKyThiVaoDB(examObj) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['exams'], 'readwrite');
    const store = tx.objectStore('exams');
    const req = store.put(examObj);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

function layTatCaKyThiTuDB() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['exams'], 'readonly');
    const store = tx.objectStore('exams');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function xoaKyThiTrongDB(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['exams'], 'readwrite');
    const store = tx.objectStore('exams');
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

function luuDanhSachThiSinhVaoDB(studentList) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['students'], 'readwrite');
    const store = tx.objectStore('students');
    studentList.forEach(st => store.put(st));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

function layTatCaThiSinhTuDB() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['students'], 'readonly');
    const store = tx.objectStore('students');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function xoaTatCaThiSinhTrongDB() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['students'], 'readwrite');
    const store = tx.objectStore('students');
    const req = store.clear();
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

function luuKetQuaChamVaoDB(resultObj) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['results'], 'readwrite');
    const store = tx.objectStore('results');
    const req = store.put(resultObj);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

function layTatCaKetQuaChamTuDB() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['results'], 'readonly');
    const store = tx.objectStore('results');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function xoaMotKetQuaTrongDB(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['results'], 'readwrite');
    const store = tx.objectStore('results');
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

async function xuatSaoLuuDuLieu() {
  try {
    const [exams, students, results] = await Promise.all([
      layTatCaKyThiTuDB(),
      layTatCaThiSinhTuDB(),
      layTatCaKetQuaChamTuDB()
    ]);

    const payload = {
      app: 'UngDungChamTracNghiem',
      version: 1,
      exportedAt: new Date().toISOString(),
      exams,
      students,
      results
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateTag = new Date().toISOString().slice(0, 10);

    const a = document.createElement('a');
    a.href = url;
    a.download = `SaoLuu_ChamTracNghiem_${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    alert(`Đã xuất sao lưu thành công!\n- Kỳ thi: ${exams.length}\n- Thí sinh: ${students.length}\n- Bài chấm: ${results.length}`);
  } catch (err) {
    alert('Lỗi khi sao lưu dữ liệu: ' + err.message);
  }
}

async function nhapKhoiPhucDuLieu(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (!data || (!Array.isArray(data.exams) && !Array.isArray(data.students) && !Array.isArray(data.results))) {
      alert('Tệp JSON không đúng định dạng sao lưu của ứng dụng!');
      return;
    }

    const exams = Array.isArray(data.exams) ? data.exams : [];
    const students = Array.isArray(data.students) ? data.students : [];
    const results = Array.isArray(data.results) ? data.results : [];

    const xacNhan = confirm(
      `Tìm thấy trong tệp sao lưu:\n` +
      `- Kỳ thi: ${exams.length}\n` +
      `- Thí sinh: ${students.length}\n` +
      `- Kết quả chấm: ${results.length}\n\n` +
      `Nhấn OK để tiếp tục khôi phục.`
    );
    if (!xacNhan) return;

    const xoaCu = confirm(
      'Bạn có muốn XÓA SẠCH dữ liệu hiện tại trên máy trước khi khôi phục không?\n' +
      '• OK: Thay thế hoàn toàn bằng tệp sao lưu\n' +
      '• Cancel: Gộp thêm vào dữ liệu đang có'
    );

    await new Promise((resolve, reject) => {
      const tx = db.transaction(['exams', 'students', 'results'], 'readwrite');
      const examStore = tx.objectStore('exams');
      const studentStore = tx.objectStore('students');
      const resultStore = tx.objectStore('results');

      if (xoaCu) {
        examStore.clear();
        studentStore.clear();
        resultStore.clear();
      }

      exams.forEach(item => { if (item && item.id !== undefined) examStore.put(item); });
      students.forEach(item => { if (item && item.sbd !== undefined) studentStore.put(item); });
      results.forEach(item => { if (item && item.id !== undefined) resultStore.put(item); });

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });

    if (typeof taiDanhSachKyThi === 'function') await taiDanhSachKyThi();
    if (typeof napDanhSachKyThiChoTabQuet === 'function') await napDanhSachKyThiChoTabQuet();
    if (typeof khoiTaoDuLieuTabKetQua === 'function') await khoiTaoDuLieuTabKetQua();

    alert('Khôi phục dữ liệu thành công!');
  } catch (err) {
    alert('Không thể đọc tệp sao lưu: ' + err.message);
  }
}

function laThietBiDienThoai() {
  return window.innerWidth <= 768;
}

function chuyenTab(tabId) {
  if (laThietBiDienThoai() && tabId === 'tabDesign') {
    tabId = 'tabScan';
  }

  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

  document.getElementById(tabId).classList.add('active');
  if (tabId === 'tabDesign') {
    document.getElementById('btnTabDesign').classList.add('active');
  } else if (tabId === 'tabExams') {
    document.getElementById('btnTabExams').classList.add('active');
    taiDanhSachKyThi();
  } else if (tabId === 'tabScan') {
    document.getElementById('btnTabScan').classList.add('active');
    napDanhSachKyThiChoTabQuet();
  } else if (tabId === 'tabResults') {
    document.getElementById('btnTabResults').classList.add('active');
    khoiTaoDuLieuTabKetQua();
  }
}

