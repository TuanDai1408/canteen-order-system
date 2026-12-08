import React, { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  FileSpreadsheet,
  Download,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  Trash2,
  Users,
  KeyRound,
  Wallet,
} from 'lucide-react';
import {
  formatVnd,
  bulkCreateUsersByAdmin,
  MONTHLY_WALLET_ALLOWANCE,
  type UserProfile,
  type BulkCreateUserInput,
  type BulkCreateUsersResult,
} from '@canteen/shared';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  existingUsers: UserProfile[];
  onSuccess: (result: BulkCreateUsersResult) => void;
  siteId?: string;
}

interface ParsedUserRow {
  rowIndex: number;
  name: string;
  email: string;
  phoneNumber: string;
  department: string;
  defaultRoom: string;
  role: string;
  walletBalance: number;
  password: string;
  isValid: boolean;
  isExisting: boolean;
  error?: string;
}

const normalizeRole = (raw?: string): string => {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return 'teacher';
  if (s === 'admin' || s.includes('quản lý') || s.includes('quan ly')) return 'admin';
  if (s === 'data_entry' || s.includes('bếp') || s.includes('bep') || s.includes('nhập liệu')) return 'data_entry';
  if (s === 'executive' || s.includes('giám hiệu') || s.includes('giam hieu') || s.includes('bgh')) return 'executive';
  return 'teacher';
};

const roleDisplayLabel = (role: string): string => {
  switch (role) {
    case 'admin':
      return 'Quản lý Căn tin';
    case 'data_entry':
      return 'Nhân viên Bếp';
    case 'executive':
      return 'Ban Giám hiệu';
    default:
      return 'Cán bộ / Giáo viên';
  }
};

const parseMoney = (val: unknown, fallback: number): number => {
  if (val === undefined || val === null || String(val).trim() === '') return fallback;
  if (typeof val === 'number' && !isNaN(val)) return Math.max(0, Math.round(val));
  const cleaned = String(val).replace(/[^\d]/g, '');
  if (!cleaned) return fallback;
  const num = Number(cleaned);
  return isNaN(num) ? fallback : Math.max(0, num);
};

const pickField = (row: Record<string, any>, patterns: string[]): string => {
  const keys = Object.keys(row);
  for (const pat of patterns) {
    const foundKey = keys.find((k) => k.toLowerCase().trim().includes(pat));
    if (foundKey !== undefined && row[foundKey] !== undefined && row[foundKey] !== null) {
      const str = String(row[foundKey]).trim();
      if (str !== '') return str;
    }
  }
  return '';
};

export function BulkUserUploadModal({
  isOpen,
  onClose,
  currentUser,
  existingUsers,
  onSuccess,
  siteId,
}: Props) {
  const [parsedRows, setParsedRows] = useState<ParsedUserRow[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [defaultPassword, setDefaultPassword] = useState('Canteen@123456');
  const [defaultWallet, setDefaultWallet] = useState<number>(MONTHLY_WALLET_ALLOWANCE);
  const [skipExisting, setSkipExisting] = useState(true);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkCreateUsersResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingEmailSet = useMemo(() => {
    const set = new Set<string>();
    for (const u of existingUsers || []) {
      if (u.email) set.add(u.email.trim().toLowerCase());
    }
    return set;
  }, [existingUsers]);

  if (!isOpen) return null;

  const resetState = () => {
    setParsedRows([]);
    setFileName(null);
    setErrorMsg(null);
    setImportResult(null);
    setProgress({ done: 0, total: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (isCreating) return;
    resetState();
    onClose();
  };

  // 1. Tải file Excel mẫu (.xlsx)
  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Họ và tên (*)': 'Nguyễn Thị Minh Anh',
        'Email (*)': 'minhanh.gv@hungvuong.edu.vn',
        'Số điện thoại': '0912345678',
        'Phòng ban / Đơn vị': 'Tổ Toán - Tin',
        'Phòng nhận mặc định': 'P.201',
        'Vai trò': 'Giáo viên',
        'Hạn mức ví (VNĐ)': defaultWallet,
        'Mật khẩu (tùy chọn)': '',
      },
      {
        'Họ và tên (*)': 'Trần Văn Hùng',
        'Email (*)': 'vanhung.gv@hungvuong.edu.vn',
        'Số điện thoại': '0987654321',
        'Phòng ban / Đơn vị': 'Tổ Ngoại ngữ',
        'Phòng nhận mặc định': 'P.305',
        'Vai trò': 'Giáo viên',
        'Hạn mức ví (VNĐ)': defaultWallet,
        'Mật khẩu (tùy chọn)': '',
      },
      {
        'Họ và tên (*)': 'Lê Hoàng Nam',
        'Email (*)': 'hoangnam.bgh@hungvuong.edu.vn',
        'Số điện thoại': '0909112233',
        'Phòng ban / Đơn vị': 'Ban Giám hiệu',
        'Phòng nhận mặc định': 'P.101 - BGH',
        'Vai trò': 'Ban Giám hiệu',
        'Hạn mức ví (VNĐ)': 2000000,
        'Mật khẩu (tùy chọn)': 'Bgh@123456',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    ws['!cols'] = [
      { wch: 28 },
      { wch: 32 },
      { wch: 16 },
      { wch: 24 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
      { wch: 22 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Danh_sach_tai_khoan');
    XLSX.writeFile(wb, 'Mau_Import_Tai_Khoan_Can_Bo.xlsx');
  };

  // 2. Đọc & kiểm tra file Excel/CSV
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setImportResult(null);
    setFileName(file.name);
    setIsProcessingFile(true);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheet];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

        if (!jsonRows || jsonRows.length === 0) {
          setErrorMsg('File không có dữ liệu. Vui lòng tải file mẫu và điền danh sách tài khoản.');
          setParsedRows([]);
          return;
        }

        const seenEmailsInFile = new Set<string>();
        const parsed: ParsedUserRow[] = jsonRows.map((row, idx) => {
          const name = pickField(row, ['họ và tên', 'ho va ten', 'họ tên', 'ho ten', 'tên khách', 'tên cán bộ', 'name', 'tên']);
          const email = pickField(row, ['email', 'e-mail', 'mail', 'tài khoản', 'tai khoan']).toLowerCase();
          const phoneNumber = pickField(row, ['số điện thoại', 'so dien thoai', 'điện thoại', 'dien thoai', 'sđt', 'sdt', 'phone']);
          const department = pickField(row, ['phòng ban', 'phong ban', 'đơn vị', 'don vi', 'bộ phận', 'bo phan', 'department', 'tổ']) || 'Bộ phận nhà trường';
          const defaultRoom = pickField(row, ['phòng nhận', 'phong nhan', 'phòng làm việc', 'số phòng', 'so phong', 'room']);
          const rawRole = pickField(row, ['vai trò', 'vai tro', 'chức vụ', 'chuc vu', 'role']);
          const rawWallet = pickField(row, ['hạn mức', 'han muc', 'số dư', 'so du', 'ví', 'vi', 'wallet', 'allowance']);
          const password = pickField(row, ['mật khẩu', 'mat khau', 'password', 'pass']);

          const walletBalance = parseMoney(rawWallet, defaultWallet);
          const role = normalizeRole(rawRole);

          let error: string | undefined;
          const isExisting = Boolean(email && existingEmailSet.has(email));

          if (!name) {
            error = 'Thiếu Họ và tên';
          } else if (!email) {
            error = 'Thiếu Email';
          } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            error = 'Email không đúng định dạng';
          } else if (seenEmailsInFile.has(email)) {
            error = 'Trùng Email trong cùng file';
          } else if (password && password.length < 6) {
            error = 'Mật khẩu phải từ 6 ký tự trở lên';
          }

          if (email) seenEmailsInFile.add(email);

          return {
            rowIndex: idx + 2,
            name,
            email,
            phoneNumber,
            department,
            defaultRoom,
            role,
            walletBalance,
            password,
            isValid: !error,
            isExisting,
            error,
          };
        });

        setParsedRows(parsed);
      } catch (err: any) {
        setErrorMsg(`Không thể đọc file Excel/CSV: ${err?.message || 'Định dạng không hợp lệ'}`);
        setParsedRows([]);
      } finally {
        setIsProcessingFile(false);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Lỗi khi đọc file từ thiết bị.');
      setIsProcessingFile(false);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleRemoveRow = (rowIndex: number) => {
    setParsedRows((prev) => prev.filter((r) => r.rowIndex !== rowIndex));
  };

  const validRowsToCreate = parsedRows.filter((r) => r.isValid && (!skipExisting || !r.isExisting));
  const invalidCount = parsedRows.filter((r) => !r.isValid).length;
  const existingCount = parsedRows.filter((r) => r.isValid && r.isExisting).length;

  // 3. Thực thi tạo hàng loạt
  const handleConfirmImport = async () => {
    if (defaultPassword.trim().length < 6) {
      setErrorMsg('Mật khẩu mặc định phải có ít nhất 6 ký tự.');
      return;
    }
    if (validRowsToCreate.length === 0) {
      setErrorMsg('Không có dòng hợp lệ nào để tạo tài khoản.');
      return;
    }

    setErrorMsg(null);
    setIsCreating(true);
    setProgress({ done: 0, total: validRowsToCreate.length });

    try {
      const payload: BulkCreateUserInput[] = validRowsToCreate.map((r) => ({
        name: r.name,
        email: r.email,
        password: r.password || defaultPassword.trim(),
        role: r.role,
        department: r.department,
        phoneNumber: r.phoneNumber,
        defaultRoom: r.defaultRoom,
        walletBalance: r.walletBalance,
        monthlyAllowance: r.walletBalance,
        siteId,
      }));

      const res = await bulkCreateUsersByAdmin(payload, currentUser, {
        defaultPassword: defaultPassword.trim(),
        defaultWalletAllowance: defaultWallet,
        skipExistingEmails: skipExisting,
        onProgress: (done, total) => setProgress({ done, total }),
      });

      setImportResult(res);
      onSuccess(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Có lỗi xảy ra khi tạo tài khoản hàng loạt.');
    } finally {
      setIsCreating(false);
    }
  };

  // 4. Xuất Excel danh sách kết quả (kèm mật khẩu để gửi cho người dùng)
  const handleExportResultExcel = () => {
    if (!importResult) return;
    const rows = importResult.results.map((r, idx) => ({
      'STT': idx + 1,
      'Họ và tên': r.name,
      'Email đăng nhập': r.email,
      'Mật khẩu khởi tạo': r.status === 'created' ? r.passwordUsed : '',
      'Trạng thái':
        r.status === 'created'
          ? 'Đã tạo & Kích hoạt'
          : r.status === 'skipped'
          ? 'Bỏ qua (Đã tồn tại)'
          : 'Lỗi',
      'Ghi chú': r.reason || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 6 }, { wch: 28 }, { wch: 32 }, { wch: 22 }, { wch: 22 }, { wch: 36 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ket_qua_tao_tai_khoan');
    const now = new Date();
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `Ket_qua_tao_tai_khoan_${dateStr}.xlsx`);
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
              <Users className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">
                Tạo Tài Khoản Hàng Loạt Từ Excel / CSV
              </h3>
              <p className="text-[11px] text-slate-300">
                Tài khoản tạo từ danh sách sẽ được kích hoạt &amp; cấp ví ngay, không cần chờ duyệt.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isCreating}
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 bg-slate-50/50">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Màn hình Kết quả sau khi Import xong */}
          {importResult ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[11px] font-bold text-emerald-700 uppercase">Tạo thành công</p>
                  <p className="text-2xl font-black text-emerald-800 mt-1">{importResult.createdCount}</p>
                  <p className="text-[11px] text-emerald-600">Đã kích hoạt &amp; sẵn sàng đặt món</p>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                  <p className="text-[11px] font-bold text-amber-700 uppercase">Bỏ qua (Đã tồn tại)</p>
                  <p className="text-2xl font-black text-amber-800 mt-1">{importResult.skippedCount}</p>
                  <p className="text-[11px] text-amber-600">Giữ nguyên ví tài khoản cũ</p>
                </div>
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
                  <p className="text-[11px] font-bold text-rose-700 uppercase">Thất bại</p>
                  <p className="text-2xl font-black text-rose-800 mt-1">{importResult.failedCount}</p>
                  <p className="text-[11px] text-rose-600">Xem chi tiết lý do bên dưới</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Chi tiết kết quả ({importResult.results.length} dòng)
                  </span>
                  <button
                    type="button"
                    onClick={handleExportResultExcel}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Tải Excel kết quả (kèm mật khẩu)</span>
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Họ và tên</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Mật khẩu</th>
                        <th className="py-2.5 px-3">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importResult.results.map((r, idx) => (
                        <tr key={`${r.email}-${idx}`}>
                          <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-800">{r.name}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{r.email}</td>
                          <td className="py-2 px-3 font-mono text-indigo-700 font-bold">
                            {r.status === 'created' ? r.passwordUsed : '—'}
                          </td>
                          <td className="py-2 px-3">
                            {r.status === 'created' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                <CheckCircle2 className="w-3 h-3" /> Đã tạo
                              </span>
                            ) : r.status === 'skipped' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[10px]">
                                Bỏ qua ({r.reason})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                                Lỗi: {r.reason}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Bước 1: Cấu hình mặc định & Tải file mẫu */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Mật khẩu mặc định (khi để trống)</span>
                  </label>
                  <input
                    type="text"
                    value={defaultPassword}
                    onChange={(e) => setDefaultPassword(e.target.value)}
                    disabled={isCreating}
                    placeholder="VD: Canteen@123456"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Hạn mức ví mặc định (VNĐ)</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={defaultWallet}
                    onChange={(e) => setDefaultWallet(Math.max(0, Number(e.target.value) || 0))}
                    disabled={isCreating}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex flex-col justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>Tải file Excel mẫu (.xlsx)</span>
                  </button>
                  <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={skipExisting}
                      onChange={(e) => setSkipExisting(e.target.checked)}
                      disabled={isCreating}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Bỏ qua email đã tồn tại trong hệ thống</span>
                  </label>
                </div>
              </div>

              {/* Bước 2: Upload file Excel/CSV */}
              <div className="bg-white p-5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-indigo-400 transition text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  disabled={isCreating}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-2.5">
                  {isProcessingFile ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <p className="text-xs font-bold text-slate-800">
                  {fileName ? `Đã chọn file: ${fileName}` : 'Chọn file danh sách khách hàng (.xlsx, .xls, .csv)'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Bắt buộc có cột <strong>Họ và tên</strong> và <strong>Email</strong>. Các cột SĐT, Phòng ban, Phòng nhận, Vai trò, Hạn mức ví, Mật khẩu là tùy chọn.
                </p>
                <div className="mt-3 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={isCreating}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition"
                  >
                    {fileName ? 'Chọn file khác' : 'Chọn file từ máy tính'}
                  </button>
                  {parsedRows.length > 0 && !isCreating && (
                    <button
                      type="button"
                      onClick={resetState}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer transition"
                    >
                      Xóa danh sách
                    </button>
                  )}
                </div>
              </div>

              {/* Thanh tiến độ khi đang tạo */}
              {isCreating && (
                <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                      Đang tạo tài khoản và kích hoạt ví...
                    </span>
                    <span className="font-mono">
                      {progress.done} / {progress.total}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-indigo-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{
                        width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Bước 3: Bảng xem trước dữ liệu */}
              {parsedRows.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-800">Xem trước ({parsedRows.length} dòng):</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                        Sẽ tạo: {validRowsToCreate.length}
                      </span>
                      {existingCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[11px]">
                          Đã tồn tại: {existingCount}
                        </span>
                      )}
                      {invalidCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px]">
                          Lỗi dữ liệu: {invalidCount}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left text-xs min-w-[760px]">
                      <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Dòng</th>
                          <th className="py-2.5 px-3">Họ và tên</th>
                          <th className="py-2.5 px-3">Email</th>
                          <th className="py-2.5 px-3">SĐT / Phòng ban</th>
                          <th className="py-2.5 px-3">Vai trò</th>
                          <th className="py-2.5 px-3 text-right">Hạn mức ví</th>
                          <th className="py-2.5 px-3">Trạng thái</th>
                          <th className="py-2.5 px-2 text-center">Xóa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedRows.map((r) => (
                          <tr
                            key={r.rowIndex}
                            className={
                              !r.isValid
                                ? 'bg-rose-50/50'
                                : r.isExisting && skipExisting
                                ? 'bg-amber-50/40 opacity-75'
                                : 'hover:bg-slate-50'
                            }
                          >
                            <td className="py-2 px-3 font-mono text-slate-400">#{r.rowIndex}</td>
                            <td className="py-2 px-3 font-semibold text-slate-900">{r.name || '—'}</td>
                            <td className="py-2 px-3 font-mono text-slate-700">{r.email || '—'}</td>
                            <td className="py-2 px-3 text-slate-600">
                              <div>{r.department}</div>
                              {(r.phoneNumber || r.defaultRoom) && (
                                <div className="text-[10px] text-slate-400">
                                  {[r.phoneNumber, r.defaultRoom].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-700">{roleDisplayLabel(r.role)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                              {formatVnd(r.walletBalance)}
                            </td>
                            <td className="py-2 px-3">
                              {!r.isValid ? (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                                  {r.error}
                                </span>
                              ) : r.isExisting ? (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                                  {skipExisting ? 'Đã có (Bỏ qua)' : 'Đã có (Ghi đè)'}
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                  Hợp lệ
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-center">
                              <button
                                type="button"
                                disabled={isCreating}
                                onClick={() => handleRemoveRow(r.rowIndex)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer disabled:opacity-30"
                                title="Xóa dòng này khỏi danh sách import"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {importResult
              ? 'Bạn có thể tải file Excel kết quả để gửi thông tin đăng nhập cho cán bộ.'
              : 'Mọi tài khoản tạo hàng loạt sẽ được kích hoạt ngay lập tức.'}
          </div>
          <div className="flex items-center gap-2">
            {importResult ? (
              <>
                <button
                  type="button"
                  onClick={resetState}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Import thêm danh sách khác
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl cursor-pointer shadow-sm"
                >
                  Hoàn tất
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={handleClose}
                  className="px-4 py-2.5 text-slate-600 hover:text-slate-900 font-semibold text-xs rounded-xl hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={isCreating || validRowsToCreate.length === 0}
                  onClick={handleConfirmImport}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 flex items-center gap-2 cursor-pointer"
                >
                  {isCreating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Users className="w-4 h-4" />
                  )}
                  <span>
                    {isCreating
                      ? `Đang tạo (${progress.done}/${progress.total})...`
                      : `Tạo ${validRowsToCreate.length} Tài Khoản`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
