import * as XLSXNamespace from 'xlsx-js-style';
import type { Order, UserProfile, MenuItem } from '@canteen/shared';
import { formatVnd, getOrderDisplayItems } from '@canteen/shared';

const XLSX: any = (XLSXNamespace as any).default || XLSXNamespace;

interface ExcelStyleOptions {
  /** Số dòng cuối cùng là dòng Tổng cộng (nếu có) */
  hasTotalRow?: boolean;
  /** Danh sách tên cột căn giữa (STT, ID, Mã, Ngày, Giờ, SĐT, Trạng thái...) */
  centerColumns?: string[];
  /** Danh sách tên cột số/tiền tệ căn phải */
  rightColumns?: string[];
  /** Danh sách tên cột định dạng số tiền (#,##0) */
  currencyColumns?: string[];
}

const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'D9E1F2' } },
  bottom: { style: 'thin', color: { rgb: 'D9E1F2' } },
  left: { style: 'thin', color: { rgb: 'D9E1F2' } },
  right: { style: 'thin', color: { rgb: 'D9E1F2' } },
};

/**
 * Áp dụng chuẩn format Excel chuyên nghiệp:
 * - Font mặc định: Aptos 11pt (Header Bold trắng trên nền Navy #1F4E79)
 * - Căn lề: Số căn phải, ID/Code/Ngày căn giữa, Văn bản căn trái
 * - Bật Freeze panes dòng tiêu đề & AutoFilter
 */
function applyProfessionalExcelStyling(ws: any, options: ExcelStyleOptions = {}): void {
  if (!ws || !ws['!ref']) return;
  const range = XLSX.utils.decode_range(ws['!ref']);
  const totalRowIdx = options.hasTotalRow ? range.e.r : -1;

  const centerSet = new Set(options.centerColumns || []);
  const rightSet = new Set(options.rightColumns || []);
  const currencySet = new Set(options.currencyColumns || []);

  // Đọc tên các cột ở dòng Header (r = 0)
  const headers: string[] = [];
  for (let C = range.s.c; C <= range.e.c; ++C) {
    const cellRef = XLSX.utils.encode_cell({ r: range.s.r, c: C });
    headers[C] = ws[cellRef]?.v != null ? String(ws[cellRef].v) : '';
  }

  // Thiết lập chiều cao dòng (Header cao hơn cho thoáng)
  ws['!rows'] = [];
  for (let R = range.s.r; R <= range.e.r; ++R) {
    if (R === range.s.r) {
      ws['!rows'][R] = { hpt: 28 };
    } else if (R === totalRowIdx) {
      ws['!rows'][R] = { hpt: 24 };
    } else {
      ws['!rows'][R] = { hpt: 21 };
    }
  }

  for (let R = range.s.r; R <= range.e.r; ++R) {
    const isHeader = R === range.s.r;
    const isTotal = R === totalRowIdx;
    const isZebra = !isHeader && !isTotal && R % 2 === 0;

    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      if (!ws[cellRef]) {
        ws[cellRef] = { t: 's', v: '' };
      }
      const cell = ws[cellRef];
      const headerName = headers[C] || '';

      let hAlign: 'left' | 'center' | 'right' = 'left';
      if (isHeader) {
        hAlign = rightSet.has(headerName) ? 'right' : centerSet.has(headerName) ? 'center' : 'left';
      } else if (centerSet.has(headerName)) {
        hAlign = 'center';
      } else if (rightSet.has(headerName) || typeof cell.v === 'number') {
        hAlign = 'right';
      }

      if (isHeader) {
        cell.s = {
          font: { name: 'Aptos', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '1F4E79' } },
          alignment: { horizontal: hAlign, vertical: 'center', wrapText: true },
          border: {
            top: { style: 'thin', color: { rgb: '1F4E79' } },
            bottom: { style: 'medium', color: { rgb: '163A5A' } },
            left: { style: 'thin', color: { rgb: '2E6DA4' } },
            right: { style: 'thin', color: { rgb: '2E6DA4' } },
          },
        };
      } else if (isTotal) {
        cell.s = {
          font: { name: 'Aptos', sz: 11, bold: true, color: { rgb: '0F172A' } },
          fill: { fgColor: { rgb: 'E8EEF5' } },
          alignment: { horizontal: hAlign, vertical: 'center' },
          border: {
            top: { style: 'medium', color: { rgb: '1F4E79' } },
            bottom: { style: 'double', color: { rgb: '1F4E79' } },
            left: { style: 'thin', color: { rgb: 'CBD5E1' } },
            right: { style: 'thin', color: { rgb: 'CBD5E1' } },
          },
        };
        if (currencySet.has(headerName) && typeof cell.v === 'number') {
          cell.z = '#,##0';
        }
      } else {
        cell.s = {
          font: { name: 'Aptos', sz: 11, bold: false, color: { rgb: '0F172A' } },
          fill: { fgColor: { rgb: isZebra ? 'F8FAFC' : 'FFFFFF' } },
          alignment: { horizontal: hAlign, vertical: 'center' },
          border: THIN_BORDER,
        };
        if (currencySet.has(headerName) && typeof cell.v === 'number') {
          cell.z = '#,##0';
        }
      }
    }
  }

  // Cố định dòng tiêu đề (Freeze panes)
  ws['!views'] = [{ state: 'frozen', ySplit: 1 }];

  // Bật AutoFilter (chỉ bao gồm phần dữ liệu, không gộp dòng Tổng cộng)
  const filterEndRow = options.hasTotalRow && range.e.r > 0 ? range.e.r - 1 : range.e.r;
  ws['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: range.s.r, c: range.s.c },
      e: { r: filterEndRow, c: range.e.c },
    }),
  };
}

/**
 * Xuất danh sách đơn hàng ra file Excel (.xlsx) chuẩn tiếng Việt có dấu
 */
export function exportOrdersToExcel(
  orders: Order[],
  filenamePrefix = 'Danh_sach_don_hang_Com_ngon_Siba',
  users: UserProfile[] = [],
  menu: MenuItem[] = []
): void {
  if (!orders || orders.length === 0) {
    alert('Không có dữ liệu đơn hàng để xuất Excel.');
    return;
  }

  const userById = new Map<string, UserProfile>();
  for (const u of users) {
    if (u.id) userById.set(u.id, u);
  }

  const statusMap: Record<string, string> = {
    confirmed: 'Chờ nấu (Đã xác nhận)',
    preparing: 'Đang nấu / Chuẩn bị',
    ready: 'Đã sẵn sàng',
    completed: 'Đã hoàn tất',
    cancelled: 'Đã hủy',
  };

  const deliveryMap: Record<string, string> = {
    dine_in: 'Ăn tại Căn tin',
    room_delivery: 'Giao tận phòng',
  };

  const getPaymentLabel = (o: Order): string => {
    if (o.paymentMethod === 'cash') return 'Tiền mặt';
    if (o.paymentMethod === 'bank_transfer') return 'Chuyển khoản VietQR';
    return 'Đã thanh toán qua Ví Căn tin';
  };

  const getRemainingWalletBalance = (o: Order): number | string => {
    const isGuest = Boolean(o.isGuest || !o.userId || o.userId.startsWith('guest_'));
    if (isGuest) return 'Khách lẻ';
    const matchedUser = userById.get(o.userId);
    if (!matchedUser) return '';
    return Number(matchedUser.walletBalance ?? 0);
  };

  const detailRows: Record<string, string | number>[] = [];
  let detailStt = 1;

  const rows = orders.map((o, idx) => {
    const items = getOrderDisplayItems(o, menu);
    const itemsSummary = items
      .map((it) => `${it.quantity}x ${it.name} (${formatVnd(it.price)})`)
      .join(', ');
    const totalDishes = items.reduce((sum, it) => sum + (it.quantity || 1), 0);
    const createdAtStr = o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '';
    const customerName = o.userName || o.guestName || 'Cán bộ';
    const customerPhone = o.userPhone || o.guestPhone || '';
    const deliveryLabel = deliveryMap[o.deliveryMethod] || o.deliveryMethod || 'Tại Căn tin';
    const roomLabel = o.roomNumber || (o.deliveryMethod === 'dine_in' ? 'Tại Căn tin' : '');
    const statusLabel = statusMap[o.status] || o.status;
    const paymentLabel = getPaymentLabel(o);
    const remainingWallet = getRemainingWalletBalance(o);
    const orderNote = o.note || o.notes || '';

    // Sheet 2: Tách mỗi món trong đơn thành 1 dòng
    if (items.length > 0) {
      items.forEach((it) => {
        const qty = it.quantity || 1;
        const unitPrice = it.price || 0;
        detailRows.push({
          'STT': detailStt++,
          'Mã đơn hàng': o.orderCode || o.id,
          'Thời gian đặt': createdAtStr,
          'Ngày nhận suất ăn': o.targetDate || '',
          'Giờ nhận': o.pickupTime || '11:30',
          'Họ và tên Cán bộ': customerName,
          'Số điện thoại': customerPhone,
          'Phòng ban / Đơn vị': o.userDepartment || '',
          'Hình thức nhận': deliveryLabel,
          'Phòng nhận hàng': roomLabel,
          'Tên món ăn': it.name || 'Suất ăn Căn tin',
          'Danh mục': it.category || '',
          'Đơn giá (VNĐ)': unitPrice,
          'Số lượng': qty,
          'Thành tiền món (VNĐ)': unitPrice * qty,
          'Tổng tiền đơn (VNĐ)': o.totalAmount,
          'Số tiền ví còn lại (VNĐ)': remainingWallet,
          'Trạng thái đơn': statusLabel,
          'Thanh toán': paymentLabel,
          'Ghi chú': orderNote,
        });
      });
    } else {
      detailRows.push({
        'STT': detailStt++,
        'Mã đơn hàng': o.orderCode || o.id,
        'Thời gian đặt': createdAtStr,
        'Ngày nhận suất ăn': o.targetDate || '',
        'Giờ nhận': o.pickupTime || '11:30',
        'Họ và tên Cán bộ': customerName,
        'Số điện thoại': customerPhone,
        'Phòng ban / Đơn vị': o.userDepartment || '',
        'Hình thức nhận': deliveryLabel,
        'Phòng nhận hàng': roomLabel,
        'Tên món ăn': 'Suất ăn Căn tin',
        'Danh mục': '',
        'Đơn giá (VNĐ)': o.totalAmount || 0,
        'Số lượng': 1,
        'Thành tiền món (VNĐ)': o.totalAmount || 0,
        'Tổng tiền đơn (VNĐ)': o.totalAmount,
        'Số tiền ví còn lại (VNĐ)': remainingWallet,
        'Trạng thái đơn': statusLabel,
        'Thanh toán': paymentLabel,
        'Ghi chú': orderNote,
      });
    }

    return {
      'STT': idx + 1,
      'Mã đơn hàng': o.orderCode || o.id,
      'Thời gian đặt': createdAtStr,
      'Ngày nhận suất ăn': o.targetDate || '',
      'Giờ nhận': o.pickupTime || '11:30',
      'Họ và tên Cán bộ': customerName,
      'Số điện thoại': customerPhone,
      'Phòng ban / Đơn vị': o.userDepartment || '',
      'Hình thức nhận': deliveryLabel,
      'Phòng nhận hàng': roomLabel,
      'Chi tiết món ăn': itemsSummary,
      'Tổng số suất': totalDishes,
      'Tổng tiền (VNĐ)': o.totalAmount,
      'Số tiền ví còn lại (VNĐ)': remainingWallet,
      'Trạng thái đơn': statusLabel,
      'Thanh toán': paymentLabel,
      'Đơn ngoại lệ': o.isExceptionOrder || o.exceptionTokenUsed ? 'Có (Mã QR ngoại lệ)' : 'Không',
      'Mã QR sử dụng': o.exceptionTokenUsed || '',
      'Ghi chú': orderNote,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Thiết lập độ rộng cột trực quan - Sheet 1: Danh sách đơn hàng
  worksheet['!cols'] = [
    { wch: 6 },  // STT
    { wch: 20 }, // Mã đơn
    { wch: 20 }, // Thời gian đặt
    { wch: 16 }, // Ngày nhận
    { wch: 12 }, // Giờ nhận
    { wch: 25 }, // Tên cán bộ
    { wch: 16 }, // SĐT
    { wch: 22 }, // Phòng ban
    { wch: 18 }, // Hình thức
    { wch: 18 }, // Phòng nhận
    { wch: 45 }, // Chi tiết món
    { wch: 14 }, // Tổng suất
    { wch: 18 }, // Tổng tiền
    { wch: 22 }, // Số tiền ví còn lại
    { wch: 22 }, // Trạng thái
    { wch: 25 }, // Thanh toán
    { wch: 22 }, // Ngoại lệ
    { wch: 18 }, // Mã QR
    { wch: 30 }, // Ghi chú
  ];

  applyProfessionalExcelStyling(worksheet, {
    centerColumns: ['STT', 'Mã đơn hàng', 'Thời gian đặt', 'Ngày nhận suất ăn', 'Giờ nhận', 'Số điện thoại', 'Mã QR sử dụng'],
    rightColumns: ['Tổng số suất', 'Tổng tiền (VNĐ)', 'Số tiền ví còn lại (VNĐ)'],
    currencyColumns: ['Tổng tiền (VNĐ)', 'Số tiền ví còn lại (VNĐ)'],
  });

  // Sheet 2: Chi tiết từng món (tách mỗi món trong đơn là 1 dòng)
  const detailWorksheet = XLSX.utils.json_to_sheet(detailRows);
  detailWorksheet['!cols'] = [
    { wch: 6 },  // STT
    { wch: 20 }, // Mã đơn hàng
    { wch: 20 }, // Thời gian đặt
    { wch: 16 }, // Ngày nhận
    { wch: 12 }, // Giờ nhận
    { wch: 25 }, // Họ và tên Cán bộ
    { wch: 16 }, // SĐT
    { wch: 22 }, // Phòng ban
    { wch: 18 }, // Hình thức nhận
    { wch: 18 }, // Phòng nhận hàng
    { wch: 30 }, // Tên món ăn
    { wch: 16 }, // Danh mục
    { wch: 16 }, // Đơn giá
    { wch: 10 }, // Số lượng
    { wch: 20 }, // Thành tiền món
    { wch: 20 }, // Tổng tiền đơn
    { wch: 22 }, // Số tiền ví còn lại
    { wch: 22 }, // Trạng thái đơn
    { wch: 25 }, // Thanh toán
    { wch: 30 }, // Ghi chú
  ];

  applyProfessionalExcelStyling(detailWorksheet, {
    centerColumns: ['STT', 'Mã đơn hàng', 'Thời gian đặt', 'Ngày nhận suất ăn', 'Giờ nhận', 'Số điện thoại', 'Danh mục'],
    rightColumns: ['Đơn giá (VNĐ)', 'Số lượng', 'Thành tiền món (VNĐ)', 'Tổng tiền đơn (VNĐ)', 'Số tiền ví còn lại (VNĐ)'],
    currencyColumns: ['Đơn giá (VNĐ)', 'Thành tiền món (VNĐ)', 'Tổng tiền đơn (VNĐ)', 'Số tiền ví còn lại (VNĐ)'],
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Danh sách đơn hàng');
  XLSX.utils.book_append_sheet(workbook, detailWorksheet, 'Chi tiết từng món');

  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const fileName = `${filenamePrefix}_${dateStr}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * Xuất danh sách Cán bộ & Ví ra file Excel (.xlsx) chuẩn tiếng Việt
 */
export function exportUsersToExcel(users: UserProfile[], filenamePrefix = 'Danh_sach_Can_bo_va_Vi_Canteen'): void {
  if (!users || users.length === 0) {
    alert('Không có dữ liệu cán bộ để xuất Excel.');
    return;
  }

  const roleMap: Record<string, string> = {
    admin: 'Quản trị viên Căn tin',
    data_entry: 'Nhân viên Nhập liệu',
    executive: 'Ban Giám hiệu / Quản lý',
    teacher: 'Giáo viên / Cán bộ nhân viên',
  };

  let totalWalletBalance = 0;
  let totalUsedAmount = 0;
  let totalMonthlyAllowance = 0;

  const rows: Record<string, any>[] = users.map((u, idx) => {
    const walletBalance = Number(u.walletBalance || 0);
    const monthlyAllowance = Number(u.monthlyAllowance || 0);
    const usedAmount = Math.max(0, monthlyAllowance - walletBalance);

    totalWalletBalance += walletBalance;
    totalUsedAmount += usedAmount;
    totalMonthlyAllowance += monthlyAllowance;

    return {
      'STT': idx + 1,
      'Họ và tên': u.name,
      'Email': u.email || '',
      'Số điện thoại': u.phoneNumber || '',
      'Phòng ban / Đơn vị': u.department || 'Nhà trường',
      'Phòng làm việc mặc định': u.defaultRoom || '',
      'Vai trò hệ thống': roleMap[u.role] || u.role,
      'Chức danh': u.roleTitle || '',
      'Số dư ví hiện tại (VNĐ)': walletBalance,
      'Số tiền đã sử dụng (VNĐ)': usedAmount,
      'Hạn mức ví tháng (VNĐ)': monthlyAllowance,
      'Trạng thái tài khoản': u.isActive === false ? 'Chờ duyệt & nạp ví' : 'Đang hoạt động',
      'Ngày tạo tài khoản': u.createdAt ? new Date(u.createdAt).toLocaleDateString('vi-VN') : '',
    };
  });

  // Dòng Tổng cộng cuối bảng
  rows.push({
    'STT': '',
    'Họ và tên': `TỔNG CỘNG (${users.length} cán bộ)`,
    'Email': '',
    'Số điện thoại': '',
    'Phòng ban / Đơn vị': '',
    'Phòng làm việc mặc định': '',
    'Vai trò hệ thống': '',
    'Chức danh': '',
    'Số dư ví hiện tại (VNĐ)': totalWalletBalance,
    'Số tiền đã sử dụng (VNĐ)': totalUsedAmount,
    'Hạn mức ví tháng (VNĐ)': totalMonthlyAllowance,
    'Trạng thái tài khoản': '',
    'Ngày tạo tài khoản': '',
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Thiết lập độ rộng cột trực quan
  worksheet['!cols'] = [
    { wch: 6 },  // STT
    { wch: 28 }, // Họ và tên
    { wch: 30 }, // Email
    { wch: 16 }, // SĐT
    { wch: 25 }, // Phòng ban
    { wch: 20 }, // Phòng mặc định
    { wch: 25 }, // Vai trò
    { wch: 22 }, // Chức danh
    { wch: 24 }, // Số dư ví
    { wch: 24 }, // Số tiền đã sử dụng
    { wch: 24 }, // Hạn mức tháng
    { wch: 22 }, // Trạng thái
    { wch: 18 }, // Ngày tạo
  ];

  applyProfessionalExcelStyling(worksheet, {
    hasTotalRow: true,
    centerColumns: ['STT', 'Số điện thoại', 'Trạng thái tài khoản', 'Ngày tạo tài khoản'],
    rightColumns: ['Số dư ví hiện tại (VNĐ)', 'Số tiền đã sử dụng (VNĐ)', 'Hạn mức ví tháng (VNĐ)'],
    currencyColumns: ['Số dư ví hiện tại (VNĐ)', 'Số tiền đã sử dụng (VNĐ)', 'Hạn mức ví tháng (VNĐ)'],
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Danh sách Cán bộ & Ví');

  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const fileName = `${filenamePrefix}_${dateStr}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * Xuất danh sách thực đơn ra file Excel (.xlsx) chuẩn cấu trúc mẫu import của hệ thống.
 * Cho phép lấy thực đơn từ site này (ví dụ Hùng Vương) để nhập (import) trực tiếp vào site khác (ví dụ G-Group).
 */
export function exportMenuToExcel(
  menuItems: MenuItem[],
  siteName = 'Cơ sở',
  siteCode = 'hung_vuong'
): void {
  if (!menuItems || menuItems.length === 0) {
    alert('Không có món ăn nào trong thực đơn để xuất Excel.');
    return;
  }

  const rows = menuItems.map((item) => ({
    'Tên món ăn (*)': item.name || '',
    'Danh mục': item.category || 'Cơm trưa',
    'Đơn giá (VNĐ)': Number(item.price || 0),
    'Số lượng chuẩn bị': Number(item.preparedStock ?? item.currentStock ?? 50),
    'Mô tả': item.description || '',
    'Link ảnh (tùy chọn)': item.imageUrl || '',
    'Ngày phục vụ (YYYY-MM-DD)': item.forDate || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Thiết lập độ rộng cột trực quan
  worksheet['!cols'] = [
    { wch: 32 }, // Tên món ăn (*)
    { wch: 18 }, // Danh mục
    { wch: 16 }, // Đơn giá (VNĐ)
    { wch: 18 }, // Số lượng chuẩn bị
    { wch: 45 }, // Mô tả
    { wch: 38 }, // Link ảnh (tùy chọn)
    { wch: 24 }, // Ngày phục vụ (YYYY-MM-DD)
  ];

  applyProfessionalExcelStyling(worksheet, {
    centerColumns: ['Ngày phục vụ (YYYY-MM-DD)'],
    rightColumns: ['Đơn giá (VNĐ)', 'Số lượng chuẩn bị'],
    currencyColumns: ['Đơn giá (VNĐ)'],
  });

  const workbook = XLSX.utils.book_new();
  const safeSheetName = `Thuc_Don_${(siteCode || 'Canteen').toUpperCase()}`.substring(0, 31);
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);

  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const fileName = `Thuc_Don_${siteCode || 'Canteen'}_${dateStr}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * Xuất Báo cáo Đối soát Kế toán hàng ngày & theo kỳ ra file Excel (.xlsx) đa sheet chuẩn nghiệp vụ
 * Sheet 1: Đối soát chi tiết từng đơn & từng món (Món ăn, đơn giá, số lượng, thành tiền, tổng bill)
 * Sheet 2: Bảng tổng hợp bill theo từng khách hàng
 * Sheet 3: Doanh thu & sản lượng theo ngày
 * Sheet 4: Thống kê sản lượng & doanh thu theo món ăn
 */
export function exportAccountingReconciliationToExcel(
  orders: Order[],
  menu: MenuItem[] = [],
  filterDate?: string,
  siteName = 'Canteen'
): void {
  if (!orders || orders.length === 0) {
    alert('Không có dữ liệu đơn hàng để xuất Báo cáo Đối soát Kế toán.');
    return;
  }

  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const targetOrders = validOrders.length > 0 ? validOrders : orders;

  const statusMap: Record<string, string> = {
    confirmed: 'Đã xác nhận (Chờ nấu)',
    preparing: 'Đang nấu / Chuẩn bị',
    ready: 'Đã sẵn sàng',
    completed: 'Đã hoàn tất',
    cancelled: 'Đã hủy',
  };

  const deliveryMap: Record<string, string> = {
    dine_in: 'Ăn tại Căn tin',
    room_delivery: 'Giao tận phòng',
  };

  const paymentMethodMap: Record<string, string> = {
    wallet: 'Ví Căn tin',
    bank_transfer: 'Chuyển khoản VietQR',
    cash: 'Tiền mặt',
  };

  const paymentStatusMap: Record<string, string> = {
    paid: 'Đã thanh toán',
    pending: 'Chờ thanh toán',
    rejected: 'Bị từ chối',
  };

  // 1. SHEET 1: Chi tiết từng món của từng đơn hàng
  const detailRows: any[] = [];
  let itemStt = 1;

  for (const o of targetOrders) {
    const items = getOrderDisplayItems(o, menu);
    const dateStr = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : '');
    const isGuest = o.isGuest || !o.userId || o.userId.startsWith('guest_') || (o.userName && o.userName.includes('Khách'));
    const customerType = isGuest ? 'Khách lẻ / Vãng lai' : 'Cán bộ / Giáo viên';
    const customerName = o.userName || o.guestName || 'Khách hàng';
    const customerPhone = o.userPhone || o.guestPhone || '';
    const customerDept = o.userDepartment || (isGuest ? 'Khách tự do' : 'Nhà trường');

    if (items && items.length > 0) {
      items.forEach((it, idx) => {
        const itemTotal = (it.price || 0) * (it.quantity || 1);
        detailRows.push({
          'STT': itemStt++,
          'Mã đơn': o.orderCode || o.id,
          'Ngày nhận': dateStr,
          'Giờ nhận': o.pickupTime || '11:30',
          'Thời gian đặt': o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '',
          'Tên Khách hàng': customerName,
          'Số điện thoại': customerPhone,
          'Phòng ban / Đơn vị': customerDept,
          'Phân loại khách': customerType,
          'Tên món ăn': it.name || 'Suất ăn Căn tin',
          'Danh mục': it.category || 'Món chính',
          'Đơn giá (VNĐ)': it.price || 35000,
          'Số lượng': it.quantity || 1,
          'Thành tiền món (VNĐ)': itemTotal,
          'Tổng bill đơn (VNĐ)': o.totalAmount,
          'Hình thức nhận': deliveryMap[o.deliveryMethod] || o.deliveryMethod || 'Tại Căn tin',
          'Phòng nhận': o.roomNumber || (o.deliveryMethod === 'dine_in' ? 'Tại Căn tin' : ''),
          'Phương thức thanh toán': paymentMethodMap[o.paymentMethod || 'wallet'] || o.paymentMethod || 'Ví Căn tin',
          'Trạng thái thanh toán': paymentStatusMap[o.paymentStatus || 'paid'] || o.paymentStatus || 'Đã thanh toán',
          'Trạng thái đơn': statusMap[o.status] || o.status,
          'Ghi chú đơn': o.note || o.notes || '',
        });
      });
    } else {
      detailRows.push({
        'STT': itemStt++,
        'Mã đơn': o.orderCode || o.id,
        'Ngày nhận': dateStr,
        'Giờ nhận': o.pickupTime || '11:30',
        'Thời gian đặt': o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '',
        'Tên Khách hàng': customerName,
        'Số điện thoại': customerPhone,
        'Phòng ban / Đơn vị': customerDept,
        'Phân loại khách': customerType,
        'Tên món ăn': 'Suất ăn Căn tin',
        'Danh mục': 'Món chính',
        'Đơn giá (VNĐ)': o.totalAmount || 35000,
        'Số lượng': 1,
        'Thành tiền món (VNĐ)': o.totalAmount || 35000,
        'Tổng bill đơn (VNĐ)': o.totalAmount,
        'Hình thức nhận': deliveryMap[o.deliveryMethod] || o.deliveryMethod || 'Tại Căn tin',
        'Phòng nhận': o.roomNumber || '',
        'Phương thức thanh toán': paymentMethodMap[o.paymentMethod || 'wallet'] || o.paymentMethod || 'Ví Căn tin',
        'Trạng thái thanh toán': paymentStatusMap[o.paymentStatus || 'paid'] || o.paymentStatus || 'Đã thanh toán',
        'Trạng thái đơn': statusMap[o.status] || o.status,
        'Ghi chú đơn': o.note || o.notes || '',
      });
    }
  }

  // 2. SHEET 2: Tổng hợp theo từng Khách hàng
  const customerMap = new Map<string, {
    customerKey: string;
    customerName: string;
    customerPhone: string;
    customerDept: string;
    customerType: string;
    orderCount: number;
    totalPortions: number;
    itemsSummary: Map<string, { name: string; qty: number; price: number }>;
    totalBill: number;
    paymentMethods: Set<string>;
    dates: Set<string>;
  }>();

  for (const o of targetOrders) {
    const isGuest = o.isGuest || !o.userId || o.userId.startsWith('guest_') || (o.userName && o.userName.includes('Khách'));
    const customerType = isGuest ? 'Khách lẻ / Vãng lai' : 'Cán bộ / Giáo viên';
    const customerName = o.userName || o.guestName || 'Khách hàng';
    const customerPhone = o.userPhone || o.guestPhone || '';
    const customerDept = o.userDepartment || (isGuest ? 'Khách tự do' : 'Nhà trường');
    const customerKey = `${customerName}_${customerPhone || customerDept}`;
    const dateStr = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : '');

    const current = customerMap.get(customerKey) || {
      customerKey,
      customerName,
      customerPhone,
      customerDept,
      customerType,
      orderCount: 0,
      totalPortions: 0,
      itemsSummary: new Map(),
      totalBill: 0,
      paymentMethods: new Set(),
      dates: new Set(),
    };

    current.orderCount += 1;
    current.totalBill += o.totalAmount || 0;
    if (o.paymentMethod) current.paymentMethods.add(paymentMethodMap[o.paymentMethod] || o.paymentMethod);
    if (dateStr) current.dates.add(dateStr);

    const items = getOrderDisplayItems(o, menu);
    if (items && items.length > 0) {
      for (const it of items) {
        current.totalPortions += it.quantity || 1;
        const existingItem = current.itemsSummary.get(it.name) || { name: it.name, qty: 0, price: it.price || 0 };
        existingItem.qty += it.quantity || 1;
        current.itemsSummary.set(it.name, existingItem);
      }
    } else {
      current.totalPortions += 1;
      const existingItem = current.itemsSummary.get('Suất ăn Căn tin') || { name: 'Suất ăn Căn tin', qty: 0, price: o.totalAmount || 35000 };
      existingItem.qty += 1;
      current.itemsSummary.set('Suất ăn Căn tin', existingItem);
    }

    customerMap.set(customerKey, current);
  }

  const customerRows = Array.from(customerMap.values())
    .sort((a, b) => b.totalBill - a.totalBill)
    .map((c, idx) => {
      const itemsListText = Array.from(c.itemsSummary.values())
        .map((it) => `${it.qty}x ${it.name} (${formatVnd(it.price)})`)
        .join('; ');

      return {
        'STT': idx + 1,
        'Họ và tên Khách hàng': c.customerName,
        'Số điện thoại': c.customerPhone,
        'Phòng ban / Đơn vị': c.customerDept,
        'Đối tượng': c.customerType,
        'Số đơn đặt': c.orderCount,
        'Tổng số suất/món': c.totalPortions,
        'Chi tiết các món đã đặt': itemsListText,
        'Tổng bill tích lũy (VNĐ)': c.totalBill,
        'Phương thức thanh toán': Array.from(c.paymentMethods).join(', ') || 'Ví Căn tin',
        'Ngày phát sinh': Array.from(c.dates).sort().join(', '),
      };
    });

  // 3. SHEET 3: Doanh thu & Sản lượng theo ngày
  const dailyMap = new Map<string, {
    date: string;
    orderCount: number;
    totalPortions: number;
    totalRevenue: number;
    walletRevenue: number;
    cashBankRevenue: number;
    dineInPortions: number;
    roomPortions: number;
  }>();

  for (const o of targetOrders) {
    const dateStr = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : 'Chưa xác định');
    const curr = dailyMap.get(dateStr) || {
      date: dateStr,
      orderCount: 0,
      totalPortions: 0,
      totalRevenue: 0,
      walletRevenue: 0,
      cashBankRevenue: 0,
      dineInPortions: 0,
      roomPortions: 0,
    };

    curr.orderCount += 1;
    curr.totalRevenue += o.totalAmount || 0;
    if (o.paymentMethod === 'cash' || o.paymentMethod === 'bank_transfer') {
      curr.cashBankRevenue += o.totalAmount || 0;
    } else {
      curr.walletRevenue += o.totalAmount || 0;
    }

    const items = getOrderDisplayItems(o, menu);
    const orderQty = items && items.length > 0 ? items.reduce((s, it) => s + (it.quantity || 1), 0) : 1;
    curr.totalPortions += orderQty;

    if (o.deliveryMethod === 'room_delivery') {
      curr.roomPortions += orderQty;
    } else {
      curr.dineInPortions += orderQty;
    }

    dailyMap.set(dateStr, curr);
  }

  const dailyRows = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d, idx) => ({
      'STT': idx + 1,
      'Ngày': d.date,
      'Tổng số đơn': d.orderCount,
      'Tổng suất bán': d.totalPortions,
      'Tổng doanh thu (VNĐ)': d.totalRevenue,
      'Doanh thu Ví Căn tin (VNĐ)': d.walletRevenue,
      'Doanh thu CK/Tiền mặt (VNĐ)': d.cashBankRevenue,
      'Giá trị đơn TB - AOV (VNĐ)': d.orderCount > 0 ? Math.round(d.totalRevenue / d.orderCount) : 0,
      'Ăn tại chỗ (suất)': d.dineInPortions,
      'Giao phòng (suất)': d.roomPortions,
    }));

  // 4. SHEET 4: Sản lượng & Doanh thu theo từng Món ăn
  const dishSalesMap = new Map<string, {
    name: string;
    category: string;
    price: number;
    totalQty: number;
    totalRevenue: number;
  }>();

  for (const o of targetOrders) {
    const items = getOrderDisplayItems(o, menu);
    if (items && items.length > 0) {
      for (const it of items) {
        const dishName = it.name || 'Suất ăn Căn tin';
        const curr = dishSalesMap.get(dishName) || {
          name: dishName,
          category: it.category || 'Món chính',
          price: it.price || 35000,
          totalQty: 0,
          totalRevenue: 0,
        };
        curr.totalQty += it.quantity || 1;
        curr.totalRevenue += (it.price || 35000) * (it.quantity || 1);
        dishSalesMap.set(dishName, curr);
      }
    }
  }

  const totalAllDishQty = Array.from(dishSalesMap.values()).reduce((s, it) => s + it.totalQty, 0);
  const dishRows = Array.from(dishSalesMap.values())
    .sort((a, b) => b.totalQty - a.totalQty)
    .map((d, idx) => ({
      'STT': idx + 1,
      'Tên món ăn': d.name,
      'Danh mục': d.category,
      'Đơn giá (VNĐ)': d.price,
      'Số lượng đã bán (suất)': d.totalQty,
      'Tổng thành tiền (VNĐ)': d.totalRevenue,
      'Tỷ trọng sản lượng (%)': totalAllDishQty > 0 ? `${((d.totalQty / totalAllDishQty) * 100).toFixed(1)}%` : '0%',
    }));

  // Build Workbook
  const workbook = XLSX.utils.book_new();

  // Sheet 1
  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 6 },  // STT
    { wch: 18 }, // Mã đơn
    { wch: 14 }, // Ngày nhận
    { wch: 10 }, // Giờ nhận
    { wch: 20 }, // Thời gian đặt
    { wch: 24 }, // Tên Khách hàng
    { wch: 15 }, // SĐT
    { wch: 22 }, // Phòng ban
    { wch: 20 }, // Phân loại khách
    { wch: 30 }, // Tên món ăn
    { wch: 16 }, // Danh mục
    { wch: 15 }, // Đơn giá
    { wch: 10 }, // Số lượng
    { wch: 18 }, // Thành tiền món
    { wch: 18 }, // Tổng bill đơn
    { wch: 16 }, // Hình thức nhận
    { wch: 16 }, // Phòng nhận
    { wch: 22 }, // Phương thức TT
    { wch: 18 }, // Trạng thái TT
    { wch: 20 }, // Trạng thái đơn
    { wch: 28 }, // Ghi chú đơn
  ];
  applyProfessionalExcelStyling(wsDetail, {
    centerColumns: ['STT', 'Mã đơn hàng', 'Ngày nhận', 'Giờ nhận', 'Thời gian đặt', 'Số điện thoại'],
    rightColumns: ['Đơn giá (VNĐ)', 'Số lượng', 'Thành tiền món (VNĐ)', 'Tổng bill đơn (VNĐ)'],
    currencyColumns: ['Đơn giá (VNĐ)', 'Thành tiền món (VNĐ)', 'Tổng bill đơn (VNĐ)'],
  });
  XLSX.utils.book_append_sheet(workbook, wsDetail, '1. Chi tiết Món & Đơn');

  // Sheet 2
  const wsCustomer = XLSX.utils.json_to_sheet(customerRows);
  wsCustomer['!cols'] = [
    { wch: 6 },  // STT
    { wch: 26 }, // Tên Khách hàng
    { wch: 16 }, // SĐT
    { wch: 24 }, // Phòng ban
    { wch: 20 }, // Đối tượng
    { wch: 12 }, // Số đơn đặt
    { wch: 16 }, // Tổng số suất
    { wch: 45 }, // Chi tiết món
    { wch: 24 }, // Tổng bill
    { wch: 24 }, // PT Thanh toán
    { wch: 20 }, // Ngày phát sinh
  ];
  applyProfessionalExcelStyling(wsCustomer, {
    centerColumns: ['STT', 'Số điện thoại', 'Ngày phát sinh'],
    rightColumns: ['Số đơn đặt', 'Tổng số suất', 'Tổng bill thanh toán (VNĐ)'],
    currencyColumns: ['Tổng bill thanh toán (VNĐ)'],
  });
  XLSX.utils.book_append_sheet(workbook, wsCustomer, '2. Tổng hợp Khách hàng');

  // Sheet 3
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows);
  wsDaily['!cols'] = [
    { wch: 6 },  // STT
    { wch: 14 }, // Ngày
    { wch: 14 }, // Tổng số đơn
    { wch: 16 }, // Tổng suất bán
    { wch: 22 }, // Tổng doanh thu
    { wch: 22 }, // Doanh thu Ví
    { wch: 24 }, // Doanh thu Tiền mặt/CK
    { wch: 22 }, // AOV
    { wch: 16 }, // Ăn tại chỗ
    { wch: 16 }, // Giao phòng
  ];
  applyProfessionalExcelStyling(wsDaily, {
    centerColumns: ['STT', 'Ngày'],
    rightColumns: [
      'Tổng số đơn',
      'Tổng suất bán',
      'Tổng doanh thu (VNĐ)',
      'Doanh thu Ví (VNĐ)',
      'Doanh thu Tiền mặt/CK (VNĐ)',
      'Giá trị TB/đơn (VNĐ)',
      'Ăn tại chỗ',
      'Giao phòng',
    ],
    currencyColumns: ['Tổng doanh thu (VNĐ)', 'Doanh thu Ví (VNĐ)', 'Doanh thu Tiền mặt/CK (VNĐ)', 'Giá trị TB/đơn (VNĐ)'],
  });
  XLSX.utils.book_append_sheet(workbook, wsDaily, '3. Doanh thu theo Ngày');

  // Sheet 4
  const wsDishes = XLSX.utils.json_to_sheet(dishRows);
  wsDishes['!cols'] = [
    { wch: 6 },  // STT
    { wch: 30 }, // Tên món
    { wch: 18 }, // Danh mục
    { wch: 15 }, // Đơn giá
    { wch: 20 }, // Số lượng đã bán
    { wch: 22 }, // Tổng thành tiền
    { wch: 20 }, // Tỷ trọng sản lượng
  ];
  applyProfessionalExcelStyling(wsDishes, {
    centerColumns: ['STT', 'Tỷ trọng sản lượng (%)'],
    rightColumns: ['Đơn giá (VNĐ)', 'Số lượng đã bán (suất)', 'Tổng thành tiền (VNĐ)'],
    currencyColumns: ['Đơn giá (VNĐ)', 'Tổng thành tiền (VNĐ)'],
  });
  XLSX.utils.book_append_sheet(workbook, wsDishes, '4. Sản lượng từng Món');

  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const dateTag = filterDate && filterDate !== 'all' ? `_${filterDate}` : '';
  const fileName = `Bao_Cao_Doi_Soat_Ke_Toan_${siteName}${dateTag}_${dateStr}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}


