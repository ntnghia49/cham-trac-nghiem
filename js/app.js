// =========================================================================
// PHẦN 0: CÀI ĐẶT ỨNG DỤNG PWA & ĐĂNG KÝ SERVICE WORKER
// =========================================================================
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const installBtn = document.getElementById('btnInstallPwa');
  if (installBtn) installBtn.style.display = 'inline-block';
});

async function caiDatUngDungPwa() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  if (outcome === 'accepted') {
    document.getElementById('btnInstallPwa').style.display = 'none';
  }
  deferredInstallPrompt = null;
}

function dangKyServiceWorker() {
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// =========================================================================
// HỆ THỐNG NẠP OPENCV.JS ĐA NGUỒN CDN + XỬ LÝ KHỞI TẠO CHẮC CHẮN
// =========================================================================
let isCvReady = false;
let cvCheckTimer = null;

const OPENCV_CDN_LIST = [
  {
    name: 'jsDelivr CDN',
    url: 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.9.0-release.2/dist/opencv.js'
  },
  {
    name: 'UNPKG CDN',
    url: 'https://unpkg.com/@techstark/opencv-js@4.9.0-release.2/dist/opencv.js'
  },
  {
    name: 'OpenCV Official',
    url: 'https://docs.opencv.org/4.8.0/opencv.js'
  }
];

function danhDauOpenCvSanSang() {
  if (isCvReady) return;
  isCvReady = true;
  if (cvCheckTimer) clearInterval(cvCheckTimer);

  const badge = document.getElementById('cvStatusBadge');
  badge.textContent = 'Lõi xử lý ảnh OpenCV.js: Sẵn sàng';
  badge.classList.remove('error');
  badge.classList.add('ready');

  const retryBtn = document.getElementById('btnRetryCv');
  if (retryBtn) retryBtn.style.display = 'none';
}

function batDauTheoDoiOpenCv() {
  if (cvCheckTimer) clearInterval(cvCheckTimer);
  cvCheckTimer = setInterval(async () => {
    if (typeof cv !== 'undefined') {
      if (cv instanceof Promise) {
        try {
          window.cv = await cv;
          if (window.cv && window.cv.Mat) danhDauOpenCvSanSang();
        } catch (e) {}
      } else if (cv.Mat) {
        danhDauOpenCvSanSang();
      }
    }
  }, 300);
}

function taiOpenCvTuCdn(index) {
  if (isCvReady) return;

  const badge = document.getElementById('cvStatusBadge');
  if (index >= OPENCV_CDN_LIST.length) {
    badge.textContent = 'Không tải được OpenCV từ Internet. Thầy kiểm tra mạng hoặc nạp tệp opencv.js từ máy.';
    badge.classList.add('error');
    return;
  }

  const source = OPENCV_CDN_LIST[index];
  badge.classList.remove('error');
  badge.textContent = `Đang tải lõi OpenCV.js từ ${source.name} (${index + 1}/${OPENCV_CDN_LIST.length})...`;

  const oldScript = document.getElementById('opencvDynamicScript');
  if (oldScript) oldScript.remove();

  window.Module = {
    onRuntimeInitialized: function() {
      danhDauOpenCvSanSang();
    }
  };

  const script = document.createElement('script');
  script.id = 'opencvDynamicScript';
  script.async = true;
  script.src = source.url;

  const timeoutGuard = setTimeout(() => {
    if (!isCvReady) {
      script.onerror = null;
      taiOpenCvTuCdn(index + 1);
    }
  }, 12000);

  script.onload = function() {
    clearTimeout(timeoutGuard);
    batDauTheoDoiOpenCv();
  };

  script.onerror = function() {
    clearTimeout(timeoutGuard);
    if (!isCvReady) {
      taiOpenCvTuCdn(index + 1);
    }
  };

  document.head.appendChild(script);
}

function napOpenCvTuMayTinh(event) {
  const file = event.target.files[0];
  if (!file) return;

  const badge = document.getElementById('cvStatusBadge');
  badge.classList.remove('error');
  badge.textContent = 'Đang nạp OpenCV.js từ tệp trên máy...';

  const blobUrl = URL.createObjectURL(file);
  const oldScript = document.getElementById('opencvDynamicScript');
  if (oldScript) oldScript.remove();

  window.Module = {
    onRuntimeInitialized: function() {
      danhDauOpenCvSanSang();
    }
  };

  const script = document.createElement('script');
  script.id = 'opencvDynamicScript';
  script.src = blobUrl;
  script.onload = () => batDauTheoDoiOpenCv();
  document.head.appendChild(script);
}


window.onload = async function() {
  dangKyServiceWorker();
  await khoiTaoDatabase();
  renderDanhSachThongTin();
  renderDanhSachPhan();
  if (typeof capNhatNguongOmr === 'function') {
    const slider = document.getElementById('omrThresholdSlider');
    if (slider) slider.value = String(omrFillThreshold);
    capNhatNguongOmr(omrFillThreshold);
  }
  if (typeof laThietBiDienThoai === 'function' && laThietBiDienThoai()) {
    chuyenTab('tabScan');
  }
  window.addEventListener('resize', () => {
    const tabDesign = document.getElementById('tabDesign');
    if (typeof laThietBiDienThoai === 'function' && laThietBiDienThoai() && tabDesign && tabDesign.classList.contains('active')) {
      chuyenTab('tabScan');
    }
  });
  taiOpenCvTuCdn(0);
};
