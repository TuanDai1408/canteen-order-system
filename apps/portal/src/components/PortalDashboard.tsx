import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  formatVnd,
  updateMenuItem,
  createMenuItem,
  seedMenuToSupabase,
  createQRToken,
  toggleQRTokenStatus,
  deleteQRToken,
  deleteAllQRTokens,
  updateOrderStatus,
  updateUserWallet,
  setUserDisabledStatus,
  createUserByAdmin,
  approveUserAndFundWallet,
  fileToBase64,
  getTomorrowStr,
  getTodayStr,
  parseItemsFromNote,
  getOrderDisplayItems,
  getOrderTickets,
  type OrderTicket,
  buildConsolidatedKitchenBarBills,
  type ConsolidatedSummaryTicket,
  type ConsolidatedSummaryResult,
  getCachedOrders,
  setCachedOrders,
  DEFAULT_MENU_ITEMS,
  type UserProfile,
  type MenuItem,
  type Order,
  type QRExceptionToken,
  type TimeGateStatus,
  type OrderStatus,
  type UserRole,
  type PrinterConfig,
  type AutoPrintConfig,
  getCustomAutoPrintConfig,
  fetchAutoPrintConfig,
  setAutoPrintEnabled,
  getCustomPrinterConfig,
  fetchPrinterConfig,
  setPrinterConfig,
  connectQz,
  isQzConnected,
  listAvailablePrinters,
  printTestTicket,
  printOrderToAllPrinters,
  printSingleTicket,
  printConsolidatedBills,
  fetchOrderWithItems,
  markBillPrinted,
  unmarkBillPrinted,
  getOrderBillRequirements,
  isOrderFullyPrinted,
  type BillType,
  MONTHLY_WALLET_ALLOWANCE,
  fetchWalletTransactions,
  type WalletTransaction,
  DEFAULT_SITES,
  getSites,
  getCachedSites,
  getSelectedSiteCode,
  setSelectedSiteCode,
  confirmGuestPayment,
  rejectGuestPayment,
  updateSite,
  getVietQrBankCode,
  buildVietQrUrl,
  getSitePaymentQrUrl,
  downloadQrImage,
  type Site,
  type SiteCode,
} from '@canteen/shared';
import { PosReceiptTicket, type PaperSize } from './PosReceiptTicket';
import { BrandLogo } from './BrandLogo';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Receipt,
  Users,
  QrCode,
  TrendingUp,
  Building2,
  Store,
  Plus,
  Minus,
  Search,
  Filter,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  MapPin,
  ChefHat,
  X,
  Printer,
  Menu as MenuIcon,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Sparkles,
  Pencil,
  Upload,
  Clock,
  UserPlus,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Wallet,
  CreditCard,
  FileSpreadsheet,
  Calendar,
  StickyNote,
  Flame,
  Inbox,
  ArrowRight,
  RotateCcw,
  Phone,
  Mail,
  Ban,
  Power,
  Lock,
  Unlock,
  Trash2,
  ShieldAlert,
  History,
  ZoomIn,
  Maximize2,
  Download,
} from 'lucide-react';
import { ImageUploader } from './ImageUploader';
import { BulkMenuUploadModal } from './BulkMenuUploadModal';
import { BulkUserUploadModal } from './BulkUserUploadModal';
import { CopyMenuModal } from './CopyMenuModal';
import { PaginationControls } from './PaginationControls';
import { exportOrdersToExcel, exportUsersToExcel, exportMenuToExcel, exportAccountingReconciliationToExcel } from '../utils/exportExcel';
import { AdminAnalyticsAndReconciliation } from './AdminAnalyticsAndReconciliation';

/**
 * Bộ đếm thời gian thực từ lúc khách đặt món (Order Live Elapsed Timer)
 */
function OrderLiveElapsedTimer({
  createdAt,
  isCompleted = false,
}: {
  createdAt?: string;
  isCompleted?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (isCompleted) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isCompleted]);

  if (!createdAt) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-100 text-slate-600 border border-slate-200">
        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
        <span>Vừa xong</span>
      </span>
    );
  }

  const orderTime = new Date(createdAt).getTime();
  const elapsedSec = Math.max(0, Math.floor((now - orderTime) / 1000));
  const elapsedMin = Math.floor(elapsedSec / 60);
  const secRem = elapsedSec % 60;

  let badgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  let timeText = '';

  if (elapsedMin < 1) {
    timeText = `${secRem}s trước`;
    badgeColor = 'bg-teal-50 text-teal-700 border-teal-200 font-semibold';
  } else if (elapsedMin < 60) {
    timeText = `${String(elapsedMin).padStart(2, '0')}:${String(secRem).padStart(2, '0')} trước`;
    if (elapsedMin >= 30) {
      badgeColor = 'bg-rose-50 text-rose-700 border-rose-300 font-bold animate-pulse';
    } else if (elapsedMin >= 15) {
      badgeColor = 'bg-amber-50 text-amber-800 border-amber-300 font-bold';
    } else {
      badgeColor = 'bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold';
    }
  } else {
    const hours = Math.floor(elapsedMin / 60);
    const mins = elapsedMin % 60;
    timeText = `${hours}h ${mins}p trước`;
    badgeColor = 'bg-slate-100 text-slate-700 border-slate-300';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono border shadow-2xs whitespace-nowrap ${badgeColor}`}
      title={`Khách đặt lúc ${new Date(createdAt).toLocaleTimeString('vi-VN')} (${timeText})`}
    >
      <Clock className="w-3 h-3 shrink-0" />
      <span>{timeText}</span>
    </span>
  );
}

interface Props {
  currentUser: UserProfile;
  menu: MenuItem[];
  orders: Order[];
  users: UserProfile[];
  tokens: QRExceptionToken[];
  timeStatus: TimeGateStatus;
  onRefresh: (siteId?: string, tables?: string[]) => void | Promise<void>;
  onLogout: () => void;
  onSwitchToOrder?: () => void;
}

type Tab = 'overview' | 'menu' | 'orders' | 'kitchen' | 'users' | 'qr' | 'printers' | 'bank_qr';

export function PortalDashboard({
  currentUser,
  menu,
  orders,
  users,
  tokens,
  timeStatus,
  onRefresh,
  onLogout,
  onSwitchToOrder,
}: Props) {
  const [tab, setTab] = useState<Tab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Multi-site & Active Site states
  const isSuperAdmin = currentUser.role === 'super_admin';
  const userSiteCode: SiteCode = currentUser.siteId === 'g_group' ? 'g_group' : 'hung_vuong';

  const [sitesList, setSitesList] = useState<Site[]>(() => getCachedSites());
  // Đối với super_admin: cho phép lấy site đang chọn. Đối với admin/staff: BẮT BUỘC chỉ được lấy đúng site của mình
  const [selectedSiteCode, setSelectedSiteCodeState] = useState<SiteCode>(() => {
    if (!isSuperAdmin) {
      return userSiteCode;
    }
    return getSelectedSiteCode();
  });

  // Client protection: Nếu không phải super_admin, luôn ép về site của profile, chặn URL & localStorage
  useEffect(() => {
    if (!isSuperAdmin) {
      setSelectedSiteCodeState(userSiteCode);
      setSelectedSiteCode(userSiteCode);
    }
  }, [isSuperAdmin, userSiteCode]);

  const activeSite = useMemo(() => {
    return (
      sitesList.find((s) => s.code === selectedSiteCode) ||
      DEFAULT_SITES.find((s) => s.code === selectedSiteCode) ||
      DEFAULT_SITES[0]
    );
  }, [sitesList, selectedSiteCode]);

  useEffect(() => {
    getSites().then((s) => {
      if (Array.isArray(s) && s.length > 0) setSitesList(s);
    }).catch(() => {});

    const onSiteUpdate = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const site = detail?.site;
      const siteCode = detail?.siteCode || site?.code;
      if (site && siteCode) {
        setSitesList((prev) => prev.map((s) => (s.code === siteCode ? site : s)));
      } else {
        getSites().then((s) => {
          if (Array.isArray(s) && s.length > 0) setSitesList(s);
        }).catch(() => {});
      }
    };
    window.addEventListener('canteen_site_updated', onSiteUpdate);
    return () => window.removeEventListener('canteen_site_updated', onSiteUpdate);
  }, []);

  const handleSwitchSite = (code: SiteCode) => {
    if (!isSuperAdmin) return;
    setSelectedSiteCode(code);
    setSelectedSiteCodeState(code);
    if (!isSuperAdmin && code === 'g_group' && (tab === 'users' || tab === 'qr')) {
      setTab('overview');
    }
    onRefresh(code);
  };

  // Cấu hình Ngân hàng & Mã QR chuyển khoản theo cơ sở
  const [bankNameForm, setBankNameForm] = useState('');
  const [bankAccountNoForm, setBankAccountNoForm] = useState('');
  const [bankAccountNameForm, setBankAccountNameForm] = useState('');
  const [bankQrImageUrlForm, setBankQrImageUrlForm] = useState('');
  const [bankInstructionNoteForm, setBankInstructionNoteForm] = useState('');
  const [testBillAmount, setTestBillAmount] = useState(35000);
  const [selectedDishForQr, setSelectedDishForQr] = useState<string>('');
  const [isSavingBankSettings, setIsSavingBankSettings] = useState(false);
  const [isAdminQrZoomOpen, setIsAdminQrZoomOpen] = useState(false);
  const [isAdminQrDownloading, setIsAdminQrDownloading] = useState(false);

  useEffect(() => {
    setBankNameForm(activeSite.bankName || activeSite.bankAccountInfo?.bankName || 'VietinBank');
    setBankAccountNoForm(activeSite.bankAccountNo || activeSite.bankAccountInfo?.accountNumber || '01CN001452330060082');
    setBankAccountNameForm(activeSite.bankAccountName || activeSite.bankAccountInfo?.accountHolder || 'CANTEEN G-GROUP');
    const existingQr = activeSite.bankQrImageUrl || activeSite.bankAccountInfo?.qrImageUrl || '';
    setBankQrImageUrlForm(existingQr.includes('img.vietqr.io') ? '' : existingQr);
    setBankInstructionNoteForm(
      activeSite.bankAccountInfo?.instructionNote ||
        'Vui lòng ghi đúng nội dung chuyển khoản kèm mã đơn hàng để hệ thống tự động nhận diện thanh toán.'
    );
  }, [activeSite]);

  const handleSaveBankSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingBankSettings(true);
    try {
      const sanitizedQrUrl = bankQrImageUrlForm.trim().includes('img.vietqr.io') ? '' : bankQrImageUrlForm.trim();
      const updated = await updateSite(selectedSiteCode, {
        bankName: bankNameForm.trim(),
        bankAccountNo: bankAccountNoForm.trim(),
        bankAccountName: bankAccountNameForm.trim(),
        bankQrImageUrl: sanitizedQrUrl,
        bankAccountInfo: {
          bankName: bankNameForm.trim(),
          accountNumber: bankAccountNoForm.trim(),
          accountHolder: bankAccountNameForm.trim(),
          qrImageUrl: sanitizedQrUrl,
          instructionNote: bankInstructionNoteForm.trim(),
        },
      });
      setSitesList((prev) => prev.map((s) => (s.code === selectedSiteCode ? updated : s)));
      setMsg({ type: 'ok', text: `Đã lưu thành công cài đặt Ngân hàng & Mã QR VietQR cho cơ sở ${activeSite.name}!` });
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Không thể lưu cài đặt ngân hàng.' });
    } finally {
      setIsSavingBankSettings(false);
    }
  };

  // Search & Filter states
  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilterCat, setMenuFilterCat] = useState('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderDeliveryFilter, setOrderDeliveryFilter] = useState<'all' | 'dine_in' | 'room_delivery'>('all');
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [orderDateFilter, setOrderDateFilter] = useState<string>('');
  const [orderSearch, setOrderSearch] = useState('');
  const [onlyUnprintedFilter, setOnlyUnprintedFilter] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Guest Payment Actions
  const [confirmingPaymentOrderId, setConfirmingPaymentOrderId] = useState<string | null>(null);
  const [rejectingOrder, setRejectingOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Modals state
  const [isAddDishOpen, setIsAddDishOpen] = useState(false);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [isCopyMenuOpen, setIsCopyMenuOpen] = useState(false);
  const [newDish, setNewDish] = useState<{
    name: string;
    category: string;
    description: string;
    price: number;
    preparedStock: number;
    imageUrl: string;
  }>({
    name: '',
    category: 'Cơm trưa',
    description: '',
    price: 35000,
    preparedStock: 50,
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&auto=format&fit=crop',
  });

  const [walletModalUser, setWalletModalUser] = useState<UserProfile | null>(null);
  const [walletAmountChange, setWalletAmountChange] = useState<number>(50000);
  const [walletNote, setWalletNote] = useState('Nạp tiền trợ cấp Canteen');

  const [isCreateQROpen, setIsCreateQROpen] = useState(false);
  const [qrExpiryMins, setQrExpiryMins] = useState(30);
  const [qrNote, setQrNote] = useState('Cấp ngoại lệ đặt suất bổ sung');
  const [qrQuantity, setQrQuantity] = useState<number>(1);
  const [isCreatingQR, setIsCreatingQR] = useState(false);
  const [isAddingDish, setIsAddingDish] = useState(false);
  const [isSavingDish, setIsSavingDish] = useState(false);
  const [isUpdatingWallet, setIsUpdatingWallet] = useState(false);

  // POS Thermal Receipt state
  const [printReceiptOrder, setPrintReceiptOrder] = useState<Order | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [batchPrintOrders, setBatchPrintOrders] = useState<Order[] | null>(null);
  const [receiptPaperSize, setReceiptPaperSize] = useState<PaperSize>('k80');
  const [batchTestCount, setBatchTestCount] = useState<number | null>(null);
  const [printSuccessInfo, setPrintSuccessInfo] = useState<{
    orderCode: string;
    printedCount: number;
    message?: string;
  } | null>(null);

  // Tab chọn loại phiếu in khi xem trước bill (Tất cả / Bill Tổng / Bếp Cơm / Bếp Nước)
  const [previewTicketTab, setPreviewTicketTab] = useState<'all' | 'total' | 'food' | 'drink'>('all');
  // Phiếu đơn lẻ dùng khi in fallback window.print() từ nút "In riêng phiếu này"
  const [fallbackSpecificTicket, setFallbackSpecificTicket] = useState<OrderTicket | null>(null);
  // Trạng thái in Bảng Tổng Hợp Bếp qua #pos-print-root
  const [isPrintingKitchenSummary, setIsPrintingKitchenSummary] = useState(false);
  // Trạng thái in Bill Tổng Gộp tách riêng Quầy Bếp & Quầy Bar
  const [consolidatedPrintOrders, setConsolidatedPrintOrders] = useState<Order[] | null>(null);
  const [consolidatedFallbackTickets, setConsolidatedFallbackTickets] = useState<ConsolidatedSummaryTicket[] | null>(null);

  const consolidatedSummary: ConsolidatedSummaryResult | null = useMemo(() => {
    if (!consolidatedPrintOrders || consolidatedPrintOrders.length === 0) return null;
    return buildConsolidatedKitchenBarBills(consolidatedPrintOrders, menu);
  }, [consolidatedPrintOrders, menu]);

  // Reset tab về 'all' khi mở đơn hàng mới
  useEffect(() => {
    setPreviewTicketTab('all');
    setFallbackSpecificTicket(null);
  }, [printReceiptOrder?.id]);

  // Tự động đóng popup "In thành công" sau 2.5 giây
  useEffect(() => {
    if (!printSuccessInfo) return;
    const timer = setTimeout(() => {
      setPrintSuccessInfo(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [printSuccessInfo]);

  // Đa máy in POS (QZ Tray) & Tự động in khi có đơn mới
  const [printerConfig, setPrinterConfigState] = useState<PrinterConfig>(getCustomPrinterConfig());
  const [autoPrintConfig, setAutoPrintConfigState] = useState<AutoPrintConfig>(getCustomAutoPrintConfig());
  const [qzStatus, setQzStatus] = useState<{ isConnected: boolean; isChecking: boolean; message?: string }>({
    isConnected: false,
    isChecking: false,
  });
  const [availablePrinters, setAvailablePrinters] = useState<string[]>([]);
  const [printerListError, setPrinterListError] = useState<string | null>(null);
  const [isSavingPrinters, setIsSavingPrinters] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [testPrintStatus, setTestPrintStatus] = useState<Record<string, { loading: boolean; success?: boolean; error?: string }>>({});
  const printedOrderIdsRef = useRef<Set<string>>(new Set());
  const inFlightOrderIdsRef = useRef<Set<string>>(new Set());
  const autoPrintQueueRef = useRef<{ orderId: string; rawOrder?: any }[]>([]);
  const isAutoPrintWorkerRunningRef = useRef<boolean>(false);
  const autoPrintMountTimeRef = useRef<number>(Date.now());
  const latestAutoPrintContextRef = useRef({
    menu,
    users,
    receiptPaperSize,
    onRefresh,
    selectedSiteCode,
  });
  latestAutoPrintContextRef.current = {
    menu,
    users,
    receiptPaperSize,
    onRefresh,
    selectedSiteCode,
  };

  // Filtered batch orders (for testing preset count: 2, 10, or all)
  const displayedBatchOrders = useMemo(() => {
    if (!batchPrintOrders) return [];
    if (batchTestCount && batchTestCount > 0) {
      return batchPrintOrders.slice(0, batchTestCount);
    }
    return batchPrintOrders;
  }, [batchPrintOrders, batchTestCount]);

  // Edit Dish state
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [editDishForm, setEditDishForm] = useState<{
    id: string;
    name: string;
    category: string;
    description: string;
    price: number;
    preparedStock: number;
    currentStock: number;
    imageUrl: string;
    isActive: boolean;
  } | null>(null);

  // Add User state (Cán bộ & Ví suất ăn)
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [isBulkUserUploadOpen, setIsBulkUserUploadOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState<UserProfile | null>(null);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'pending' | 'active' | 'disabled'>('all');
  const [disablingUser, setDisablingUser] = useState<{ user: UserProfile; willDisable: boolean } | null>(null);
  const [isTogglingUserDisabled, setIsTogglingUserDisabled] = useState(false);
  const [approvingUser, setApprovingUser] = useState<UserProfile | null>(null);
  const [approvalWalletAmount, setApprovalWalletAmount] = useState<number>(MONTHLY_WALLET_ALLOWANCE);
  const [approvalNote, setApprovalNote] = useState('Phê duyệt tài khoản & cấp hạn mức ví suất ăn ban đầu');
  const [isApproving, setIsApproving] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Xem lịch sử giao dịch ví (wallet_transactions)
  const [viewingTxUser, setViewingTxUser] = useState<UserProfile | null>(null);
  const [userTransactions, setUserTransactions] = useState<WalletTransaction[]>([]);
  const [isLoadingTx, setIsLoadingTx] = useState(false);

  // Bộ lọc hiển thị menu cho khách hàng (Tất cả / Đang hiển thị / Đang ẩn)
  const [menuDisplayFilter, setMenuDisplayFilter] = useState<'all' | 'visible' | 'hidden'>('all');

  // Trạng thái thu gọn / mở rộng Bảng tổng hợp món cần nấu (Mặc định thu gọn)
  const [isKitchenSummaryOpen, setIsKitchenSummaryOpen] = useState(false);

  const [newUserForm, setNewUserForm] = useState<{
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department: string;
    phoneNumber: string;
    defaultRoom: string;
    walletBalance: number;
    monthlyAllowance: number;
    siteId: string;
  }>({
    name: '',
    email: '',
    password: 'Canteen@123456',
    role: 'teacher',
    department: 'Tổ Chuyên Môn',
    phoneNumber: '',
    defaultRoom: '',
    walletBalance: MONTHLY_WALLET_ALLOWANCE,
    monthlyAllowance: MONTHLY_WALLET_ALLOWANCE,
    siteId: '',
  });

  // Kiểm tra kết nối QZ Tray và tải danh sách máy in từ hệ điều hành
  const checkQzAndLoadPrinters = useCallback(async () => {
    setQzStatus((prev) => ({ ...prev, isChecking: true }));
    setPrinterListError(null);
    try {
      const conn = await connectQz();
      if (conn.success) {
        const { printers, error: listError } = await listAvailablePrinters();
        setAvailablePrinters(printers);
        if (listError) {
          setPrinterListError(listError);
          setQzStatus({
            isConnected: true,
            isChecking: false,
            message: `QZ Tray đã kết nối nhưng gặp lỗi khi lấy danh sách máy in: ${listError}`,
          });
        } else {
          setPrinterListError(null);
          setQzStatus({
            isConnected: true,
            isChecking: false,
            message: `Đã kết nối QZ Tray. Tìm thấy ${printers.length} máy in trên hệ thống.`,
          });
        }
      } else {
        setAvailablePrinters([]);
        setPrinterListError(conn.error || 'Chưa thể kết nối tới QZ Tray.');
        setQzStatus({
          isConnected: false,
          isChecking: false,
          message: conn.error || 'Chưa thể kết nối tới QZ Tray.',
        });
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Lỗi khi kiểm tra kết nối QZ Tray.';
      setAvailablePrinters([]);
      setPrinterListError(errMsg);
      setQzStatus({
        isConnected: false,
        isChecking: false,
        message: errMsg,
      });
    }
  }, []);

  // Khởi tạo và lắng nghe đồng bộ cấu hình máy in & auto-print đa tab
  useEffect(() => {
    fetchPrinterConfig().then((cfg) => setPrinterConfigState(cfg)).catch(() => {});
    fetchAutoPrintConfig().then((cfg) => setAutoPrintConfigState(cfg)).catch(() => {});
    checkQzAndLoadPrinters();

    const handlePrinterConfigUpdate = (e: Event) => {
      const raw = (e as CustomEvent)?.detail;
      if (!raw) return;
      const cfg: PrinterConfig = raw.config
        ? raw.config
        : {
            tongPrinterName: raw.tongPrinterName || '',
            comPrinterName: raw.comPrinterName || '',
            nuocPrinterName: raw.nuocPrinterName || '',
          };
      setPrinterConfigState(cfg);
    };

    const handleAutoPrintUpdate = (e: Event) => {
      const raw = (e as CustomEvent)?.detail;
      if (!raw) return;
      const cfg: AutoPrintConfig = raw.cfg
        ? raw.cfg
        : {
            enabled: Boolean(raw.enabled),
            updatedBy: raw.updatedBy,
            updatedAt: raw.updatedAt,
          };
      setAutoPrintConfigState(cfg);
    };

    window.addEventListener('canteen_printer_config_updated', handlePrinterConfigUpdate);
    window.addEventListener('canteen_auto_print_updated', handleAutoPrintUpdate);

    return () => {
      window.removeEventListener('canteen_printer_config_updated', handlePrinterConfigUpdate);
      window.removeEventListener('canteen_auto_print_updated', handleAutoPrintUpdate);
    };
  }, [checkQzAndLoadPrinters]);

  // Hàng đợi in tự động tuần tự (FIFO) chống tràn buffer máy in & khóa chống in trùng đa tab
  const drainAutoPrintQueue = useCallback(async () => {
    if (isAutoPrintWorkerRunningRef.current) return;
    isAutoPrintWorkerRunningRef.current = true;

    try {
      while (autoPrintQueueRef.current.length > 0) {
        const job = autoPrintQueueRef.current.shift();
        if (!job) continue;
        const { orderId, rawOrder } = job;
        const lockKey = `canteen_autoprint_lock_${orderId}`;

        try {
          const currentAutoCfg = getCustomAutoPrintConfig();
          if (!currentAutoCfg.enabled) {
            inFlightOrderIdsRef.current.delete(orderId);
            continue;
          }

          const currPrinters = getCustomPrinterConfig();
          const hasConfiguredPrinter = Boolean(
            currPrinters.tongPrinterName?.trim() ||
            currPrinters.comPrinterName?.trim() ||
            currPrinters.nuocPrinterName?.trim()
          );
          if (!hasConfiguredPrinter) {
            console.warn(`[Auto-Print Queue] Bỏ qua đơn ${orderId}: Chưa cấu hình máy in POS.`);
            inFlightOrderIdsRef.current.delete(orderId);
            continue;
          }

          // Luôn tải bản mới nhất từ Supabase (retry 4 lần, cách nhau 400ms nếu order_items chưa sẵn sàng)
          let orderToPrint: Order | null = await fetchOrderWithItems(orderId, 4, 400);
          if ((!orderToPrint || !orderToPrint.items || orderToPrint.items.length === 0) && Array.isArray(rawOrder?.items) && rawOrder.items.length > 0) {
            orderToPrint = rawOrder as Order;
          }

          if (!orderToPrint || !orderToPrint.items || orderToPrint.items.length === 0) {
            console.warn(`[Auto-Print Queue] Bỏ qua đơn ${orderId}: Không lấy được danh sách món hợp lệ.`);
            inFlightOrderIdsRef.current.delete(orderId);
            continue;
          }

          // Kiểm tra trạng thái mới nhất từ DB: bỏ qua nếu đã in, đã hủy, hoặc khách lẻ chưa thanh toán
          if (orderToPrint.printedTongAt) {
            console.info(`[Auto-Print Queue] Bỏ qua đơn ${orderToPrint.orderCode}: Đã được đánh dấu đã in trên DB.`);
            printedOrderIdsRef.current.add(orderId);
            inFlightOrderIdsRef.current.delete(orderId);
            continue;
          }
          if (orderToPrint.status === 'cancelled' || orderToPrint.paymentStatus === 'pending') {
            inFlightOrderIdsRef.current.delete(orderId);
            continue;
          }

          // Kiểm tra kết nối QZ Tray
          if (!isQzConnected()) {
            const tryConn = await connectQz();
            if (!tryConn.success) {
              console.warn('[Auto-Print Queue] QZ Tray chưa mở:', orderToPrint.orderCode);
              inFlightOrderIdsRef.current.delete(orderId);
              try { localStorage.removeItem(lockKey); } catch {}
              setMsg({
                type: 'err',
                text: `[Tự động in POS] Đơn mới ${orderToPrint.orderCode}: Chưa mở phần mềm QZ Tray trên máy tính để tự động in.`,
              });
              continue;
            }
          }

          const { menu: latestMenu, users: latestUsers, receiptPaperSize: latestPaperSize, onRefresh: latestRefresh } =
            latestAutoPrintContextRef.current;

          const orderOwner = latestUsers.find((u) => u.id === orderToPrint!.userId);
          const walletBalanceAfter = orderOwner?.walletBalance;

          console.info(`[Auto-Print Queue] Đang in tuần tự đơn ${orderToPrint.orderCode} (${orderToPrint.items.length} món)...`);
          const res = await printOrderToAllPrinters(
            orderToPrint,
            latestMenu,
            currPrinters,
            walletBalanceAfter,
            latestPaperSize
          );

          if (res.success) {
            printedOrderIdsRef.current.add(orderId);
            const count = res.results.filter((r) => r.success).length;
            setMsg({
              type: 'ok',
              text: `[Tự động in POS] Đã in thành công ${count} phiếu cho đơn mới ${orderToPrint.orderCode}!`,
            });
            await latestRefresh();
          } else {
            try { localStorage.removeItem(lockKey); } catch {}
            if (res.fallbackNeeded) {
              setMsg({
                type: 'err',
                text: `[Tự động in POS] Chưa mở QZ Tray trên máy tính để tự động in đơn ${orderToPrint.orderCode}.`,
              });
            } else if (res.hasErrors) {
              setMsg({
                type: 'err',
                text: `[Tự động in POS] Lỗi máy in đơn ${orderToPrint.orderCode}: ${res.errorMessage}`,
              });
            }
          }
        } catch (err: any) {
          console.error('[Auto-Print Queue Error]:', err);
          try { localStorage.removeItem(lockKey); } catch {}
        } finally {
          inFlightOrderIdsRef.current.delete(orderId);
        }

        // Nghỉ 500ms giữa các đơn liên tiếp để cụm dao cắt và bộ đệm máy in nhiệt ổn định
        if (autoPrintQueueRef.current.length > 0) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
    } finally {
      isAutoPrintWorkerRunningRef.current = false;
    }
  }, []);

  // Đẩy 1 đơn hàng vào hàng đợi Auto-Print với khóa chống trùng lập tức (trước mọi await)
  const enqueueAutoPrintOrder = useCallback(
    (orderId: string, rawOrder?: any) => {
      if (!orderId) return;

      const currentAutoCfg = getCustomAutoPrintConfig();
      if (!currentAutoCfg.enabled) return;

      // Kiểm tra cơ sở (Site)
      const orderSite = rawOrder?.site_id || rawOrder?.siteId;
      if (orderSite) {
        const currSite = latestAutoPrintContextRef.current.selectedSiteCode;
        const isMatch = currSite === 'g_group' ? orderSite === 'g_group' : !orderSite || orderSite === 'hung_vuong';
        if (!isMatch) return;
      }

      if (rawOrder?.paymentStatus === 'pending' || rawOrder?.payment_status === 'pending') return;
      if (rawOrder?.status === 'cancelled' || rawOrder?.printedTongAt || rawOrder?.printed_tong_at) return;

      // Khóa ngay trong tab hiện tại (trước await -> chặn hoàn toàn race condition)
      if (printedOrderIdsRef.current.has(orderId) || inFlightOrderIdsRef.current.has(orderId)) {
        return;
      }

      // Khóa chéo giữa nhiều tab mở cùng lúc trên 1 máy POS (hiệu lực 90 giây)
      const lockKey = `canteen_autoprint_lock_${orderId}`;
      try {
        const existingLock = localStorage.getItem(lockKey);
        if (existingLock && Date.now() - Number(existingLock) < 90_000) {
          return;
        }
        localStorage.setItem(lockKey, String(Date.now()));
      } catch {}

      inFlightOrderIdsRef.current.add(orderId);
      autoPrintQueueRef.current.push({ orderId, rawOrder });
      void drainAutoPrintQueue();
    },
    [drainAutoPrintQueue]
  );

  // Lắng nghe sự kiện ĐƠN HÀNG MỚI (INSERT) -> đẩy vào hàng đợi FIFO
  useEffect(() => {
    const handleNewOrderInserted = (e: Event) => {
      const rawOrder = (e as CustomEvent)?.detail;
      if (!rawOrder) return;
      const orderId = rawOrder.id || rawOrder.order_code || rawOrder.orderCode;
      if (!orderId) return;
      enqueueAutoPrintOrder(orderId, rawOrder);
    };

    window.addEventListener('canteen_new_order_inserted', handleNewOrderInserted);
    return () => {
      window.removeEventListener('canteen_new_order_inserted', handleNewOrderInserted);
    };
  }, [enqueueAutoPrintOrder]);

  // Cơ chế bù đơn (Catch-up): nếu mạng Wi-Fi / Realtime chập chờn bị lỡ sự kiện INSERT,
  // khi danh sách orders cập nhật lại sẽ tự động đẩy các đơn MỚI (tạo sau khi mở trang, trong vòng 10 phút) chưa in vào hàng đợi
  useEffect(() => {
    if (!autoPrintConfig.enabled) return;
    const now = Date.now();
    const tenMinMs = 10 * 60 * 1000;

    for (const ord of orders) {
      if (!ord.id || ord.printedTongAt || ord.status === 'cancelled' || ord.paymentStatus === 'pending') {
        continue;
      }
      const createdMs = ord.createdAt ? new Date(ord.createdAt).getTime() : 0;
      if (!createdMs || createdMs < autoPrintMountTimeRef.current - 5000 || now - createdMs > tenMinMs) {
        continue;
      }
      enqueueAutoPrintOrder(ord.id, ord);
    }
  }, [orders, autoPrintConfig.enabled, selectedSiteCode, enqueueAutoPrintOrder]);


  // Bật/tắt chế độ tự động in
  const handleToggleAutoPrint = async () => {
    const nextState = !autoPrintConfig.enabled;
    try {
      await setAutoPrintEnabled(nextState, currentUser);
      setAutoPrintConfigState({
        enabled: nextState,
        updatedBy: currentUser?.name || 'Admin',
        updatedAt: new Date().toISOString(),
      });
      setMsg({
        type: 'ok',
        text: `Đã ${nextState ? 'BẬT' : 'TẮT'} chế độ Tự động in bill khi có đơn hàng mới!`,
      });
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: 'Không thể cập nhật cấu hình tự động in: ' + (err?.message || err),
      });
    }
  };

  // Lưu cấu hình tên 3 máy in POS
  const handleSavePrinterConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingPrinters(true);
    try {
      await setPrinterConfig(printerConfig, currentUser);
      setMsg({
        type: 'ok',
        text: 'Đã lưu và đồng bộ cấu hình đa máy in POS thành công!',
      });
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: 'Lỗi lưu cấu hình máy in: ' + (err?.message || err),
      });
    } finally {
      setIsSavingPrinters(false);
    }
  };

  // Gửi lệnh in thử cho từng máy in riêng lẻ
  const handleTestPrint = async (roleKey: 'tong' | 'com' | 'nuoc', printerName: string, roleTitle: string) => {
    if (!printerName || !printerName.trim()) {
      setMsg({ type: 'err', text: `Vui lòng chọn hoặc nhập tên máy in cho "${roleTitle}" trước khi in thử.` });
      return;
    }

    setTestPrintStatus((prev) => ({ ...prev, [roleKey]: { loading: true } }));
    try {
      await printTestTicket(printerName.trim(), roleTitle);
      setTestPrintStatus((prev) => ({
        ...prev,
        [roleKey]: { loading: false, success: true },
      }));
      setMsg({
        type: 'ok',
        text: `Đã gửi lệnh in thử thành công tới máy in "${printerName.trim()}"!`,
      });
    } catch (err: any) {
      const errTxt = err?.message || 'Lỗi in thử';
      setTestPrintStatus((prev) => ({
        ...prev,
        [roleKey]: { loading: false, success: false, error: errTxt },
      }));
      setMsg({
        type: 'err',
        text: `Không thể in thử máy "${printerName}": ${errTxt}`,
      });
    }
  };

  // Đánh dấu / Hủy đánh dấu in bill thủ công
  const handleToggleBillPrinted = async (orderId: string, billType: BillType, currentlyPrinted: boolean) => {
    try {
      const typeLabel = billType === 'tong' ? 'Bill Tổng' : billType === 'com' ? 'Bill Cơm' : 'Bill Nước';
      if (currentlyPrinted) {
        await unmarkBillPrinted(orderId, billType);
        setMsg({
          type: 'ok',
          text: `Đã hủy đánh dấu in phiếu [${typeLabel}] cho đơn hàng!`,
        });
      } else {
        await markBillPrinted(orderId, billType);
        setMsg({
          type: 'ok',
          text: `Đã đánh dấu đã in phiếu [${typeLabel}] thành công!`,
        });
      }
      onRefresh();
    } catch (err: any) {
      setMsg({
        type: 'err',
        text: 'Lỗi cập nhật trạng thái in: ' + (err?.message || err),
      });
    }
  };

  // In Bảng Tổng Hợp Bếp (hiển thị qua #pos-print-root để không bị @media print ẩn #root)
  const handlePrintKitchenSummary = () => {
    setPrintReceiptOrder(null);
    setBatchPrintOrders(null);
    setFallbackSpecificTicket(null);
    setConsolidatedFallbackTickets(null);
    setIsPrintingKitchenSummary(true);
    const handleAfterPrint = () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      setIsPrintingKitchenSummary(false);
    };
    window.addEventListener('afterprint', handleAfterPrint, { once: true });
    setTimeout(() => {
      window.print();
    }, 80);
  };

  // In Bill Tổng Gộp tách riêng Quầy Bếp & Quầy Bar (ưu tiên QZ Tray, fallback window.print)
  const handlePrintConsolidatedTickets = async (
    ticketsToPrint: ConsolidatedSummaryTicket[],
    closeModalOnSuccess = true
  ) => {
    if (!ticketsToPrint || ticketsToPrint.length === 0) return;
    setIsPrinting(true);
    const activeSiteName =
      activeSite?.name ||
      (selectedSiteCode === 'g_group' ? 'Canteen G-Group' : 'Bếp ăn ĐH Hùng Vương');

    const triggerFallback = () => {
      setPrintReceiptOrder(null);
      setBatchPrintOrders(null);
      setFallbackSpecificTicket(null);
      setIsPrintingKitchenSummary(false);
      setConsolidatedFallbackTickets(ticketsToPrint);
      setMsg({
        type: 'ok',
        text: 'Không tìm thấy QZ Tray — đang mở hộp thoại in trình duyệt cho Bill Tổng Quầy Bếp / Quầy Bar.',
      });
      const handleAfterPrint = () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        setConsolidatedFallbackTickets(null);
        if (closeModalOnSuccess) setConsolidatedPrintOrders(null);
        setPrintSuccessInfo({
          orderCode: 'Bill Tổng Bếp / Bar',
          printedCount: ticketsToPrint.length,
          message: `Đã gửi in ${ticketsToPrint.length} phiếu tổng (${ticketsToPrint.map((t) => (t.type === 'kitchen' ? 'Quầy Bếp' : 'Quầy Bar')).join(' & ')})`,
        });
      };
      window.addEventListener('afterprint', handleAfterPrint, { once: true });
      setTimeout(() => {
        window.print();
      }, 80);
    };

    try {
      const res = await printConsolidatedBills(
        ticketsToPrint,
        printerConfig,
        receiptPaperSize,
        activeSiteName
      );
      if (res.success) {
        const count = res.results.filter((r) => r.success).length;
        if (closeModalOnSuccess) setConsolidatedPrintOrders(null);
        if (res.hasErrors) {
          setMsg({
            type: 'err',
            text: `⚠️ Đã in ${count}/${ticketsToPrint.length} phiếu tổng. Lỗi: ${res.errorMessage}`,
          });
        } else {
          setPrintSuccessInfo({
            orderCode: 'Bill Tổng Bếp / Bar',
            printedCount: count,
            message: `Đã in thành công ${count} phiếu tổng (${ticketsToPrint.map((t) => (t.type === 'kitchen' ? 'Quầy Bếp' : 'Quầy Bar')).join(' & ')})`,
          });
        }
        return;
      }

      if (res.fallbackNeeded) {
        triggerFallback();
        return;
      }

      setMsg({
        type: 'err',
        text: res.errorMessage || 'Không thể in Bill Tổng qua máy in POS.',
      });
    } catch (err) {
      console.warn('[Consolidated Print Error] Fallback to window.print():', err);
      triggerFallback();
    } finally {
      setIsPrinting(false);
    }
  };

  // Xử lý in riêng 1 phiếu in cụ thể (chỉ in Bill Tổng, hoặc chỉ in Bếp Cơm, hoặc chỉ in Bếp Nước)
  const handlePrintSpecificTicket = async (order: Order, ticket: OrderTicket) => {
    setIsPrinting(true);
    const triggerSpecificFallbackPrint = () => {
      console.info('[Print Fallback] In riêng phiếu qua window.print():', ticket.ticketType);
      setFallbackSpecificTicket(ticket);
      setMsg({
        type: 'ok',
        text: 'Không tìm thấy QZ Tray — đang in riêng phiếu đã chọn qua hộp thoại trình duyệt.',
      });
      const billType: BillType =
        ticket.ticketType === 'total' ? 'tong' : ticket.ticketType === 'food' ? 'com' : 'nuoc';
      const handleAfterPrint = async () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        setFallbackSpecificTicket(null);
        setPrintReceiptOrder(null);
        try {
          await markBillPrinted(order.id, billType);
        } catch (err) {
          console.warn('[Print Fallback] markBillPrinted notice:', err);
        }
        await onRefresh();
        setPrintSuccessInfo({
          orderCode: order.orderCode,
          printedCount: 1,
          message: `Đã in: ${ticket.subtitle || ticket.title}`,
        });
      };
      window.addEventListener('afterprint', handleAfterPrint, { once: true });
      setTimeout(() => {
        window.print();
      }, 80);
    };

    try {
      const orderOwner = users.find((u) => u.id === order.userId);
      const walletBalanceAfter = orderOwner?.walletBalance;
      const res = await printSingleTicket(
        order,
        ticket,
        printerConfig,
        walletBalanceAfter,
        receiptPaperSize
      );

      if (res.success) {
        setPrintReceiptOrder(null);
        await onRefresh();
        setPrintSuccessInfo({
          orderCode: order.orderCode,
          printedCount: 1,
          message: `Đã in: ${ticket.subtitle || ticket.title}`,
        });
        return;
      }

      // Fallback về window.print() chỉ với đúng phiếu đang chọn
      triggerSpecificFallbackPrint();
    } catch (err: any) {
      console.warn('[Print Specific Ticket Error]:', err);
      triggerSpecificFallbackPrint();
    } finally {
      setIsPrinting(false);
    }
  };

  // Xử lý in 1 đơn hàng qua QZ Tray (fallback window.print nếu chưa mở QZ Tray)
  const handlePrintSingleReceipt = async (order: Order) => {
    setIsPrinting(true);
    try {
      const orderOwner = users.find((u) => u.id === order.userId);
      const walletBalanceAfter = orderOwner?.walletBalance;
      const res = await printOrderToAllPrinters(
        order,
        menu,
        printerConfig,
        walletBalanceAfter,
        receiptPaperSize
      );
      if (res.success) {
        const count = res.results.filter((r) => r.success).length;
        const failedItems = res.results.filter((r) => !r.success);

        // Đóng ngay popup xem trước bill
        setPrintReceiptOrder(null);
        await onRefresh();

        if (failedItems.length > 0) {
          const failMsg = failedItems.map((f) => `${f.ticketTitle}: ${f.error || 'lỗi'}`).join('; ');
          setMsg({
            type: 'err',
            text: `⚠️ Đã in ${count} phiếu thành công. Chú ý: ${failMsg}`,
          });
        } else {
          setPrintSuccessInfo({
            orderCode: order.orderCode,
            printedCount: count,
          });
        }
        return;
      }

      if (res.fallbackNeeded) {
        console.info('[Print Fallback] QZ Tray chưa mở hoặc chưa cấu hình. Fallback về window.print()');
        setMsg({
          type: 'ok',
          text: 'Không tìm thấy QZ Tray — đang in theo cách thông thường (chọn máy in thủ công). Trạng thái đã in ở chế độ dự phòng dựa trên việc đóng hộp thoại in, có thể không phản ánh chính xác 100% việc in vật lý.',
        });

        // Đánh dấu đã in dựa trên window.onafterprint ở chế độ fallback
        const handleAfterPrint = async () => {
          window.removeEventListener('afterprint', handleAfterPrint);
          setPrintReceiptOrder(null);
          try {
            await markBillPrinted(order.id, 'tong');
            if (printerConfig.splitBillsEnabled) {
              const reqs = getOrderBillRequirements(order, menu, printerConfig);
              if (reqs.hasFood && printerConfig.comPrinterName?.trim()) await markBillPrinted(order.id, 'com');
              if (reqs.hasDrink && printerConfig.nuocPrinterName?.trim()) await markBillPrinted(order.id, 'nuoc');
            }
          } catch (err) {
            console.warn('[Print Fallback] markBillPrinted notice:', err);
          }
          await onRefresh();
          const reqs = getOrderBillRequirements(order, menu, printerConfig);
          const expectedCount = printerConfig.splitBillsEnabled
            ? 1 + (reqs.hasFood && printerConfig.comPrinterName?.trim() ? 1 : 0) + (reqs.hasDrink && printerConfig.nuocPrinterName?.trim() ? 1 : 0)
            : 1;
          setPrintSuccessInfo({
            orderCode: order.orderCode,
            printedCount: expectedCount,
          });
        };
        window.addEventListener('afterprint', handleAfterPrint, { once: true });

        window.print();
        return;
      }

      if (res.hasErrors) {
        setPrintReceiptOrder(null);
        await onRefresh();
        setMsg({
          type: 'err',
          text: res.errorMessage || 'Một số máy in gặp sự cố khi in.',
        });
      }
    } catch (err: any) {
      console.warn('[Print Error] Fallback to window.print():', err);
      setMsg({
        type: 'ok',
        text: 'Không tìm thấy QZ Tray — đang in theo cách thông thường (chọn máy in thủ công). Trạng thái đã in ở chế độ dự phòng dựa trên việc đóng hộp thoại in.',
      });
      const handleAfterPrint = async () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        setPrintReceiptOrder(null);
        try {
          await markBillPrinted(order.id, 'tong');
          if (printerConfig.splitBillsEnabled) {
            const reqs = getOrderBillRequirements(order, menu, printerConfig);
            if (reqs.hasFood && printerConfig.comPrinterName?.trim()) await markBillPrinted(order.id, 'com');
            if (reqs.hasDrink && printerConfig.nuocPrinterName?.trim()) await markBillPrinted(order.id, 'nuoc');
          }
        } catch (err2) {
          console.warn('[Print Fallback] markBillPrinted notice:', err2);
        }
        await onRefresh();
        const reqs = getOrderBillRequirements(order, menu, printerConfig);
        const expectedCount = printerConfig.splitBillsEnabled
          ? 1 + (reqs.hasFood && printerConfig.comPrinterName?.trim() ? 1 : 0) + (reqs.hasDrink && printerConfig.nuocPrinterName?.trim() ? 1 : 0)
          : 1;
        setPrintSuccessInfo({
          orderCode: order.orderCode,
          printedCount: expectedCount,
        });
      };
      window.addEventListener('afterprint', handleAfterPrint, { once: true });
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  // Xử lý in hàng loạt nhiều đơn qua QZ Tray (fallback window.print nếu chưa mở QZ Tray)
  const handlePrintBatchReceipts = async (batchOrders: Order[]) => {
    setIsPrinting(true);
    const triggerBatchFallbackPrint = () => {
      console.info('[Batch Print Fallback] QZ Tray không khả dụng, dùng window.print()');
      setMsg({
        type: 'ok',
        text: 'Không tìm thấy QZ Tray — đang in hàng loạt theo cách thông thường (chọn máy in thủ công).',
      });
      const handleAfterPrint = async () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        setBatchPrintOrders(null);
        setBatchTestCount(null);
        try {
          for (const ord of batchOrders) {
            await markBillPrinted(ord.id, 'tong');
            if (printerConfig.splitBillsEnabled) {
              const reqs = getOrderBillRequirements(ord, menu, printerConfig);
              if (reqs.hasFood && printerConfig.comPrinterName?.trim()) await markBillPrinted(ord.id, 'com');
              if (reqs.hasDrink && printerConfig.nuocPrinterName?.trim()) await markBillPrinted(ord.id, 'nuoc');
            }
          }
        } catch (err) {
          console.warn('[Batch Print Fallback] markBillPrinted notice:', err);
        }
        await onRefresh();
        let expectedTotal = 0;
        for (const ord of batchOrders) {
          const reqs = getOrderBillRequirements(ord, menu, printerConfig);
          expectedTotal += printerConfig.splitBillsEnabled
            ? 1 + (reqs.hasFood && printerConfig.comPrinterName?.trim() ? 1 : 0) + (reqs.hasDrink && printerConfig.nuocPrinterName?.trim() ? 1 : 0)
            : 1;
        }
        setPrintSuccessInfo({
          orderCode: `${batchOrders.length} đơn hàng`,
          printedCount: expectedTotal,
          message: `Đã in thành công ${expectedTotal} phiếu cho ${batchOrders.length} đơn hàng`,
        });
      };
      window.addEventListener('afterprint', handleAfterPrint, { once: true });
      window.print();
    };

    try {
      const conn = await connectQz();
      if (!conn.success) {
        triggerBatchFallbackPrint();
        return;
      }

      let totalPrinted = 0;
      let hasAnyErrors = false;
      for (const ord of batchOrders) {
        const orderOwner = users.find((u) => u.id === ord.userId);
        const walletBalanceAfter = orderOwner?.walletBalance;
        const res = await printOrderToAllPrinters(
          ord,
          menu,
          printerConfig,
          walletBalanceAfter,
          receiptPaperSize
        );
        if (res.success) {
          totalPrinted += res.results.filter((r) => r.success).length;
        }
        if (res.hasErrors) {
          hasAnyErrors = true;
        }
        // Thêm khoảng nghỉ nhỏ ~300ms giữa các đơn để tránh tràn buffer máy in
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      setBatchPrintOrders(null);
      setBatchTestCount(null);
      await onRefresh();

      if (hasAnyErrors) {
        setMsg({
          type: 'err',
          text: `Đã in hàng loạt ${totalPrinted} phiếu POS (một số máy in có thể gặp lỗi). Vui lòng kiểm tra lại.`,
        });
      } else {
        setPrintSuccessInfo({
          orderCode: `${batchOrders.length} đơn hàng`,
          printedCount: totalPrinted,
          message: `Đã in thành công toàn bộ ${totalPrinted} phiếu cho ${batchOrders.length} đơn hàng`,
        });
      }
    } catch (err) {
      console.warn('[Batch Print Error] Fallback to window.print():', err);
      triggerBatchFallbackPrint();
    } finally {
      setIsPrinting(false);
    }
  };

  // Render badge trạng thái in bill (Tổng / Cơm / Nước) kèm nút đánh dấu thủ công
  const renderBillPrintBadges = (o: Order) => {
    const reqs = getOrderBillRequirements(o, menu);
    return (
      <div className="flex flex-wrap items-center gap-1 pt-1">
        {/* Bill Tổng (Luôn áp dụng) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleBillPrinted(o.id, 'tong', Boolean(o.printedTongAt));
          }}
          title={
            o.printedTongAt
              ? `Bill Tổng: Đã in lúc ${new Date(o.printedTongAt).toLocaleTimeString('vi-VN')} (Bấm để hủy đánh dấu)`
              : 'Bill Tổng: Chưa in (Bấm để đánh dấu đã in)'
          }
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
            o.printedTongAt
              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 shadow-2xs'
              : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200 hover:text-slate-600'
          }`}
        >
          {o.printedTongAt ? (
            <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[3]" />
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
          )}
          <span>Tổng</span>
        </button>

        {/* Bill Cơm (chỉ hiện nếu có món cơm) */}
        {reqs.hasFood && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleBillPrinted(o.id, 'com', Boolean(o.printedComAt));
            }}
            title={
              o.printedComAt
                ? `Bill Cơm: Đã in lúc ${new Date(o.printedComAt).toLocaleTimeString('vi-VN')} (Bấm để hủy đánh dấu)`
                : 'Bill Cơm: Chưa in (Bấm để đánh dấu đã in)'
            }
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
              o.printedComAt
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 shadow-2xs'
                : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200 hover:text-slate-600'
            }`}
          >
            {o.printedComAt ? (
              <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[3]" />
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            )}
            <span>Cơm</span>
          </button>
        )}

        {/* Bill Nước (chỉ hiện nếu có món nước) */}
        {reqs.hasDrink && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleBillPrinted(o.id, 'nuoc', Boolean(o.printedNuocAt));
            }}
            title={
              o.printedNuocAt
                ? `Bill Nước: Đã in lúc ${new Date(o.printedNuocAt).toLocaleTimeString('vi-VN')} (Bấm để hủy đánh dấu)`
                : 'Bill Nước: Chưa in (Bấm để đánh dấu đã in)'
            }
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
              o.printedNuocAt
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 shadow-2xs'
                : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200 hover:text-slate-600'
            }`}
          >
            {o.printedNuocAt ? (
              <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[3]" />
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            )}
            <span>Nước</span>
          </button>
        )}
      </div>
    );
  };

  // Site-isolated orders
  const siteOrders = useMemo(() => {
    return orders.filter((o) =>
      selectedSiteCode === 'g_group'
        ? o.siteId === 'g_group'
        : !o.siteId || o.siteId === 'hung_vuong'
    );
  }, [orders, selectedSiteCode]);

  // Overview metrics
  const activeOrders = useMemo(() => siteOrders.filter((o) => o.status !== 'cancelled'), [siteOrders]);
  const totalRevenue = useMemo(() => activeOrders.reduce((s, o) => s + o.totalAmount, 0), [activeOrders]);
  const roomDeliveryCount = useMemo(() => activeOrders.filter((o) => o.deliveryMethod === 'room_delivery').length, [activeOrders]);
  const dineInCount = useMemo(() => activeOrders.filter((o) => o.deliveryMethod === 'dine_in').length, [activeOrders]);

  // Tổng hợp món ăn cho Màn hình Nhà bếp (KDS) theo ngày lọc hiện tại
  const kitchenDishSummary = useMemo(() => {
    // Lọc theo ngày được chọn (hoặc tất cả các ngày nếu chọn 'all'), loại bỏ đơn hủy
    const targetOrders = (orderDateFilter && orderDateFilter !== 'all'
      ? siteOrders.filter((o) => {
          const d = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : '');
          return d === orderDateFilter && o.status !== 'cancelled';
        })
      : activeOrders);

    const map = new Map<string, {
      name: string;
      category: string;
      quantity: number;
      dineInQty: number;
      roomDeliveryQty: number;
      totalAmount: number;
      confirmedCount: number;
      preparingCount: number;
      completedCount: number;
      notes: string[];
    }>();

    for (const ord of targetOrders) {
      const items = getOrderDisplayItems(ord, menu);
      const isRoom = ord.deliveryMethod === 'room_delivery';
      const ordNote = (ord.note || ord.notes || '').trim();

      if (items && items.length > 0) {
        for (const it of items) {
          const dishName = it.name || 'Suất ăn Căn tin';
          const menuItem = menu.find((m) => m.name === dishName || m.id === it.menuItemId);
          const cat = menuItem?.category || 'Món chính';
          const curr = map.get(dishName) || {
            name: dishName,
            category: cat,
            quantity: 0,
            dineInQty: 0,
            roomDeliveryQty: 0,
            totalAmount: 0,
            confirmedCount: 0,
            preparingCount: 0,
            completedCount: 0,
            notes: [],
          };
          curr.quantity += it.quantity;
          curr.totalAmount += (it.price || 0) * it.quantity;
          if (isRoom) curr.roomDeliveryQty += it.quantity;
          else curr.dineInQty += it.quantity;

          if (ord.status === 'confirmed') curr.confirmedCount += it.quantity;
          else if (ord.status === 'preparing') curr.preparingCount += it.quantity;
          else if (ord.status === 'completed') curr.completedCount += it.quantity;

          if (ordNote && !curr.notes.includes(ordNote)) {
            curr.notes.push(ordNote);
          }
          map.set(dishName, curr);
        }
      } else {
        const dishName = 'Suất ăn Căn tin';
        const curr = map.get(dishName) || {
          name: dishName,
          category: 'Món chính',
          quantity: 0,
          dineInQty: 0,
          roomDeliveryQty: 0,
          totalAmount: 0,
          confirmedCount: 0,
          preparingCount: 0,
          completedCount: 0,
          notes: [],
        };
        curr.quantity += 1;
        curr.totalAmount += ord.totalAmount || 0;
        if (isRoom) curr.roomDeliveryQty += 1;
        else curr.dineInQty += 1;

        if (ord.status === 'confirmed') curr.confirmedCount += 1;
        else if (ord.status === 'preparing') curr.preparingCount += 1;
        else if (ord.status === 'completed') curr.completedCount += 1;

        if (ordNote && !curr.notes.includes(ordNote)) {
          curr.notes.push(ordNote);
        }
        map.set(dishName, curr);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.quantity - a.quantity);
  }, [orders, activeOrders, orderDateFilter, menu]);

  // Gom nhóm các món cần nấu theo danh mục để bếp quan sát khoa học hơn
  const kitchenDishesByCategory = useMemo(() => {
    const groups: Record<string, typeof kitchenDishSummary> = {};
    for (const d of kitchenDishSummary) {
      const cat = d.category || 'Món khác';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(d);
    }
    const result: { category: string; dishes: typeof kitchenDishSummary; totalQty: number }[] = [];
    for (const cat in groups) {
      const dishes = groups[cat].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
      const totalQty = dishes.reduce((sum, d) => sum + d.quantity, 0);
      result.push({ category: cat, dishes, totalQty });
    }
    return result.sort((a, b) => b.totalQty - a.totalQty);
  }, [kitchenDishSummary]);

  const dishSummary = kitchenDishSummary;

  const ordersByStatus = useMemo(() => ({
    confirmed: siteOrders.filter((o) => o.status === 'confirmed').length,
    preparing: siteOrders.filter((o) => o.status === 'preparing').length,
    completed: siteOrders.filter((o) => o.status === 'completed').length,
    cancelled: siteOrders.filter((o) => o.status === 'cancelled').length,
  }), [siteOrders]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await onRefresh(isSuperAdmin ? selectedSiteCode : userSiteCode);
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToken(text);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  // Menu Category List
  const menuCategories = useMemo(() => {
    const set = new Set<string>();
    menu.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return ['all', ...Array.from(set)];
  }, [menu]);

  // Filtered Menu
  const filteredMenu = useMemo(() => {
    return menu.filter((item) => {
      // Lọc tách biệt tuyệt đối theo Cơ sở (Site)
      const matchSite = selectedSiteCode === 'g_group'
        ? (item.siteId === 'g_group' || (item.availableSiteIds && item.availableSiteIds.includes('g_group')))
        : (item.siteId === 'hung_vuong' || !item.siteId || (item.availableSiteIds && item.availableSiteIds.includes('hung_vuong')));
      const matchCat = menuFilterCat === 'all' || item.category === menuFilterCat;
      const matchSearch =
        item.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
        item.description.toLowerCase().includes(menuSearch.toLowerCase());
      const matchDisplay =
        menuDisplayFilter === 'all'
          ? true
          : menuDisplayFilter === 'visible'
          ? item.isActive !== false
          : item.isActive === false;
      return matchSite && matchCat && matchSearch && matchDisplay;
    });
  }, [menu, selectedSiteCode, menuFilterCat, menuSearch, menuDisplayFilter]);

  // Danh sách các ngày có đơn hàng trong hệ thống (sắp xếp ngày mới nhất lên đầu)
  const availableOrderDates = useMemo(() => {
    const set = new Set<string>();
    for (const o of orders) {
      const matchSite =
        selectedSiteCode === 'g_group'
          ? o.siteId === 'g_group'
          : !o.siteId || o.siteId === 'hung_vuong';
      if (!matchSite) continue;
      const d = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : '');
      if (d) set.add(d);
    }
    return Array.from(set).sort().reverse();
  }, [orders, selectedSiteCode]);

  // Mặc định chọn ngày mới nhất có đơn hàng khi mở portal
  useEffect(() => {
    if (!orderDateFilter && availableOrderDates.length > 0) {
      setOrderDateFilter(availableOrderDates[0]);
    }
  }, [availableOrderDates, orderDateFilter]);

  // Phân bổ đơn hàng cho Màn hình Nhà Bếp (KDS) theo 3 trạng thái
  const targetKdsOrders = useMemo(() => {
    return (orderDateFilter && orderDateFilter !== 'all'
      ? orders.filter((o) => {
          const matchSite =
            selectedSiteCode === 'g_group'
              ? o.siteId === 'g_group'
              : !o.siteId || o.siteId === 'hung_vuong';
          const d = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : '');
          return matchSite && d === orderDateFilter && o.status !== 'cancelled';
        })
      : orders.filter((o) => {
          const matchSite =
            selectedSiteCode === 'g_group'
              ? o.siteId === 'g_group'
              : !o.siteId || o.siteId === 'hung_vuong';
          return matchSite && o.status !== 'cancelled';
        })
    ).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()); // Cũ nhất nấu trước (FIFO)
  }, [orders, orderDateFilter, selectedSiteCode]);

  const kdsConfirmedOrders = useMemo(
    () => targetKdsOrders.filter((o) => o.status === 'confirmed'),
    [targetKdsOrders]
  );
  const kdsPreparingOrders = useMemo(
    () => targetKdsOrders.filter((o) => o.status === 'preparing'),
    [targetKdsOrders]
  );
  const kdsCompletedOrders = useMemo(
    () => targetKdsOrders.filter((o) => o.status === 'completed'),
    [targetKdsOrders]
  );

  // Filtered Orders (Sorted newest first)
  const filteredOrders = useMemo(() => {
    return orders
      .filter((o) => {
        // Lọc theo Site
        const matchSite =
          selectedSiteCode === 'g_group'
            ? o.siteId === 'g_group'
            : !o.siteId || o.siteId === 'hung_vuong';
        const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
        const matchDelivery = orderDeliveryFilter === 'all' || o.deliveryMethod === orderDeliveryFilter;
        // Lọc theo trạng thái thanh toán
        const matchPayment =
          orderPaymentFilter === 'all'
            ? true
            : orderPaymentFilter === 'pending'
            ? o.paymentStatus === 'pending'
            : o.paymentStatus === 'paid' || (!o.paymentStatus && !o.isGuest);
        const orderDate = o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : '');
        const matchDate =
          !orderDateFilter ||
          orderDateFilter === 'all' ||
          (orderPaymentFilter === 'pending' && o.paymentStatus === 'pending') ||
          orderDate === orderDateFilter;
        const matchUnprinted = !onlyUnprintedFilter || !isOrderFullyPrinted(o, menu);
        const matchSearch =
          o.orderCode.toLowerCase().includes(orderSearch.toLowerCase()) ||
          o.userName.toLowerCase().includes(orderSearch.toLowerCase()) ||
          (o.roomNumber && o.roomNumber.toLowerCase().includes(orderSearch.toLowerCase())) ||
          (o.note && o.note.toLowerCase().includes(orderSearch.toLowerCase())) ||
          (o.notes && o.notes.toLowerCase().includes(orderSearch.toLowerCase()));
        return matchSite && matchStatus && matchDelivery && matchPayment && matchDate && matchSearch && matchUnprinted;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, selectedSiteCode, orderStatusFilter, orderDeliveryFilter, orderPaymentFilter, orderDateFilter, orderSearch, onlyUnprintedFilter, menu]);

  // Đếm số đơn khách lẻ đang chờ xác nhận thanh toán (Pending Payment)
  const pendingPaymentOrdersCount = useMemo(() => {
    return orders.filter(
      (o) =>
        (selectedSiteCode === 'g_group' ? o.siteId === 'g_group' : !o.siteId || o.siteId === 'hung_vuong') &&
        o.paymentStatus === 'pending' &&
        o.status !== 'cancelled'
    ).length;
  }, [orders, selectedSiteCode]);

  // Đếm số đơn chưa in đủ bill (không tính đơn đã hủy)
  const unprintedOrdersCount = useMemo(() => {
    return orders.filter((o) => {
      const matchSite =
        selectedSiteCode === 'g_group'
          ? o.siteId === 'g_group'
          : !o.siteId || o.siteId === 'hung_vuong';
      return matchSite && o.status !== 'cancelled' && !isOrderFullyPrinted(o, menu);
    }).length;
  }, [orders, selectedSiteCode, menu]);

  // Disabled users count (chỉ đếm cán bộ thuộc site đang chọn)
  const disabledUsersCount = useMemo(() => {
    return users.filter((u) => {
      const matchSite = selectedSiteCode === 'g_group' ? u.siteId === 'g_group' : !u.siteId || u.siteId === 'hung_vuong';
      return matchSite && Boolean(u.isDisabled || (u.isActive === false && Number(u.walletBalance ?? 0) > 0));
    }).length;
  }, [users, selectedSiteCode]);

  // Pending users count for approval (chỉ đếm cán bộ thuộc site đang chọn)
  const pendingUsersCount = useMemo(() => {
    return users.filter((u) => {
      const matchSite = selectedSiteCode === 'g_group' ? u.siteId === 'g_group' : !u.siteId || u.siteId === 'hung_vuong';
      return matchSite && Boolean(!u.isDisabled && u.isActive === false && Number(u.walletBalance ?? 0) === 0);
    }).length;
  }, [users, selectedSiteCode]);

  // Active users count (chỉ đếm cán bộ thuộc site đang chọn)
  const activeUsersCount = useMemo(() => {
    return users.filter((u) => {
      const matchSite = selectedSiteCode === 'g_group' ? u.siteId === 'g_group' : !u.siteId || u.siteId === 'hung_vuong';
      if (!matchSite) return false;
      const isDis = Boolean(u.isDisabled || (u.isActive === false && Number(u.walletBalance ?? 0) > 0));
      const isPend = Boolean(!u.isDisabled && u.isActive === false && Number(u.walletBalance ?? 0) === 0);
      return !isDis && !isPend;
    }).length;
  }, [users, selectedSiteCode]);

  // Filtered Users (CHỈ lọc cán bộ đúng site đang chọn)
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchSite = selectedSiteCode === 'g_group' ? u.siteId === 'g_group' : !u.siteId || u.siteId === 'hung_vuong';
      if (!matchSite) return false;

      const isDis = Boolean(u.isDisabled || (u.isActive === false && Number(u.walletBalance ?? 0) > 0));
      const isPend = Boolean(!u.isDisabled && u.isActive === false && Number(u.walletBalance ?? 0) === 0);
      const isAct = !isDis && !isPend;

      let matchStatus = true;
      if (userStatusFilter === 'pending') {
        matchStatus = isPend;
      } else if (userStatusFilter === 'active') {
        matchStatus = isAct;
      } else if (userStatusFilter === 'disabled') {
        matchStatus = isDis;
      }

      const matchSearch =
        (u.name || '').toLowerCase().includes(userSearch.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(userSearch.toLowerCase()) ||
        (u.department || '').toLowerCase().includes(userSearch.toLowerCase());
      return matchStatus && matchSearch;
    });
  }, [users, selectedSiteCode, userSearch, userStatusFilter]);

  // User map for quick profile lookup in orders and overview
  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => {
      if (u.id) map.set(u.id, u);
      if (u.phoneNumber) map.set(u.phoneNumber, u);
    });
    return map;
  }, [users]);

  // Pagination states for all table tabs
  const [overviewOrderPage, setOverviewOrderPage] = useState(1);
  const [overviewOrderPageSize, setOverviewOrderPageSize] = useState(20);

  const [orderPage, setOrderPage] = useState(1);
  const [orderPageSize, setOrderPageSize] = useState(10);

  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(10);

  const [menuPage, setMenuPage] = useState(1);
  const [menuPageSize, setMenuPageSize] = useState(12);

  const [qrPage, setQrPage] = useState(1);
  const [qrPageSize, setQrPageSize] = useState(10);
  const [qrSearch, setQrSearch] = useState('');
  const [qrStatusFilter, setQrStatusFilter] = useState<'all' | 'active' | 'disabled' | 'used' | 'expired'>('all');
  const [togglingQRToken, setTogglingQRToken] = useState<string | null>(null);
  const [deletingQRToken, setDeletingQRToken] = useState<string | null>(null);

  // Reset page numbers when search / filters change
  useEffect(() => {
    setOrderPage(1);
  }, [orderStatusFilter, orderDeliveryFilter, orderDateFilter, orderSearch, onlyUnprintedFilter]);

  useEffect(() => {
    setUserPage(1);
  }, [userStatusFilter, userSearch]);

  useEffect(() => {
    setMenuPage(1);
  }, [menuSearch, menuFilterCat]);

  useEffect(() => {
    setQrPage(1);
  }, [qrSearch, qrStatusFilter]);

  // Paginated Slices
  const sortedOverviewOrders = useMemo(() => {
    return [...orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [orders]);

  const paginatedOverviewOrders = useMemo(() => {
    const start = (overviewOrderPage - 1) * overviewOrderPageSize;
    return sortedOverviewOrders.slice(start, start + overviewOrderPageSize);
  }, [sortedOverviewOrders, overviewOrderPage, overviewOrderPageSize]);

  const paginatedOrders = useMemo(() => {
    const start = (orderPage - 1) * orderPageSize;
    return filteredOrders.slice(start, start + orderPageSize);
  }, [filteredOrders, orderPage, orderPageSize]);

  const paginatedUsers = useMemo(() => {
    const start = (userPage - 1) * userPageSize;
    return filteredUsers.slice(start, start + userPageSize);
  }, [filteredUsers, userPage, userPageSize]);

  const filteredUsersTotals = useMemo(() => {
    return filteredUsers.reduce(
      (acc, u) => {
        const walletBalance = Number(u.walletBalance ?? 0);
        const monthlyAllowance = Number(u.monthlyAllowance ?? 0);
        const usedAmount = Math.max(0, monthlyAllowance - walletBalance);
        acc.walletBalance += walletBalance;
        acc.usedAmount += usedAmount;
        acc.monthlyAllowance += monthlyAllowance;
        return acc;
      },
      { walletBalance: 0, usedAmount: 0, monthlyAllowance: 0 }
    );
  }, [filteredUsers]);

  const paginatedMenu = useMemo(() => {
    const start = (menuPage - 1) * menuPageSize;
    return filteredMenu.slice(start, start + menuPageSize);
  }, [filteredMenu, menuPage, menuPageSize]);

  // Enriched QR Tokens with real-time dynamic usage from Orders
  const enrichedTokens = useMemo(() => {
    return tokens
      .filter((t) => (selectedSiteCode === 'g_group' ? t.siteId === 'g_group' : !t.siteId || t.siteId === 'hung_vuong'))
      .map((t) => {
      const cleanToken = t.token.trim().toUpperCase();
      const matchingOrders = orders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          ((o.exceptionTokenUsed && o.exceptionTokenUsed.trim().toUpperCase() === cleanToken) ||
           ((o as any).used_qr_token && String((o as any).used_qr_token).trim().toUpperCase() === cleanToken) ||
           (o.note && o.note.toUpperCase().includes(cleanToken)))
      );

      const actualOrdersCount = matchingOrders.length;
      const effectiveUsed = Math.max(Number(t.usedCount) || 0, actualOrdersCount);
      const qty = Number(t.quantity) || 1;
      const remaining = Math.max(0, qty - effectiveUsed);
      const isFullyUsed = t.isUsed || remaining <= 0;
      const isExpired = new Date(t.expiresAt).getTime() < Date.now();
      const isDisabled = Boolean(t.isDisabled);

      const usedUserNames = Array.from(
        new Set(matchingOrders.map((o) => o.userName || '').filter(Boolean))
      );

      return {
        ...t,
        quantity: qty,
        usedCount: effectiveUsed,
        remaining,
        isFullyUsed,
        isExpired,
        isDisabled,
        matchingOrdersCount: actualOrdersCount,
        usedUserNames,
        matchingOrders,
      };
    });
  }, [tokens, orders, selectedSiteCode]);

  const filteredTokens = useMemo(() => {
    return enrichedTokens.filter((t) => {
      const matchSearch =
        !qrSearch.trim() ||
        t.token.toLowerCase().includes(qrSearch.toLowerCase()) ||
        (t.note && t.note.toLowerCase().includes(qrSearch.toLowerCase())) ||
        (t.createdByName && t.createdByName.toLowerCase().includes(qrSearch.toLowerCase())) ||
        t.usedUserNames.some((u) => u.toLowerCase().includes(qrSearch.toLowerCase()));

      if (!matchSearch) return false;

      if (qrStatusFilter === 'active') {
        return !t.isDisabled && !t.isExpired && !t.isFullyUsed;
      }
      if (qrStatusFilter === 'disabled') {
        return t.isDisabled;
      }
      if (qrStatusFilter === 'used') {
        return t.isFullyUsed;
      }
      if (qrStatusFilter === 'expired') {
        return t.isExpired && !t.isFullyUsed && !t.isDisabled;
      }
      return true;
    });
  }, [enrichedTokens, qrSearch, qrStatusFilter]);

  const paginatedTokens = useMemo(() => {
    const start = (qrPage - 1) * qrPageSize;
    return filteredTokens.slice(start, start + qrPageSize);
  }, [filteredTokens, qrPage, qrPageSize]);

  // Handle Approve User & Fund Initial Wallet
  const handleApproveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingUser) return;
    setIsApproving(true);
    try {
      await approveUserAndFundWallet(
        {
          userId: approvingUser.id,
          walletAmount: approvalWalletAmount,
          note: approvalNote,
        },
        currentUser
      );
      setMsg({
        type: 'ok',
        text: `Đã phê duyệt tài khoản "${approvingUser.name}" và cấp hạn mức ví ${formatVnd(approvalWalletAmount)} thành công!`,
      });
      setApprovingUser(null);
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Lỗi khi phê duyệt tài khoản' });
    } finally {
      setIsApproving(false);
    }
  };

  // Handle Order status update with loading indicator
  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    setUpdatingOrderId(orderId);
    try {
      const result = await updateOrderStatus(orderId, status, currentUser);
      if (result && !result.success) {
        setMsg({ type: 'err', text: result.error || 'Không thể cập nhật trạng thái đơn hàng.' });
      }
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Lỗi khi cập nhật trạng thái đơn hàng' });
      onRefresh();
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Xác nhận thanh toán tiền mặt / Chuyển khoản VietQR từ khách lẻ (Site G-Group hoặc chung)
  const handleConfirmGuestPayment = async (order: Order) => {
    setConfirmingPaymentOrderId(order.id);
    try {
      const res = await confirmGuestPayment(order.id, currentUser);
      if (res.success) {
        setMsg({
          type: 'ok',
          text: `Đã xác nhận thanh toán đơn hàng ${order.orderCode} (${order.userName || 'Khách lẻ'})! Đơn đã chuyển sang trạng thái sẵn sàng chế biến.`,
        });
        onRefresh();

        // Tự động đẩy vào hàng đợi in tuần tự FIFO nếu chế độ Auto-Print đang bật
        enqueueAutoPrintOrder(order.id, { ...order, paymentStatus: 'paid' });
      } else {
        setMsg({ type: 'err', text: res.error || 'Không thể xác nhận thanh toán.' });
      }
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Lỗi khi xác nhận thanh toán đơn hàng.' });
    } finally {
      setConfirmingPaymentOrderId(null);
    }
  };

  // Từ chối đơn hàng khách lẻ (chưa chuyển khoản hoặc hết món)
  const handleRejectGuestPayment = async () => {
    if (!rejectingOrder) return;
    setIsRejecting(true);
    try {
      const reason = rejectReason.trim() || 'Nhân viên Căn tin đã từ chối đơn hàng';
      const res = await rejectGuestPayment(rejectingOrder.id, reason);
      if (res.success) {
        setMsg({
          type: 'ok',
          text: `Đã từ chối đơn hàng ${rejectingOrder.orderCode}. Màn hình khách lẻ sẽ nhận thông báo tức thì.`,
        });
        setRejectingOrder(null);
        setRejectReason('');
        onRefresh();
      } else {
        setMsg({ type: 'err', text: res.error || 'Không thể từ chối đơn hàng.' });
      }
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Lỗi khi từ chối đơn hàng.' });
    } finally {
      setIsRejecting(false);
    }
  };

  // Create QR
  const handleCreateQR = async () => {
    setIsCreatingQR(true);
    try {
      const token = await createQRToken(currentUser, qrNote, qrExpiryMins, qrQuantity, selectedSiteCode);
      setMsg({
        type: 'ok',
        text: `Đã tạo mã QR: ${token.token} (Hiệu lực ${qrExpiryMins} phút, số lượt đặt: ${qrQuantity} lượt)`,
      });
      setIsCreateQROpen(false);
      onRefresh();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message || 'Lỗi khi tạo mã QR' });
    } finally {
      setIsCreatingQR(false);
    }
  };

  // Toggle QR Disable / Enable
  const handleToggleQRDisable = async (tokenString: string, currentIsDisabled: boolean) => {
    const nextDisabled = !currentIsDisabled;
    setTogglingQRToken(tokenString);
    try {
      await toggleQRTokenStatus(tokenString, nextDisabled);
      setMsg({
        type: 'ok',
        text: nextDisabled
          ? `Đã vô hiệu hóa mã QR "${tokenString}". Người dùng sẽ không thể sử dụng mã này để đặt món.`
          : `Đã kích hoạt lại mã QR "${tokenString}". Mã hiện đã có thể sử dụng bình thường.`,
      });
      onRefresh();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message || 'Lỗi khi cập nhật trạng thái mã QR' });
    } finally {
      setTogglingQRToken(null);
    }
  };

  // Delete QR
  const handleDeleteQR = async (tokenString: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa vĩnh viễn mã QR "${tokenString}" không?`)) {
      return;
    }
    setDeletingQRToken(tokenString);
    try {
      await deleteQRToken(tokenString);
      setMsg({ type: 'ok', text: `Đã xóa mã QR "${tokenString}" thành công.` });
      onRefresh();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message || 'Lỗi khi xóa mã QR' });
    } finally {
      setDeletingQRToken(null);
    }
  };

  const [isDeletingAllQR, setIsDeletingAllQR] = useState(false);

  const handleDeleteAllQR = async () => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa TOÀN BỘ danh sách mã QR ngoại lệ không? Thao tác này sẽ xóa vĩnh viễn và không thể hoàn tác.')) {
      return;
    }
    setIsDeletingAllQR(true);
    try {
      await deleteAllQRTokens(selectedSiteCode);
      setMsg({ type: 'ok', text: 'Đã xóa toàn bộ mã QR ngoại lệ thành công.' });
      onRefresh();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message || 'Lỗi khi xóa tất cả mã QR' });
    } finally {
      setIsDeletingAllQR(false);
    }
  };

  // Adjust stock
  const handleToggleStock = async (item: MenuItem, delta: number) => {
    try {
      await updateMenuItem(
        item.id,
        { currentStock: Math.max(0, item.currentStock + delta) },
        currentUser
      );
      onRefresh();
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message });
    }
  };

  // Xuất thực đơn cơ sở hiện tại ra file Excel chuẩn định dạng import
  const handleExportMenu = () => {
    if (!menu || menu.length === 0) {
      setMsg({ type: 'err', text: 'Thực đơn hiện tại không có món nào để xuất file Excel.' });
      return;
    }
    const currentSite = sitesList.find((s) => s.code === selectedSiteCode) || DEFAULT_SITES[0];
    exportMenuToExcel(menu, currentSite.name, selectedSiteCode);
    setMsg({
      type: 'ok',
      text: `Đã xuất ${menu.length} món ăn của cơ sở "${currentSite.name}" ra file Excel thành công! Bạn có thể sử dụng file này để nhập (import) sang site khác.`,
    });
  };

  // Bật/tắt trạng thái hiển thị món ăn trên menu cho khách hàng
  const handleToggleDishVisibility = async (item: MenuItem) => {
    const nextStatus = item.isActive === false;
    try {
      await updateMenuItem(item.id, { isActive: nextStatus }, currentUser);
      setMsg({
        type: 'ok',
        text: nextStatus
          ? `Đã bật hiển thị món "${item.name}" cho khách hàng!`
          : `Đã tắt hiển thị món "${item.name}" khỏi thực đơn khách hàng!`,
      });
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Lỗi khi cập nhật trạng thái hiển thị món' });
    }
  };

  // Vô hiệu hóa hoặc Kích hoạt lại tài khoản cán bộ
  const handleConfirmToggleUserDisabled = async () => {
    if (!disablingUser) return;
    setIsTogglingUserDisabled(true);
    try {
      await setUserDisabledStatus(disablingUser.user.id, disablingUser.willDisable, currentUser);
      setMsg({
        type: 'ok',
        text: disablingUser.willDisable
          ? `Đã vô hiệu hóa tài khoản "${disablingUser.user.name}". Tài khoản này không thể đăng nhập hoặc đặt món.`
          : `Đã mở lại tài khoản "${disablingUser.user.name}". Cán bộ đã có thể đăng nhập và đặt suất ăn bình thường.`,
      });
      setDisablingUser(null);
      await onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Lỗi khi cập nhật trạng thái tài khoản' });
    } finally {
      setIsTogglingUserDisabled(false);
    }
  };

  // Add new dish
  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAddingDish(true);
    try {
      await createMenuItem(
        {
          name: newDish.name.trim(),
          category: newDish.category,
          description: newDish.description.trim(),
          price: Number(newDish.price),
          preparedStock: Number(newDish.preparedStock),
          currentStock: Number(newDish.preparedStock),
          imageUrl:
            newDish.imageUrl.trim() ||
            'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&auto=format&fit=crop',
          isActive: true,
          forDate: getTomorrowStr(),
          availableSiteIds: [selectedSiteCode],
        },
        currentUser
      );
      setMsg({ type: 'ok', text: `Đã thêm món "${newDish.name}" vào thực đơn ngày mai!` });
      setIsAddDishOpen(false);
      setNewDish({
        name: '',
        category: 'Cơm trưa',
        description: '',
        price: 35000,
        preparedStock: 50,
        imageUrl:
          'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&auto=format&fit=crop',
      });
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi thêm món mới' });
    } finally {
      setIsAddingDish(false);
    }
  };

  // Update wallet
  const handleUpdateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletModalUser) return;
    setIsUpdatingWallet(true);
    try {
      const newBal = Math.max(0, walletModalUser.walletBalance + walletAmountChange);
      await updateUserWallet(walletModalUser.id, newBal, walletNote);
      setMsg({
        type: 'ok',
        text: `Đã cập nhật ví cho ${walletModalUser.name}: ${formatVnd(walletModalUser.walletBalance)} → ${formatVnd(newBal)}`,
      });
      setWalletModalUser(null);
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi cập nhật ví' });
    } finally {
      setIsUpdatingWallet(false);
    }
  };

  // Image Upload handler (From local computer)
  const handleImageFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'new' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: 'err', text: 'Kích thước file ảnh không được vượt quá 5MB.' });
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      if (target === 'new') {
        setNewDish((prev) => ({ ...prev, imageUrl: base64 }));
      } else if (target === 'edit' && editDishForm) {
        setEditDishForm((prev) => (prev ? { ...prev, imageUrl: base64 } : null));
      }
      setMsg({ type: 'ok', text: `Đã tải lên ảnh từ máy tính (${file.name})` });
    } catch (err: any) {
      setMsg({ type: 'err', text: 'Không thể đọc file ảnh từ máy tính.' });
    }
  };

  // Start Edit Dish
  const handleStartEditDish = (item: MenuItem) => {
    setEditingDish(item);
    setEditDishForm({
      id: item.id,
      name: item.name,
      category: item.category as any,
      description: item.description || '',
      price: item.price,
      preparedStock: item.preparedStock,
      currentStock: item.currentStock,
      imageUrl: item.imageUrl || '',
      isActive: item.isActive,
    });
  };

  // Save Edit Dish
  const handleSaveEditDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDish || !editDishForm) return;

    setIsSavingDish(true);
    try {
      await updateMenuItem(
        editingDish.id,
        {
          name: editDishForm.name.trim(),
          category: editDishForm.category,
          description: editDishForm.description.trim(),
          price: Number(editDishForm.price),
          preparedStock: Number(editDishForm.preparedStock),
          currentStock: Number(editDishForm.currentStock),
          imageUrl: editDishForm.imageUrl.trim(),
          isActive: editDishForm.isActive,
        },
        currentUser
      );
      setMsg({ type: 'ok', text: `Đã cập nhật món ăn "${editDishForm.name}" thành công!` });
      setEditingDish(null);
      setEditDishForm(null);
      onRefresh();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi cập nhật món ăn' });
    } finally {
      setIsSavingDish(false);
    }
  };

  // Create New User (Synced with Supabase)
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    try {
      const targetSiteId = isSuperAdmin ? (newUserForm.siteId || selectedSiteCode) : userSiteCode;
      const created = await createUserByAdmin(
        {
          name: newUserForm.name.trim(),
          email: newUserForm.email.trim(),
          password: newUserForm.password.trim(),
          role: newUserForm.role,
          department: newUserForm.department.trim(),
          phoneNumber: newUserForm.phoneNumber.trim(),
          defaultRoom: newUserForm.defaultRoom.trim(),
          walletBalance: Number(newUserForm.walletBalance),
          monthlyAllowance: Number(newUserForm.monthlyAllowance),
          siteId: targetSiteId,
        },
        currentUser
      );
      setMsg({
        type: 'ok',
        text: `Đã tạo thành viên "${created.name}" (${created.email}) thuộc cơ sở ${targetSiteId === 'hung_vuong' ? 'ĐH Hùng Vương' : 'G-Group'} thành công!`,
      });
      setIsAddUserOpen(false);
      setNewUserForm({
        name: '',
        email: '',
        password: 'Canteen@123456',
        role: 'teacher',
        department: 'Tổ Chuyên Môn',
        phoneNumber: '',
        defaultRoom: '',
        walletBalance: MONTHLY_WALLET_ALLOWANCE,
        monthlyAllowance: MONTHLY_WALLET_ALLOWANCE,
        siteId: '',
      });
      onRefresh(isSuperAdmin ? selectedSiteCode : userSiteCode);
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi tạo thành viên mới' });
    } finally {
      setIsCreatingUser(false);
    }
  };

  // Batch Print Selection Helpers
  const toggleSelectOrder = (orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const toggleSelectAllOrders = () => {
    if (selectedOrderIds.length === filteredOrders.length) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(filteredOrders.map((o) => o.id));
    }
  };

  const selectPendingKitchenOrders = () => {
    const kitchenOrders = siteOrders.filter(
      (o) => o.status === 'confirmed' || o.status === 'preparing'
    );
    setSelectedOrderIds(kitchenOrders.map((o) => o.id));
    if (kitchenOrders.length > 0) {
      setBatchPrintOrders(kitchenOrders);
      setBatchTestCount(null);
    } else {
      setMsg({ type: 'ok', text: 'Hiện không có đơn nào đang chờ nấu hoặc đang nấu.' });
    }
  };

  const isGGroupSite = selectedSiteCode === 'g_group' || activeSite.code === 'g_group';
  const showStaffTab = isSuperAdmin || (!isGGroupSite && activeSite.features?.staffTab !== false);
  const showQrTab = isSuperAdmin || (!isGGroupSite && activeSite.features?.qrException !== false);

  const navItems = [
    { id: 'overview' as Tab, label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'menu' as Tab, label: 'Thực đơn ngày mai', icon: UtensilsCrossed, badge: filteredMenu.length },
    {
      id: 'orders' as Tab,
      label: 'Bảng Đơn hàng',
      icon: Receipt,
      badge: filteredOrders.length,
    },
    {
      id: 'kitchen' as Tab,
      label: 'Màn hình bếp',
      icon: ChefHat,
      badge: ordersByStatus.confirmed + ordersByStatus.preparing,
    },
    ...(showStaffTab
      ? [
          {
            id: 'users' as Tab,
            label: 'Cán bộ & Ví suất ăn',
            icon: Users,
            badge: pendingUsersCount > 0 ? pendingUsersCount : undefined,
            isPendingBadge: pendingUsersCount > 0,
          },
        ]
      : []),
    ...(showQrTab
      ? [{ id: 'qr' as Tab, label: 'Mã QR Ngoại lệ', icon: QrCode }]
      : []),
    ...(currentUser?.role === 'admin' || currentUser?.role === 'super_admin'
      ? [
          { id: 'printers' as Tab, label: 'Cài đặt máy in', icon: Printer },
          { id: 'bank_qr' as Tab, label: 'Mã QR & Ngân hàng', icon: CreditCard },
        ]
      : []),
  ];

  useEffect(() => {
    if (!isSuperAdmin) {
      if (isGGroupSite && (tab === 'users' || tab === 'qr')) {
        setTab('overview');
      } else if (!showStaffTab && tab === 'users') {
        setTab('overview');
      } else if (!showQrTab && tab === 'qr') {
        setTab('overview');
      }
    }
  }, [isSuperAdmin, isGGroupSite, showStaffTab, showQrTab, tab]);

  const handleSelectTab = (selectedTab: Tab) => {
    setTab(selectedTab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-800 font-sans selection:bg-indigo-600 selection:text-white">
      {/* Mobile Top Navbar */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30 shadow-xs">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            aria-label="Mở menu quản trị"
          >
            <MenuIcon className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-xs">
              {selectedSiteCode === 'hung_vuong' ? <Building2 className="w-4 h-4" /> : <Store className="w-4 h-4" />}
            </div>
            <div>
              <span className="font-bold text-slate-900 text-xs block leading-tight">
                {selectedSiteCode === 'hung_vuong' ? 'ĐH Hùng Vương' : 'Canteen G-Group'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium">Portal Quản Lý</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Site Switch Mobile: CHỈ hiện khi là super_admin */}
          {isSuperAdmin && (
            <button
              onClick={() => handleSwitchSite(selectedSiteCode === 'hung_vuong' ? 'g_group' : 'hung_vuong')}
              className="px-2 py-1 bg-slate-100 text-slate-700 font-bold rounded-lg text-[11px] border border-slate-200 cursor-pointer min-h-[38px] flex items-center gap-1"
              title="Đổi cơ sở quản lý (Dành riêng cho Super Admin)"
            >
              <RotateCcw className="w-3 h-3 text-indigo-600" />
              <span>{selectedSiteCode === 'hung_vuong' ? 'G-Group' : 'Hùng Vương'}</span>
            </button>
          )}

          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-2 text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
          {onSwitchToOrder && (
            <button
              onClick={onSwitchToOrder}
              className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 font-semibold rounded-lg text-xs flex items-center gap-1 border border-indigo-200 cursor-pointer min-h-[44px]"
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">App Đặt món</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Desktop persistent + Mobile slide-over) */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 w-72 md:w-64 bg-white border-r border-slate-200 flex flex-col justify-between flex-shrink-0 transition-transform duration-300 ease-in-out md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:shadow-none'
        }`}
      >
        <div>
          {/* Logo & Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center">
              <BrandLogo height={48} />
            </div>

            <button
              onClick={() => setMobileMenuOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 md:hidden rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Site Selector in Sidebar */}
          <div className="p-3 border-b border-slate-100 bg-slate-50/70">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>Cơ sở Căn tin:</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {selectedSiteCode === 'hung_vuong' ? 'ĐH Hùng Vương' : 'G-Group'}
              </span>
            </div>
            {isSuperAdmin ? (
              <div className="grid grid-cols-2 gap-1.5 bg-slate-200/60 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSwitchSite('hung_vuong')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    selectedSiteCode === 'hung_vuong'
                      ? 'bg-white text-indigo-700 shadow-2xs font-extrabold border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Đại học Hùng Vương (Giáo viên / Cán bộ & Ví suất ăn)"
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Hùng Vương</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSite('g_group')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    selectedSiteCode === 'g_group'
                      ? 'bg-white text-indigo-700 shadow-2xs font-extrabold border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Canteen G-Group (Khách lẻ & Thanh toán VietQR)"
                >
                  <Store className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">G-Group</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 p-2 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="w-6 h-6 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                  {userSiteCode === 'hung_vuong' ? <Building2 className="w-3.5 h-3.5" /> : <Store className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-slate-800 block truncate">
                    {userSiteCode === 'hung_vuong' ? 'Đại học Hùng Vương' : 'Canteen G-Group'}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">Cơ sở gắn cố định với tài khoản</span>
                </div>
              </div>
            )}
          </div>

          {/* Timegate indicator in sidebar */}
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Cổng đặt hôm nay:</span>
            <span
              className={`font-bold flex items-center gap-1.5 ${
                timeStatus.isOpen ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  timeStatus.isOpen ? 'bg-emerald-500' : 'bg-rose-500'
                } animate-pulse`}
              />
              {timeStatus.isOpen ? `Mở (đến ${timeStatus.closesAt || '16:00'})` : 'Đã đóng'}
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition cursor-pointer min-h-[44px] ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/25'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
                        (item as any).isPendingBadge
                          ? 'bg-amber-500 text-white animate-pulse'
                          : isActive
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {(item as any).isPendingBadge && (
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                      )}
                      <span>
                        {item.badge}
                        {(item as any).isPendingBadge ? ' chờ duyệt' : ''}
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer User Info */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center font-extrabold text-xs flex-shrink-0">
                {currentUser.name.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">{currentUser.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{currentUser.roleTitle || 'Quản lý'}</p>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {onSwitchToOrder && (
            <button
              onClick={onSwitchToOrder}
              className="w-full py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs min-h-[44px]"
            >
              <UtensilsCrossed className="w-4 h-4 text-teal-600" />
              <span>Chuyển sang App Đặt món</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50">
        {/* Desktop Header */}
        <header className="hidden md:flex h-16 bg-white border-b border-slate-200 px-6 items-center justify-between z-10 flex-shrink-0 shadow-2xs">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-extrabold text-slate-900 capitalize">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
            <span className="text-xs text-slate-400">· Ngày phục vụ: {getTomorrowStr()}</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Site Switcher in Desktop Header */}
            {isSuperAdmin ? (
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => handleSwitchSite('hung_vuong')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer min-h-[34px] ${
                    selectedSiteCode === 'hung_vuong'
                      ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Cơ sở Đại học Hùng Vương"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>ĐH Hùng Vương</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSite('g_group')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer min-h-[34px] ${
                    selectedSiteCode === 'g_group'
                      ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Cơ sở Canteen G-Group"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Canteen G-Group</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 min-h-[34px]">
                {userSiteCode === 'hung_vuong' ? <Building2 className="w-3.5 h-3.5 text-indigo-600" /> : <Store className="w-3.5 h-3.5 text-indigo-600" />}
                <span>{userSiteCode === 'hung_vuong' ? 'ĐH Hùng Vương' : 'Canteen G-Group'}</span>
              </div>
            )}

            {/* Quick Auto-Print Toggle in Header */}
            <button
              onClick={handleToggleAutoPrint}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border shadow-2xs min-h-[40px] ${
                autoPrintConfig.enabled
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
              }`}
              title={`Tự động in bill khi có đơn mới: ${
                autoPrintConfig.enabled ? 'Đang BẬT' : 'Đang TẮT'
              }. Bấm để thay đổi.`}
            >
              <Printer className={`w-3.5 h-3.5 ${autoPrintConfig.enabled ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>Auto-in:</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                  autoPrintConfig.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {autoPrintConfig.enabled ? 'BẬT' : 'TẮT'}
              </span>
            </button>

            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 transition cursor-pointer shadow-2xs min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`} />
              <span>Làm mới dữ liệu</span>
            </button>

            {tab === 'kitchen' && (
              <button
                onClick={handlePrintKitchenSummary}
                className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold rounded-xl border border-orange-200 flex items-center gap-1.5 transition cursor-pointer shadow-2xs min-h-[40px]"
                title="In bảng danh sách món cần nấu cho nhà bếp"
              >
                <Printer className="w-4 h-4 text-orange-600" />
                <span>In Bảng Bếp</span>
              </button>
            )}

            {tab === 'menu' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportMenu}
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] transition shadow-2xs"
                  title="Xuất thực đơn cơ sở hiện tại ra file Excel để lưu trữ hoặc import sang site khác"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span className="hidden sm:inline">Xuất Excel</span>
                </button>
                <button
                  onClick={() => setIsCopyMenuOpen(true)}
                  className="px-3 py-2 bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[40px] transition shadow-2xs"
                  title="Sao chép thực đơn từ site này sang site khác"
                >
                  <Copy className="w-4 h-4 text-violet-600" />
                  <span className="hidden sm:inline">Sao chép Menu</span>
                </button>
                <button
                  onClick={() => setIsAddDishOpen(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-indigo-600/20 flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm món</span>
                </button>
              </div>
            )}

            {tab === 'qr' && showQrTab && (
              <button
                onClick={() => setIsCreateQROpen(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-indigo-600/20 flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo mã QR mới</span>
              </button>
            )}
          </div>
        </header>

        {/* Mobile secondary tab strip */}
        <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {navItems.map((item) => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[38px] ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Workspace Container */}
        <main className="flex-1 p-3 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6 max-w-7xl w-full mx-auto">
          {/* Notifications */}
          {msg && (
            <div
              className={`p-3.5 sm:p-4 rounded-2xl border text-xs sm:text-sm flex items-center justify-between gap-3 shadow-sm ${
                msg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {msg.type === 'ok' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                )}
                <span className="font-medium">{msg.text}</span>
              </div>
              <button
                onClick={() => setMsg(null)}
                className="text-slate-400 hover:text-slate-600 p-1 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ================= TAB: OVERVIEW ================= */}
          {tab === 'overview' && (
            <div className="space-y-4 sm:space-y-6">
              {/* Phân hệ Phân tích Doanh thu, Chart Sản lượng & Đối soát Kế toán chuyên sâu */}
              <AdminAnalyticsAndReconciliation
                orders={siteOrders}
                menu={menu}
                users={users}
                siteName={activeSite.name}
                selectedSiteCode={selectedSiteCode}
              />

              {/* Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5 sm:mb-2">
                    <span className="font-medium">Tổng đơn ngày mai</span>
                    <Receipt className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {activeOrders.length}
                  </div>
                  <div className="mt-1.5 sm:mt-2 text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span>🍽️ Tại chỗ: {dineInCount}</span>
                    <span className="hidden xs:inline">•</span>
                    <span>🚚 Phòng: {roomDeliveryCount}</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5 sm:mb-2">
                    <span className="font-medium">Doanh thu dự kiến</span>
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-emerald-600">
                    {formatVnd(totalRevenue)}
                  </div>
                  <p className="mt-1.5 sm:mt-2 text-[11px] text-slate-500 truncate">
                    Tự động qua ví suất ăn
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5 sm:mb-2">
                    <span className="font-medium">Cán bộ đặt món</span>
                    <Users className="w-4 h-4 text-teal-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {new Set(activeOrders.map((o) => o.userId)).size} /{' '}
                    {users.filter((u) => u.role === 'teacher').length}
                  </div>
                  <p className="mt-1.5 sm:mt-2 text-[11px] text-slate-500 truncate">
                    Tỷ lệ tham gia ăn trưa
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 text-xs mb-1.5 sm:mb-2">
                    <span className="font-medium">Món trong thực đơn</span>
                    <UtensilsCrossed className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {menu.filter((m) => m.isActive).length}
                  </div>
                  <p className="mt-1.5 sm:mt-2 text-[11px] text-slate-500 truncate">
                    Đã mở bán cho ngày mai
                  </p>
                </div>
              </div>

              {/* Kitchen Real-Time Status Bar */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-indigo-600" />
                  <span>Tiến độ Điều phối Nhà Bếp</span>
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                  <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/60">
                    <p className="text-xs font-semibold text-amber-800">Chờ chuẩn bị</p>
                    <p className="text-lg sm:text-xl font-extrabold text-amber-700 mt-0.5">
                      {ordersByStatus.confirmed}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200/60">
                    <p className="text-xs font-semibold text-indigo-800">Bếp đang nấu</p>
                    <p className="text-lg sm:text-xl font-extrabold text-indigo-700 mt-0.5">
                      {ordersByStatus.preparing}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/60">
                    <p className="text-xs font-semibold text-emerald-800">Đã hoàn thành</p>
                    <p className="text-lg sm:text-xl font-extrabold text-emerald-700 mt-0.5">
                      {ordersByStatus.completed}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-600">Đơn đã hủy</p>
                    <p className="text-lg sm:text-xl font-extrabold text-slate-700 mt-0.5">
                      {ordersByStatus.cancelled}
                    </p>
                  </div>
                </div>
              </div>

              {/* Recent Orders Overview */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      Đơn hàng mới nhận
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Tổng {sortedOverviewOrders.length} đơn
                    </span>
                    <span className="text-xs text-slate-400">· Mặc định 20 dòng / trang</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => exportOrdersToExcel(sortedOverviewOrders, 'Don_hang_moi_nhan', users, menu)}
                      disabled={sortedOverviewOrders.length === 0}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed min-h-[34px]"
                      title="Xuất các dữ liệu của Đơn hàng mới nhận ra Excel (.xlsx)"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Xuất Excel Đơn mới ({sortedOverviewOrders.length})</span>
                    </button>
                    <button
                      onClick={() => setTab('orders')}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer flex items-center gap-1.5 transition px-2 py-1.5 rounded-xl hover:bg-indigo-50"
                    >
                      <span>Xem toàn bộ Bảng đơn hàng</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 w-[18%]">Mã đơn & Thời gian đặt</th>
                        <th className="py-2.5 px-3 w-[26%]">Thông tin Cán bộ / Khách hàng</th>
                        <th className="py-2.5 px-2.5 w-[18%]">Nơi nhận & Giờ ăn</th>
                        <th className="py-2.5 px-3 w-[24%]">Món ăn & Suất ăn</th>
                        <th className="py-2.5 px-2.5 w-[14%] text-right">Tổng tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedOverviewOrders.map((o) => {
                        const orderItems = getOrderDisplayItems(o, menu);
                        const matchedUser = userMap.get(o.userId) || (o.userPhone ? userMap.get(o.userPhone) : undefined);
                        const totalMealsCount = orderItems && orderItems.length > 0
                          ? orderItems.reduce((acc, it) => acc + (it.quantity || 1), 0)
                          : 1;

                        return (
                          <tr key={o.id} className="hover:bg-slate-50/70 transition">
                            {/* Mã đơn & Thời gian đặt kèm Live Timer */}
                            <td className="py-3 px-3 align-top space-y-1">
                              <p className="font-mono font-bold text-slate-900 text-xs tracking-tight">
                                {o.orderCode}
                              </p>
                              <div>
                                <OrderLiveElapsedTimer
                                  createdAt={o.createdAt}
                                  isCompleted={o.status === 'completed' || o.status === 'cancelled'}
                                />
                              </div>
                              <p className="text-[10px] text-slate-400">
                                {o.createdAt
                                  ? `${new Date(o.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${new Date(o.createdAt).toLocaleDateString('vi-VN')}`
                                  : '11:30'}
                              </p>
                              {o.isExceptionOrder && (
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                  ⚡ QR Ngoại lệ
                                </span>
                              )}
                              {renderBillPrintBadges(o)}
                            </td>

                            {/* Cán bộ & Thông tin khách hàng chi tiết */}
                            <td className="py-3 px-3 align-top space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-900 text-xs leading-snug">{o.userName}</span>
                                {matchedUser?.roleTitle && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                                    {matchedUser.roleTitle}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 leading-tight">
                                🏢 {o.userDepartment || matchedUser?.department || 'Cán bộ cơ quan'}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-[10px] text-slate-600">
                                {o.userPhone && (
                                  <span className="flex items-center gap-1 font-mono">
                                    <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span>{o.userPhone}</span>
                                  </span>
                                )}
                                {matchedUser?.email && (
                                  <span className="flex items-center gap-1 text-slate-500">
                                    <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span className="truncate max-w-[140px]">{matchedUser.email}</span>
                                  </span>
                                )}
                              </div>
                              {matchedUser?.walletBalance != null && (
                                <p className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                                  <Wallet className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span>Số dư ví: {formatVnd(matchedUser.walletBalance)}</span>
                                </p>
                              )}
                            </td>

                            {/* Nơi nhận & Giờ ăn */}
                            <td className="py-3 px-2.5 align-top space-y-1">
                              <div>
                                {o.deliveryMethod === 'room_delivery' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-[10px] border border-teal-200">
                                    <Building2 className="w-3 h-3 text-teal-600 shrink-0" />
                                    <span>Giao {o.roomNumber || 'phòng'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[10px] border border-slate-200">
                                    🍽️ Tại Căn tin
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-col text-[11px] space-y-0.5">
                                <span className="font-bold text-slate-700">
                                  ⏰ Giờ ăn: {o.pickupTime || '11:30'}
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  📅 Phục vụ: {o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : 'Ngày mai')}
                                </span>
                              </div>
                            </td>

                            {/* Chi tiết món & Số lượng */}
                            <td className="py-3 px-3 align-top space-y-1">
                              <div className="space-y-0.5">
                                {orderItems && orderItems.length > 0 ? (
                                  orderItems.map((it, idx) => (
                                    <p key={idx} className="text-slate-800 text-[11px] font-medium leading-tight">
                                      <strong className="text-indigo-600 font-bold">{it.quantity}×</strong> {it.name}
                                    </p>
                                  ))
                                ) : (
                                  <p className="text-slate-500 text-[11px] italic">
                                    1× Suất ăn Căn tin
                                  </p>
                                )}
                              </div>
                              <div className="pt-0.5">
                                <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                  Tổng: {totalMealsCount} suất
                                </span>
                              </div>
                            </td>

                            {/* Tổng tiền */}
                            <td className="py-3 px-2.5 text-right align-top whitespace-nowrap">
                              <span className="font-black text-indigo-600 text-xs block">
                                {formatVnd(o.totalAmount)}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {o.deliveryMethod === 'room_delivery' ? 'Giao tận phòng' : 'Ăn tại chỗ'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {sortedOverviewOrders.length === 0 && (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      Chưa có đơn hàng nào được ghi nhận.
                    </div>
                  )}
                </div>

                <PaginationControls
                  currentPage={overviewOrderPage}
                  totalItems={sortedOverviewOrders.length}
                  pageSize={overviewOrderPageSize}
                  pageSizeOptions={[10, 20, 50, 100]}
                  onPageChange={setOverviewOrderPage}
                  onPageSizeChange={(sz) => {
                    setOverviewOrderPageSize(sz);
                    setOverviewOrderPage(1);
                  }}
                  itemName="đơn hàng"
                />
              </div>
            </div>
          )}

          {/* ================= TAB: MENU ================= */}
          {tab === 'menu' && (
            <div className="space-y-4">
              {/* Search & Category toolbar */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    {menuCategories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setMenuFilterCat(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[38px] ${
                          menuFilterCat === cat
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {cat === 'all' ? 'Tất cả danh mục' : cat}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative flex-1 sm:w-56 min-w-[170px]">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="Tìm tên món ăn..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <button
                      onClick={handleExportMenu}
                      className="px-3 sm:px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5 min-h-[40px] flex-shrink-0 cursor-pointer shadow-2xs transition"
                      title="Xuất thực đơn cơ sở hiện tại ra file Excel để nhập sang site khác"
                    >
                      <Download className="w-4 h-4 text-emerald-600" />
                      <span>Xuất Excel</span>
                    </button>

                    <button
                      onClick={() => setIsCopyMenuOpen(true)}
                      className="px-3 sm:px-3.5 py-2 bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-300 rounded-xl text-xs font-bold flex items-center gap-1.5 min-h-[40px] flex-shrink-0 cursor-pointer shadow-2xs transition"
                      title="Sao chép thực đơn từ site này sang site khác"
                    >
                      <Copy className="w-4 h-4 text-violet-600" />
                      <span>Sao chép sang Site khác</span>
                    </button>

                    <button
                      onClick={() => setIsBulkUploadOpen(true)}
                      className="px-3 sm:px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 min-h-[40px] flex-shrink-0 cursor-pointer shadow-xs transition"
                      title="Thêm hàng loạt món ăn từ file Excel (.xlsx, .csv)"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Nhập từ File Excel</span>
                    </button>

                    <button
                      onClick={() => setIsAddDishOpen(true)}
                      className="px-3 sm:px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 min-h-[40px] flex-shrink-0 cursor-pointer shadow-xs transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Thêm món</span>
                    </button>
                  </div>
                </div>

                {/* Sub-toolbar: Visibility filter for customers */}
                <div className="flex items-center gap-2 flex-wrap bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5 mr-1">
                    <Filter className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Hiển thị trên Menu khách:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMenuDisplayFilter('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      menuDisplayFilter === 'all'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Tất cả ({menu.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuDisplayFilter('visible')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      menuDisplayFilter === 'visible'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Đang hiển thị ({menu.filter((m) => m.isActive !== false).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuDisplayFilter('hidden')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      menuDisplayFilter === 'hidden'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Đang ẩn ({menu.filter((m) => m.isActive === false).length})</span>
                  </button>
                </div>
              </div>

              {/* Menu Grid */}
              {filteredMenu.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs">
                  <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3 text-slate-400">
                    <UtensilsCrossed className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-700">
                    {menu.length === 0 ? 'Thực đơn trên Supabase đang trống' : 'Không tìm thấy món ăn phù hợp'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    {menu.length === 0
                      ? 'Cơ sở dữ liệu Supabase chưa có món nào. Bạn có thể bấm "Thêm món" hoặc "Nhập từ File Excel" để tạo món ăn thật.'
                      : 'Không có món ăn phù hợp với bộ lọc tìm kiếm hiện tại.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                    {paginatedMenu.map((item) => {
                      const isOutOfStock = item.currentStock <= 0;
                      const isHidden = item.isActive === false;
                      return (
                        <div
                          key={item.id}
                          className={`bg-white border rounded-2xl p-2.5 sm:p-4 shadow-xs flex flex-col justify-between transition-all ${
                            isHidden
                              ? 'border-rose-200 bg-rose-50/20'
                              : isOutOfStock
                              ? 'border-slate-300/80 bg-slate-50/90 opacity-60'
                              : 'border-slate-200 hover:border-indigo-200'
                          }`}
                        >
                          <div>
                            <div className="h-28 sm:h-40 rounded-xl overflow-hidden bg-slate-100 relative mb-2 sm:mb-3">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className={`w-full h-full object-cover transition-all ${
                                    isHidden
                                      ? 'opacity-40 grayscale-[80%] blur-[0.5px]'
                                      : isOutOfStock
                                      ? 'grayscale opacity-60'
                                      : ''
                                  }`}
                                  loading="lazy"
                                />
                              ) : (
                                <div className={`w-full h-full flex items-center justify-center text-slate-400 ${isHidden ? 'opacity-40' : ''}`}>
                                  <UtensilsCrossed className="w-6 h-6 sm:w-8 sm:h-8" />
                                </div>
                              )}

                              {/* Ghi chú thông tin khi món bị tắt hiển thị */}
                              {isHidden && (
                                <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px] flex flex-col items-center justify-center p-2 text-center">
                                  <span className="inline-flex items-center gap-1 bg-rose-600 text-white font-extrabold text-[10px] sm:text-xs px-2.5 py-1 rounded-lg shadow-sm uppercase tracking-wider">
                                    <EyeOff className="w-3 h-3" />
                                    <span>Đang tắt hiển thị</span>
                                  </span>
                                  <span className="text-[10px] text-white/90 font-medium mt-1">
                                    (Ẩn khỏi menu khách)
                                  </span>
                                </div>
                              )}

                              {!isHidden && isOutOfStock && (
                                <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-1 text-center">
                                  <span className="bg-red-600/90 text-white font-extrabold text-[10px] sm:text-xs px-2 py-1 rounded-md shadow-sm uppercase tracking-wider">
                                    Hết suất
                                  </span>
                                </div>
                              )}

                              <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 flex items-center gap-1">
                                <span className="bg-white/95 backdrop-blur-xs text-slate-800 text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-md shadow-xs border border-slate-200/60">
                                  {item.category}
                                </span>
                                {isHidden && (
                                  <span className="bg-rose-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md shadow-xs">
                                    Đang ẩn
                                  </span>
                                )}
                              </div>

                              <button
                                onClick={() => handleStartEditDish(item)}
                                className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 bg-white/95 hover:bg-white backdrop-blur-xs text-slate-700 hover:text-indigo-600 text-[10px] sm:text-[11px] font-bold px-2 py-1 rounded-lg shadow-xs border border-slate-200/80 flex items-center gap-1 transition cursor-pointer"
                                title="Chỉnh sửa thông tin và ảnh món"
                              >
                                <Pencil className="w-3 h-3 text-indigo-600" />
                                <span className="hidden sm:inline">Sửa món</span>
                              </button>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-0.5 sm:gap-2">
                              <h4 className={`font-extrabold text-xs sm:text-sm leading-snug line-clamp-2 ${isHidden ? 'text-slate-500' : 'text-slate-900'}`}>
                                {item.name}
                              </h4>
                              <span className="text-indigo-600 font-extrabold text-xs sm:text-sm whitespace-nowrap">
                                {formatVnd(item.price)}
                              </span>
                            </div>
                            <p className="text-[11px] sm:text-xs text-slate-500 mt-1 line-clamp-2">
                              {item.description}
                            </p>
                          </div>

                          <div className="mt-2.5 sm:mt-4 pt-2 sm:pt-3 border-t border-slate-100 flex flex-col gap-2">
                            {/* Hàng tồn kho và nút bật/tắt hiển thị */}
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium">Tồn kho:</p>
                                <p className="text-xs font-bold text-slate-900">
                                  <span
                                    className={
                                      item.currentStock === 0
                                        ? 'text-rose-600 font-extrabold'
                                        : item.currentStock < 10
                                          ? 'text-amber-600'
                                          : 'text-emerald-600'
                                    }
                                  >
                                    {item.currentStock}
                                  </span>{' '}
                                  / {item.preparedStock}
                                </p>
                              </div>

                              {/* Nút bật / tắt hiển thị nhanh trên thực đơn */}
                              <button
                                type="button"
                                onClick={() => handleToggleDishVisibility(item)}
                                className={`px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                                  isHidden
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300'
                                    : 'bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200'
                                }`}
                                title={isHidden ? 'Bật hiển thị món này trên thực đơn khách' : 'Tắt hiển thị món này khỏi thực đơn khách'}
                              >
                                {isHidden ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                                <span>{isHidden ? 'Bật hiển thị' : 'Tắt hiển thị'}</span>
                              </button>
                            </div>

                            <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-100/60">
                              <button
                                onClick={() => handleToggleStock(item, -5)}
                                className="px-1.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] sm:text-xs font-mono font-bold cursor-pointer min-h-[30px]"
                                title="Trừ 5 suất"
                              >
                                -5
                              </button>
                              <button
                                onClick={() => handleToggleStock(item, -1)}
                                className="w-7 h-7 sm:w-8 sm:h-8 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center justify-center font-bold text-xs cursor-pointer min-h-[30px]"
                                title="Trừ 1 suất"
                              >
                                <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              </button>
                              <button
                                onClick={() => handleToggleStock(item, 1)}
                                className="w-7 h-7 sm:w-8 sm:h-8 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center justify-center font-bold text-xs cursor-pointer min-h-[30px]"
                                title="Thêm 1 suất"
                              >
                                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              </button>
                              <button
                                onClick={() => handleToggleStock(item, 5)}
                                className="px-1.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] sm:text-xs font-mono font-bold cursor-pointer min-h-[30px]"
                                title="Thêm 5 suất"
                              >
                                +5
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
                    <PaginationControls
                      currentPage={menuPage}
                      totalItems={filteredMenu.length}
                      pageSize={menuPageSize}
                      pageSizeOptions={[6, 12, 24, 48]}
                      onPageChange={setMenuPage}
                      onPageSizeChange={(sz) => {
                        setMenuPageSize(sz);
                        setMenuPage(1);
                      }}
                      itemName="món ăn"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: ORDERS ================= */}
          {tab === 'orders' && (
            <div className="space-y-4">
              {/* Filter controls & View Switcher */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                {/* Row 1: Status & Date Filter */}
                <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between pb-1 border-b border-slate-100">
                  {/* Status Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                    <span className="text-xs text-slate-500 font-semibold flex items-center gap-1 mr-1 shrink-0">
                      <Filter className="w-3.5 h-3.5" />
                      <span>Trạng thái:</span>
                    </span>
                    {(['all', 'confirmed', 'preparing', 'completed', 'cancelled'] as const).map((st) => (
                      <button
                        key={st}
                        onClick={() => setOrderStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[38px] ${
                          orderStatusFilter === st
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {st === 'all'
                          ? 'Tất cả'
                          : st === 'confirmed'
                            ? 'Chờ nấu'
                            : st === 'preparing'
                              ? 'Đang nấu'
                              : st === 'completed'
                                ? 'Xong'
                                : 'Đã hủy'}
                      </button>
                    ))}
                  </div>

                  {/* Date Filter */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500 font-semibold flex items-center gap-1 shrink-0">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Lọc ngày:</span>
                    </span>

                    {/* Quick Date Select Dropdown */}
                    <select
                      value={orderDateFilter}
                      onChange={(e) => setOrderDateFilter(e.target.value)}
                      className="px-3 py-1.5 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[38px] cursor-pointer shadow-2xs"
                    >
                      {availableOrderDates.length > 0 ? (
                        <>
                          {availableOrderDates.map((dateStr, idx) => (
                            <option key={dateStr} value={dateStr}>
                              {idx === 0 ? `📅 ${dateStr} (Ngày mới nhất)` : `📅 ${dateStr}`}
                            </option>
                          ))}
                          <option value="all">🌐 Tất cả các ngày (Toàn bộ)</option>
                        </>
                      ) : (
                        <option value="all">Tất cả các ngày</option>
                      )}
                    </select>

                    {/* Date Picker Input for Custom Date */}
                    <input
                      type="date"
                      value={orderDateFilter === 'all' ? '' : orderDateFilter}
                      onChange={(e) => setOrderDateFilter(e.target.value || 'all')}
                      className="px-2.5 py-1.5 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[38px] shadow-2xs"
                      title="Chọn ngày cụ thể bất kỳ"
                    />

                    {/* Reset to Newest Date or Show All */}
                    {availableOrderDates.length > 0 && orderDateFilter !== availableOrderDates[0] && (
                      <button
                        type="button"
                        onClick={() => setOrderDateFilter(availableOrderDates[0])}
                        className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition cursor-pointer min-h-[38px]"
                        title="Quay lại ngày mới nhất"
                      >
                        Về ngày mới nhất
                      </button>
                    )}

                    {orderDateFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setOrderDateFilter('all')}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-medium transition cursor-pointer min-h-[38px]"
                        title="Xem toàn bộ không giới hạn ngày"
                      >
                        Xem tất cả
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 1.5: Payment Filter Pills */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <span className="text-xs text-slate-500 font-semibold flex items-center gap-1 mr-1 shrink-0">
                      <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Thanh toán:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOrderPaymentFilter('all')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[34px] ${
                        orderPaymentFilter === 'all'
                          ? 'bg-slate-800 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderPaymentFilter('pending');
                        setOrderDateFilter('all');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[34px] flex items-center gap-1.5 ${
                        orderPaymentFilter === 'pending'
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Chờ xác nhận (Khách lẻ)</span>
                      {pendingPaymentOrdersCount > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            orderPaymentFilter === 'pending'
                              ? 'bg-white text-amber-700'
                              : 'bg-amber-500 text-white animate-pulse'
                          }`}
                        >
                          {pendingPaymentOrdersCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderPaymentFilter('paid')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[34px] ${
                        orderPaymentFilter === 'paid'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Đã thanh toán
                    </button>
                  </div>

                  {pendingPaymentOrdersCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderPaymentFilter('pending');
                        setOrderDateFilter('all');
                      }}
                      className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 rounded-xl border border-amber-200 font-semibold cursor-pointer transition shadow-2xs text-left"
                    >
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 animate-bounce" />
                      <span>Có <strong>{pendingPaymentOrdersCount}</strong> đơn khách lẻ đang chờ bạn xác nhận thanh toán (Bấm để xem)</span>
                    </button>
                  )}
                </div>

                {/* Row 2: Delivery, Search & Export */}
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                  <div className="flex items-center gap-2">
                    <select
                      value={orderDeliveryFilter}
                      onChange={(e: any) => setOrderDeliveryFilter(e.target.value)}
                      className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[40px]"
                    >
                      <option value="all">Tất cả hình thức</option>
                      <option value="dine_in">Tại Căn tin</option>
                      <option value="room_delivery">Giao tận phòng</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setOnlyUnprintedFilter(!onlyUnprintedFilter)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer min-h-[40px] shadow-2xs ${
                        onlyUnprintedFilter
                          ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                      }`}
                      title="Chỉ hiển thị các đơn hàng chưa in đủ bill Tổng, Cơm hoặc Nước"
                    >
                      <Printer className={`w-3.5 h-3.5 ${onlyUnprintedFilter ? 'text-white' : 'text-amber-600'}`} />
                      <span>Chưa in đủ bill</span>
                      {unprintedOrdersCount > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            onlyUnprintedFilter ? 'bg-white text-amber-600' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {unprintedOrdersCount}
                        </span>
                      )}
                    </button>

                    <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                      Hiển thị <strong className="text-slate-900">{filteredOrders.length}</strong> đơn hàng
                      {orderDateFilter && orderDateFilter !== 'all' ? ` (${orderDateFilter})` : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-1 sm:justify-end">
                    <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Mã đơn, tên cán bộ, phòng, ghi chú..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[40px]"
                      />
                    </div>

                    <button
                      onClick={() => exportOrdersToExcel(filteredOrders, undefined, users, menu)}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs min-h-[40px] whitespace-nowrap transition"
                      title="Xuất danh sách đơn hàng đã lọc ra file Excel (.xlsx) bao gồm cả cột Ghi chú"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Xuất Excel ({filteredOrders.length})</span>
                    </button>
                  </div>
                </div>

                {/* Row 3: Quick KDS Link & Realtime Sync Status */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setTab('kitchen')}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer min-h-[36px] bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200 shadow-2xs"
                    >
                      <ChefHat className="w-4 h-4 text-orange-600" />
                      <span>Chuyển sang Màn hình Nhà Bếp (KDS 3 Cột)</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Tự động cập nhật tức thì khi có order</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Batch Action Bar */}
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2">
                  <Printer className="w-5 h-5 text-indigo-600 flex-shrink-0" />
                  <span className="text-xs font-bold text-slate-800">
                    In Bill Hàng Loạt Máy POS (K80 / K58):
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    Đã chọn <strong className="text-indigo-600">{selectedOrderIds.length}</strong> / {filteredOrders.length} đơn
                  </span>
                </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderIds(filteredOrders.slice(0, 2).map((o) => o.id))}
                        className="px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                        title="Chọn nhanh 2 đơn đầu tiên"
                      >
                        2 đơn
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOrderIds(filteredOrders.slice(0, 10).map((o) => o.id))}
                        className="px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                        title="Chọn nhanh 10 đơn đầu tiên"
                      >
                        10 đơn
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOrderIds(filteredOrders.map((o) => o.id))}
                        className="px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                        title="Chọn toàn bộ đơn hiển thị"
                      >
                        Tất cả ({filteredOrders.length})
                      </button>
                    </div>

                    <button
                      onClick={selectPendingKitchenOrders}
                      className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-xl shadow-2xs transition cursor-pointer flex items-center gap-1.5 min-h-[36px]"
                    >
                      <ChefHat className="w-4 h-4 text-indigo-600" />
                      <span>Chọn & In Đơn Bếp ({siteOrders.filter(o => o.status === 'confirmed' || o.status === 'preparing').length})</span>
                    </button>

                    {filteredOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetOrders =
                            selectedOrderIds.length > 0
                              ? siteOrders.filter((o) => selectedOrderIds.includes(o.id))
                              : filteredOrders;
                          if (targetOrders.length === 0) return;
                          setConsolidatedPrintOrders(targetOrders);
                        }}
                        className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5 min-h-[36px]"
                        title="Gộp các đơn đã chọn (hoặc toàn bộ đơn đang lọc) thành 2 Bill Tổng riêng: Quầy Bếp (món ăn) và Quầy Bar (món nước), tự động tách món combo"
                      >
                        <UtensilsCrossed className="w-4 h-4" />
                        <span>
                          In Bill Tổng Bếp / Bar ({selectedOrderIds.length > 0 ? selectedOrderIds.length : filteredOrders.length} đơn)
                        </span>
                      </button>
                    )}

                    {selectedOrderIds.length > 0 && (
                      <>
                        <button
                          onClick={() => setSelectedOrderIds([])}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold rounded-xl transition cursor-pointer min-h-[36px]"
                        >
                          Bỏ chọn
                        </button>

                        <button
                          onClick={() => {
                            setBatchTestCount(null);
                            setBatchPrintOrders(siteOrders.filter((o) => selectedOrderIds.includes(o.id)));
                          }}
                          className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5 min-h-[36px]"
                        >
                          <Printer className="w-4 h-4" />
                          <span>In {selectedOrderIds.length} Phiếu POS</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* ================= BẢNG DANH SÁCH ĐƠN HÀNG FULL KHÔNG CẦN SCROLL ================= */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="w-full">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-2 w-8 text-center shrink-0">
                            <input
                              type="checkbox"
                              checked={
                                filteredOrders.length > 0 &&
                                selectedOrderIds.length === filteredOrders.length
                              }
                              onChange={toggleSelectAllOrders}
                              className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                              title="Chọn / Bỏ chọn tất cả"
                            />
                          </th>
                          <th className="py-3 px-2.5 w-[16%]">Đơn hàng & Thời gian</th>
                          <th className="py-3 px-2.5 w-[20%]">Cán bộ & Nơi nhận</th>
                          <th className="py-3 px-2 w-[11%] text-center">Ngày phục vụ</th>
                          <th className="py-3 px-3 w-[27%]">Món ăn & Ghi chú</th>
                          <th className="py-3 px-2.5 w-[11%] text-right">Tổng tiền</th>
                          <th className="py-3 px-2.5 w-[15%] text-center">Trạng thái & Bếp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginatedOrders.map((o) => (
                          <tr key={o.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-3 px-2 text-center align-top">
                              <input
                                type="checkbox"
                                checked={selectedOrderIds.includes(o.id)}
                                onChange={() => toggleSelectOrder(o.id)}
                                className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer mt-0.5"
                              />
                            </td>

                            {/* Mã đơn & Thời gian khách đặt kèm bộ đếm */}
                            <td className="py-3 px-2.5 align-top space-y-1">
                              <p className="font-mono font-bold text-slate-900 text-xs tracking-tight">
                                {o.orderCode}
                              </p>
                              <div>
                                <OrderLiveElapsedTimer
                                  createdAt={o.createdAt}
                                  isCompleted={o.status === 'completed' || o.status === 'cancelled'}
                                />
                              </div>
                              <p className="text-[10px] text-slate-400 font-normal">
                                {o.createdAt
                                  ? `${new Date(o.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${new Date(o.createdAt).toLocaleDateString('vi-VN')}`
                                  : '11:30'}
                              </p>
                              {renderBillPrintBadges(o)}
                            </td>

                            {/* Cán bộ / Khách lẻ & Nơi nhận */}
                            <td className="py-3 px-2.5 align-top space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-bold text-slate-900 leading-snug">{o.userName || o.guestName || 'Khách vãng lai'}</p>
                                {o.isGuest ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                                    Khách lẻ
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    Cán bộ
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 leading-tight">
                                {o.isGuest ? (o.guestPhone ? `SĐT: ${o.guestPhone}` : 'Khách vãng lai') : o.userDepartment}
                              </p>
                              <div className="pt-0.5 flex flex-wrap items-center gap-1">
                                {o.deliveryMethod === 'room_delivery' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-[10px] border border-teal-200">
                                    <Building2 className="w-3 h-3 text-teal-600 shrink-0" />
                                    <span>{o.roomNumber || 'Giao phòng'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[10px] border border-slate-200">
                                    🍽️ Tại Căn tin
                                  </span>
                                )}
                                <span className="text-[10px] font-bold text-slate-700">
                                  ⏰ {o.pickupTime || '11:30'}
                                </span>
                              </div>
                              {/* Phương thức thanh toán */}
                              <div className="text-[10px] text-slate-500 font-medium flex items-center gap-1 pt-0.5">
                                <span className="text-slate-400">TT:</span>
                                <span className="font-semibold text-slate-700">
                                  {o.isGuest
                                    ? o.paymentMethod === 'bank_transfer'
                                      ? 'Chuyển khoản VietQR'
                                      : 'Tiền mặt'
                                    : 'Trừ ví suất ăn'}
                                </span>
                              </div>
                            </td>

                            {/* Ngày phục vụ */}
                            <td className="py-3 px-2 text-center align-top">
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px] border border-indigo-200 shadow-2xs">
                                <Calendar className="w-3 h-3 text-indigo-500 shrink-0" />
                                <span>{o.targetDate || (o.createdAt ? o.createdAt.split('T')[0] : 'Ngày mai')}</span>
                              </span>
                            </td>

                            {/* Chi tiết món & Ghi chú */}
                            <td className="py-3 px-3 align-top space-y-1">
                              <div className="space-y-0.5">
                                {(() => {
                                  const orderItems = getOrderDisplayItems(o, menu);
                                  if (orderItems && orderItems.length > 0) {
                                    return orderItems.map((it, i) => (
                                      <p key={i} className="text-slate-800 text-[11px] font-medium leading-tight">
                                        <strong className="text-indigo-600 font-bold">{it.quantity}×</strong> {it.name}
                                      </p>
                                    ));
                                  }
                                  return (
                                    <p className="text-slate-500 text-[11px] italic">
                                      1× Suất ăn Căn tin
                                    </p>
                                  );
                                })()}
                              </div>
                              {(o.note || o.notes) && (
                                <div className="mt-1 p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-snug flex items-start gap-1 shadow-2xs">
                                  <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                  <div className="min-w-0">
                                    <span className="font-bold text-amber-800">Ghi chú: </span>
                                    <span className="break-words font-medium">{o.note || o.notes}</span>
                                  </div>
                                </div>
                              )}
                            </td>

                            {/* Tổng tiền */}
                            <td className="py-3 px-2.5 text-right align-top font-extrabold text-indigo-600 text-xs whitespace-nowrap">
                              {formatVnd(o.totalAmount)}
                            </td>

                            {/* Trạng thái & Thao tác bếp */}
                            <td className="py-3 px-2.5 text-center align-top space-y-1.5">
                              <div>
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    o.status === 'confirmed'
                                      ? 'bg-amber-100 text-amber-800'
                                      : o.status === 'preparing'
                                        ? 'bg-orange-100 text-orange-800'
                                        : o.status === 'completed'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {o.status === 'confirmed'
                                    ? '⏳ Chờ nấu'
                                    : o.status === 'preparing'
                                      ? '🔥 Đang nấu'
                                      : o.status === 'completed'
                                        ? '✅ Hoàn thành'
                                        : 'Đã hủy'}
                                </span>
                              </div>

                              {/* Khách lẻ chờ xác nhận thanh toán */}
                              {o.paymentStatus === 'pending' && o.status !== 'cancelled' && (
                                <div className="p-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[10px] space-y-1.5 shadow-2xs">
                                  <div className="flex items-center justify-center gap-1 font-bold text-amber-800">
                                    <Clock className="w-3 h-3 text-amber-600 animate-spin" />
                                    <span>Chờ thanh toán</span>
                                  </div>
                                  <div className="flex items-center justify-center gap-1 flex-wrap">
                                    <button
                                      disabled={confirmingPaymentOrderId === o.id}
                                      onClick={() => handleConfirmGuestPayment(o)}
                                      className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-[10px] transition cursor-pointer flex items-center gap-1 shadow-2xs"
                                      title="Xác nhận đã nhận tiền mặt hoặc chuyển khoản"
                                    >
                                      {confirmingPaymentOrderId === o.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="w-3 h-3" />
                                      )}
                                      <span>Xác nhận TT</span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        setRejectingOrder(o);
                                        setRejectReason('');
                                      }}
                                      className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg text-[10px] transition cursor-pointer border border-rose-200"
                                      title="Từ chối đơn"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Từ chối</span>
                                    </button>
                                  </div>
                                </div>
                              )}

                              {o.paymentStatus === 'paid' && o.isGuest && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>Đã TT</span>
                                </div>
                              )}

                              <div className="flex items-center justify-center gap-1 flex-wrap">
                                <button
                                  onClick={() => setPrintReceiptOrder(o)}
                                  className="px-2 py-1 text-slate-600 hover:text-indigo-600 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] transition cursor-pointer flex items-center gap-0.5 border border-slate-200"
                                  title="In Bill POS nhiệt"
                                >
                                  <Printer className="w-3 h-3 text-indigo-600" />
                                  <span className="font-bold">Bill</span>
                                </button>
                                {o.status === 'confirmed' && o.paymentStatus !== 'pending' && (
                                  <button
                                    disabled={updatingOrderId === o.id}
                                    onClick={() => handleUpdateOrderStatus(o.id, 'preparing')}
                                    className="px-2.5 py-1 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded-lg text-[11px] transition cursor-pointer flex items-center gap-1 shadow-2xs"
                                  >
                                    {updatingOrderId === o.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Flame className="w-3 h-3" />
                                    )}
                                    <span>Nấu</span>
                                  </button>
                                )}
                                {o.status === 'preparing' && (
                                  <button
                                    disabled={updatingOrderId === o.id}
                                    onClick={() => handleUpdateOrderStatus(o.id, 'completed')}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-[11px] transition cursor-pointer flex items-center gap-1 shadow-2xs"
                                  >
                                    {updatingOrderId === o.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    )}
                                    <span>Xong</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {filteredOrders.length === 0 && (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        Không có đơn hàng nào khớp với bộ lọc.
                      </div>
                    )}
                  </div>

                  <PaginationControls
                    currentPage={orderPage}
                    totalItems={filteredOrders.length}
                    pageSize={orderPageSize}
                    pageSizeOptions={[10, 20, 50, 100]}
                    onPageChange={setOrderPage}
                    onPageSizeChange={(sz) => {
                      setOrderPageSize(sz);
                      setOrderPage(1);
                    }}
                    itemName="đơn hàng"
                  />
                </div>
              </div>
            )}

            {/* ================= TAB: KITCHEN (KDS) ================= */}
            {tab === 'kitchen' && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
                  {/* Header bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0 shadow-2xs">
                        <ChefHat className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-extrabold text-slate-900 text-sm sm:text-base tracking-tight">
                            MÀN HÌNH BẾP — ĐIỀU HÀNH CHẾ BIẾN THEO MÓN
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-orange-50 text-orange-700 border border-orange-200">
                            {orderDateFilter === 'all' ? 'Toàn bộ các ngày' : `Ngày: ${orderDateFilter || 'Ngày mai'}`}
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span>Tự động tải lại tức thì khi có order</span>
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Theo dõi thời gian thực từng món ăn & đếm thời gian từ lúc order qua 3 giai đoạn chế biến
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={orderDateFilter}
                        onChange={(e) => setOrderDateFilter(e.target.value)}
                        className="px-3 py-1.5 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[38px] cursor-pointer shadow-2xs"
                      >
                        {availableOrderDates.length > 0 ? (
                          <>
                            {availableOrderDates.map((dateStr, idx) => (
                              <option key={dateStr} value={dateStr}>
                                {idx === 0 ? `📅 ${dateStr} (Mới nhất)` : `📅 ${dateStr}`}
                              </option>
                            ))}
                            <option value="all">🌐 Toàn bộ các ngày</option>
                          </>
                        ) : (
                          <option value="all">Tất cả các ngày</option>
                        )}
                      </select>

                      <button
                        onClick={selectPendingKitchenOrders}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold border border-indigo-200 transition cursor-pointer flex items-center gap-1.5 min-h-[38px] shadow-2xs"
                        title="Chọn và In hàng loạt bill POS cho toàn bộ đơn bếp"
                      >
                        <Printer className="w-4 h-4 text-indigo-600" />
                        <span>In Bill Đơn Bếp POS</span>
                      </button>

                      <button
                        onClick={handlePrintKitchenSummary}
                        className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold border border-slate-200 transition cursor-pointer flex items-center gap-1.5 min-h-[38px] shadow-2xs"
                        title="In bảng thống kê món cần nấu cho nhà bếp"
                      >
                        <Printer className="w-4 h-4 text-orange-600" />
                        <span>In Bảng Bếp</span>
                      </button>
                    </div>
                  </div>

                  {/* Kitchen Metrics Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-medium text-slate-500 block">Số loại món nấu</span>
                      <span className="text-xl sm:text-2xl font-black text-slate-900 mt-1 block">
                        {kitchenDishSummary.length} <span className="text-xs font-normal text-slate-500">món</span>
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-medium text-slate-500 block">Tổng số suất ăn</span>
                      <span className="text-xl sm:text-2xl font-black text-orange-600 mt-1 block">
                        {kitchenDishSummary.reduce((s, d) => s + d.quantity, 0)} <span className="text-xs font-normal text-slate-500">suất</span>
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-medium text-slate-500 block">Ăn tại Căn tin</span>
                      <span className="text-xl sm:text-2xl font-black text-indigo-600 mt-1 block">
                        {kitchenDishSummary.reduce((s, d) => s + d.dineInQty, 0)} <span className="text-xs font-normal text-slate-500">suất</span>
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-medium text-slate-500 block">Giao tận phòng</span>
                      <span className="text-xl sm:text-2xl font-black text-teal-600 mt-1 block">
                        {kitchenDishSummary.reduce((s, d) => s + d.roomDeliveryQty, 0)} <span className="text-xs font-normal text-slate-500">suất</span>
                      </span>
                    </div>
                  </div>

                  {/* Quick Dish Breakdown Summary Accordion (Mặc định thu gọn - Collapsed) */}
                  {kitchenDishSummary.length > 0 && (
                    <div className="bg-slate-50/90 rounded-2xl border border-slate-200 overflow-hidden shadow-2xs transition-all">
                      {/* Nút bấm chuyển đổi thu gọn / mở rộng */}
                      <button
                        type="button"
                        onClick={() => setIsKitchenSummaryOpen((prev) => !prev)}
                        className="w-full p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-slate-100/70 transition cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                                Tổng hợp nhanh các món cần nấu
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white font-mono font-black text-[11px]">
                                {kitchenDishSummary.reduce((s, d) => s + d.quantity, 0)} suất
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                ({kitchenDishSummary.length} món · {kitchenDishesByCategory.length} danh mục)
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {isKitchenSummaryOpen
                                ? 'Đang mở rộng xem chi tiết theo từng danh mục. Bấm để thu gọn lại.'
                                : 'Mặc định thu gọn. Bấm vào đây để mở rộng xem danh sách món theo danh mục.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-200/80 px-2.5 py-1.5 rounded-xl shrink-0">
                          <span>{isKitchenSummaryOpen ? 'Thu gọn' : 'Mở rộng xem'}</span>
                          {isKitchenSummaryOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </div>
                      </button>

                      {/* Nội dung khi mở rộng: Sắp xếp theo danh mục để dễ nhìn hơn */}
                      {isKitchenSummaryOpen && (
                        <div className="p-3.5 sm:p-4 pt-0 border-t border-slate-200/80 bg-white space-y-3.5">
                          {kitchenDishesByCategory.map((group) => (
                            <div
                              key={group.category}
                              className="p-3 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2"
                            >
                              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/60">
                                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-orange-500" />
                                  <span>{group.category}</span>
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-orange-100 text-orange-800">
                                  {group.totalQty} suất ({group.dishes.length} món)
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2 pt-0.5">
                                {group.dishes.map((d, i) => (
                                  <div
                                    key={i}
                                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg flex items-center gap-2 text-xs shadow-2xs hover:border-orange-200 transition"
                                  >
                                    <span className="font-bold text-slate-900">{d.name}</span>
                                    <span className="px-2 py-0.5 rounded-md bg-orange-600 text-white font-mono font-extrabold text-[11px]">
                                      {d.quantity} suất
                                    </span>
                                    {(d.dineInQty > 0 || d.roomDeliveryQty > 0) && (
                                      <span className="text-[10px] text-slate-400 font-medium">
                                        ({d.dineInQty > 0 ? `${d.dineInQty} tại căn tin` : ''}
                                        {d.dineInQty > 0 && d.roomDeliveryQty > 0 ? ' · ' : ''}
                                        {d.roomDeliveryQty > 0 ? `${d.roomDeliveryQty} giao phòng` : ''})
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ================= 3 CỘT KANBAN KDS ================= */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
                    {/* CỘT 1: NHẬN ORDER (CHỜ NẤU) */}
                    <div className="bg-slate-50/60 rounded-2xl border border-amber-200 overflow-hidden flex flex-col shadow-2xs">
                      <div className="p-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Inbox className="w-4 h-4 text-amber-700" />
                          <h4 className="font-extrabold text-amber-900 text-xs sm:text-sm">
                            1. NHẬN ORDER (CHỜ NẤU)
                          </h4>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-black bg-amber-200 text-amber-900">
                          {kdsConfirmedOrders.length} đơn
                        </span>
                      </div>

                      <div className="p-3 space-y-3 flex-1 overflow-y-auto max-h-[650px]">
                        {kdsConfirmedOrders.map((o) => {
                          const orderItems = getOrderDisplayItems(o, menu);
                          return (
                            <div
                              key={o.id}
                              className="bg-white border border-slate-200 hover:border-amber-400 rounded-xl p-3 shadow-xs space-y-2 transition"
                            >
                              {/* Top Bar: Code, Customer, Room, Time Counter */}
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-mono font-bold text-slate-900 text-xs">
                                    {o.orderCode}
                                  </p>
                                  <p className="font-bold text-xs text-slate-800 mt-0.5">
                                    {o.userName}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {o.userDepartment}
                                  </p>
                                </div>
                                <div className="text-right flex flex-col items-end gap-1">
                                  <OrderLiveElapsedTimer createdAt={o.createdAt} />
                                  <span className="text-[10px] font-bold text-slate-600">
                                    ⏰ {o.pickupTime || '11:30'}
                                  </span>
                                </div>
                              </div>

                              {/* Delivery Badge */}
                              <div>
                                {o.deliveryMethod === 'room_delivery' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-[10px] border border-teal-200">
                                    <Building2 className="w-3 h-3 text-teal-600" />
                                    <span>Giao {o.roomNumber || 'phòng'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[10px] border border-slate-200">
                                    🍽️ Ăn tại Căn tin
                                  </span>
                                )}
                              </div>

                              {/* Dish list */}
                              <div className="p-2 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                                {orderItems && orderItems.length > 0 ? (
                                  orderItems.map((it, idx) => (
                                    <div key={idx} className="flex items-center justify-between text-xs">
                                      <span className="font-semibold text-slate-800">
                                        {it.name}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono font-bold text-[10px]">
                                        x{it.quantity}
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-800">Suất ăn Căn tin</span>
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono font-bold text-[10px]">x1</span>
                                  </div>
                                )}
                              </div>

                              {/* Note if any */}
                              {(o.note || o.notes) && (
                                <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-tight flex items-start gap-1">
                                  <StickyNote className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                                  <span className="break-words font-medium">{o.note || o.notes}</span>
                                </div>
                              )}

                              {/* Action Buttons */}
                              <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-100">
                                <button
                                  onClick={() => setPrintReceiptOrder(o)}
                                  className="px-2 py-1 text-slate-600 hover:text-indigo-600 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>In Bill</span>
                                </button>
                                <button
                                  disabled={updatingOrderId === o.id}
                                  onClick={() => handleUpdateOrderStatus(o.id, 'preparing')}
                                  className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                >
                                  {updatingOrderId === o.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Flame className="w-3.5 h-3.5" />
                                  )}
                                  <span>Bắt đầu nấu</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {kdsConfirmedOrders.length === 0 && (
                          <div className="p-6 text-center text-slate-400 text-xs">
                            Không có món nào đang chờ nhận nấu.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* CỘT 2: NẤU MÓN (ĐANG NẤU) */}
                    <div className="bg-slate-50/60 rounded-2xl border border-orange-200 overflow-hidden flex flex-col shadow-2xs">
                      <div className="p-3 bg-orange-50 border-b border-orange-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Flame className="w-4 h-4 text-orange-600" />
                          <h4 className="font-extrabold text-orange-900 text-xs sm:text-sm">
                            2. NẤU MÓN (ĐANG NẤU)
                          </h4>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-black bg-orange-200 text-orange-900">
                          {kdsPreparingOrders.length} đơn
                        </span>
                      </div>

                      <div className="p-3 space-y-3 flex-1 overflow-y-auto max-h-[650px]">
                        {kdsPreparingOrders.map((o) => {
                          const orderItems = getOrderDisplayItems(o, menu);
                          return (
                            <div
                              key={o.id}
                              className="bg-orange-50/30 border border-orange-200 hover:border-orange-400 rounded-xl p-3 shadow-xs space-y-2 transition"
                            >
                              {/* Top Bar */}
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-mono font-bold text-slate-900 text-xs">
                                    {o.orderCode}
                                  </p>
                                  <p className="font-bold text-xs text-slate-800 mt-0.5">
                                    {o.userName}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {o.userDepartment}
                                  </p>
                                </div>
                                <div className="text-right flex flex-col items-end gap-1">
                                  <OrderLiveElapsedTimer createdAt={o.createdAt} />
                                  <span className="text-[10px] font-bold text-slate-600">
                                    ⏰ {o.pickupTime || '11:30'}
                                  </span>
                                </div>
                              </div>

                              {/* Delivery Badge */}
                              <div>
                                {o.deliveryMethod === 'room_delivery' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-[10px] border border-teal-200">
                                    <Building2 className="w-3 h-3 text-teal-600" />
                                    <span>Giao {o.roomNumber || 'phòng'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[10px] border border-slate-200">
                                    🍽️ Ăn tại Căn tin
                                  </span>
                                )}
                              </div>

                              {/* Dish list */}
                              <div className="p-2 bg-white rounded-lg border border-orange-100 space-y-1">
                                {orderItems && orderItems.length > 0 ? (
                                  orderItems.map((it, idx) => (
                                    <div key={idx} className="flex items-center justify-between text-xs">
                                      <span className="font-semibold text-slate-900">
                                        {it.name}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-orange-600 text-white font-mono font-bold text-[10px]">
                                        x{it.quantity}
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-900">Suất ăn Căn tin</span>
                                    <span className="px-1.5 py-0.5 rounded bg-orange-600 text-white font-mono font-bold text-[10px]">x1</span>
                                  </div>
                                )}
                              </div>

                              {/* Note if any */}
                              {(o.note || o.notes) && (
                                <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-tight flex items-start gap-1">
                                  <StickyNote className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                                  <span className="break-words font-medium">{o.note || o.notes}</span>
                                </div>
                              )}

                              {/* Action Buttons */}
                              <div className="pt-1 flex items-center justify-between gap-2 border-t border-orange-200/60">
                                <button
                                  disabled={updatingOrderId === o.id}
                                  onClick={() => handleUpdateOrderStatus(o.id, 'confirmed')}
                                  className="px-2 py-1 text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center gap-1 border border-slate-200"
                                  title="Trả lại bước Nhận order"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Trả lại</span>
                                </button>
                                <button
                                  disabled={updatingOrderId === o.id}
                                  onClick={() => handleUpdateOrderStatus(o.id, 'completed')}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                >
                                  {updatingOrderId === o.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  <span>Hoàn thành món</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {kdsPreparingOrders.length === 0 && (
                          <div className="p-6 text-center text-slate-400 text-xs">
                            Hiện không có món nào đang nấu trên bếp.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* CỘT 3: HOÀN THÀNH (ĐÃ XONG) */}
                    <div className="bg-slate-50/60 rounded-2xl border border-emerald-200 overflow-hidden flex flex-col shadow-2xs">
                      <div className="p-3 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          <h4 className="font-extrabold text-emerald-900 text-xs sm:text-sm">
                            3. HOÀN THÀNH (ĐÃ XONG)
                          </h4>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-black bg-emerald-200 text-emerald-900">
                          {kdsCompletedOrders.length} đơn
                        </span>
                      </div>

                      <div className="p-3 space-y-3 flex-1 overflow-y-auto max-h-[650px]">
                        {kdsCompletedOrders.map((o) => {
                          const orderItems = getOrderDisplayItems(o, menu);
                          return (
                            <div
                              key={o.id}
                              className="bg-emerald-50/20 border border-emerald-200 rounded-xl p-3 shadow-xs space-y-2"
                            >
                              {/* Top Bar */}
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-mono font-bold text-slate-900 text-xs">
                                    {o.orderCode}
                                  </p>
                                  <p className="font-bold text-xs text-slate-800 mt-0.5">
                                    {o.userName}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {o.userDepartment}
                                  </p>
                                </div>
                                <div className="text-right flex flex-col items-end gap-1">
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                                    ✅ Đã nấu xong
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-600">
                                    ⏰ {o.pickupTime || '11:30'}
                                  </span>
                                </div>
                              </div>

                              {/* Delivery Badge */}
                              <div>
                                {o.deliveryMethod === 'room_delivery' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-[10px] border border-teal-200">
                                    <Building2 className="w-3 h-3 text-teal-600" />
                                    <span>Giao {o.roomNumber || 'phòng'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[10px] border border-slate-200">
                                    🍽️ Ăn tại Căn tin
                                  </span>
                                )}
                              </div>

                              {/* Dish list */}
                              <div className="p-2 bg-white rounded-lg border border-emerald-100 space-y-1">
                                {orderItems && orderItems.length > 0 ? (
                                  orderItems.map((it, idx) => (
                                    <div key={idx} className="flex items-center justify-between text-xs">
                                      <span className="font-semibold text-slate-800">
                                        {it.name}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono font-bold text-[10px]">
                                        x{it.quantity}
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-800">Suất ăn Căn tin</span>
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono font-bold text-[10px]">x1</span>
                                  </div>
                                )}
                              </div>

                              {/* Action Buttons */}
                              <div className="pt-1 flex items-center justify-between gap-2 border-t border-emerald-200/60">
                                <button
                                  onClick={() => setPrintReceiptOrder(o)}
                                  className="px-2 py-1 text-slate-600 hover:text-indigo-600 bg-white hover:bg-slate-100 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 border border-slate-200"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>In Bill</span>
                                </button>
                                <button
                                  disabled={updatingOrderId === o.id}
                                  onClick={() => handleUpdateOrderStatus(o.id, 'preparing')}
                                  className="px-2.5 py-1 text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center gap-1 border border-slate-200"
                                  title="Chuyển lại sang Nấu món nếu cần chế biến thêm"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Nấu lại</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {kdsCompletedOrders.length === 0 && (
                          <div className="p-6 text-center text-slate-400 text-xs">
                            Chưa có món nào hoàn thành cho ngày này.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* ================= TAB: USERS ================= */}
          {tab === 'users' && showStaffTab && (
            <div className="space-y-4">
              {/* Notification banner for pending accounts */}
              {pendingUsersCount > 0 && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-amber-900">
                        Có {pendingUsersCount} tài khoản cán bộ mới đang chờ duyệt & cấp ví
                      </h4>
                      <p className="text-[11px] text-amber-700">
                        Theo quy định, tài khoản mới cần được Quản trị duyệt hồ sơ và cấp hạn mức ví ban đầu để có thể đặt món.
                      </p>
                    </div>
                  </div>

                  {userStatusFilter !== 'pending' && (
                    <button
                      onClick={() => setUserStatusFilter('pending')}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap min-h-[36px]"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Xem {pendingUsersCount} tài khoản chờ duyệt</span>
                    </button>
                  )}
                </div>
              )}

              {/* User filter tabs & search */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setUserStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[38px] ${
                      userStatusFilter === 'all'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Tất cả cán bộ ({users.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setUserStatusFilter('active')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer min-h-[38px] ${
                      userStatusFilter === 'active'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Đang hoạt động ({activeUsersCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => setUserStatusFilter('disabled')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 min-h-[38px] ${
                      userStatusFilter === 'disabled'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Đã vô hiệu hóa</span>
                    {disabledUsersCount > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                          userStatusFilter === 'disabled'
                            ? 'bg-white text-rose-700'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {disabledUsersCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setUserStatusFilter('pending')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 min-h-[38px] ${
                      userStatusFilter === 'pending'
                        ? 'bg-amber-500 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Chờ duyệt & Nạp ví</span>
                    {pendingUsersCount > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                          userStatusFilter === 'pending'
                            ? 'bg-white text-amber-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {pendingUsersCount}
                      </span>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Tìm theo tên giáo viên, phòng ban..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[38px]"
                    />
                  </div>

                  <button
                    onClick={() => exportUsersToExcel(filteredUsers)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs min-h-[38px] whitespace-nowrap transition"
                    title="Xuất danh sách cán bộ và số dư ví ra file Excel (.xlsx)"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Xuất Excel ({filteredUsers.length})</span>
                  </button>

                  <button
                    onClick={() => setIsBulkUserUploadOpen(true)}
                    className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs min-h-[38px] whitespace-nowrap transition"
                    title="Import danh sách khách hàng / cán bộ từ Excel hoặc CSV để tạo tài khoản hàng loạt"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Nhập hàng loạt (Excel)</span>
                  </button>

                  <button
                    onClick={() => setIsAddUserOpen(true)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs min-h-[38px] whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Thêm cán bộ</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[700px]">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Họ và tên</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Số điện thoại</th>
                        <th className="py-3 px-4">Phòng ban</th>
                        <th className="py-3 px-4">Trạng thái</th>
                        <th className="py-3 px-4 text-right">Số dư ví</th>
                        <th className="py-3 px-4 text-right">Số tiền đã sử dụng</th>
                        <th className="py-3 px-4 text-right">Hạn mức tháng</th>
                        <th className="py-3 px-4 text-center">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedUsers.map((u) => {
                        const isUserDisabled = Boolean(u.isDisabled || (u.isActive === false && Number(u.walletBalance ?? 0) > 0));
                        const isPending = Boolean(!u.isDisabled && u.isActive === false && Number(u.walletBalance ?? 0) === 0);
                        const isSelf = u.id === currentUser.id;
                        const usedAmount = Math.max(0, Number(u.monthlyAllowance ?? 0) - Number(u.walletBalance ?? 0));

                        return (
                          <tr
                            key={u.id}
                            onClick={() => setViewingUser(u)}
                            className={`cursor-pointer hover:bg-indigo-50/40 transition-colors ${
                              isUserDisabled ? 'bg-rose-50/30' : isPending ? 'bg-amber-50/30' : ''
                            }`}
                          >
                            <td className="py-3 px-4">
                              <p className={`font-bold ${isUserDisabled ? 'text-slate-500 line-through decoration-rose-400' : 'text-slate-900'}`}>{u.name}</p>
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                {u.role === 'admin'
                                  ? 'Quản trị viên'
                                  : u.role === 'data_entry'
                                  ? 'Nhập liệu'
                                  : u.role === 'executive'
                                  ? 'Ban giám hiệu'
                                  : 'Giáo viên / Cán bộ'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{u.email}</td>
                            <td className="py-3 px-4 text-slate-700 font-mono text-[11px]">
                              {u.phoneNumber || <span className="text-slate-300">—</span>}
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              <div>{u.department || 'Nhà trường'}</div>
                              {u.defaultRoom && (
                                <span className="text-[10px] text-slate-400">Phòng: {u.defaultRoom}</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {isUserDisabled ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                  <Ban className="w-3 h-3 text-rose-600" />
                                  <span>Đã vô hiệu hóa</span>
                                </span>
                              ) : isPending ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100/80 text-amber-800 border border-amber-300">
                                  <Clock className="w-3 h-3 text-amber-600 animate-spin" />
                                  <span>Chờ duyệt & cấp ví</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Đang hoạt động</span>
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-extrabold text-emerald-600">
                              {formatVnd(u.walletBalance)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-amber-600">
                              {formatVnd(usedAmount)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-slate-500 font-semibold">
                              {formatVnd(u.monthlyAllowance)}
                            </td>
                            <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1.5">
                                {isPending ? (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setApprovingUser(u);
                                      setApprovalWalletAmount(MONTHLY_WALLET_ALLOWANCE);
                                      setApprovalNote('Phê duyệt tài khoản & cấp hạn mức ví suất ăn ban đầu');
                                    }}
                                    className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-amber-500/20 transition min-h-[36px]"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>Duyệt & Nạp ví</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        setViewingTxUser(u);
                                        setIsLoadingTx(true);
                                        try {
                                          const txs = await fetchWalletTransactions(u.id);
                                          setUserTransactions(txs);
                                        } catch {
                                          setUserTransactions([]);
                                        } finally {
                                          setIsLoadingTx(false);
                                        }
                                      }}
                                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 font-bold rounded-xl text-[11px] border border-slate-200 hover:border-purple-200 transition cursor-pointer min-h-[34px] flex items-center gap-1"
                                      title="Xem lịch sử biến động số dư ví (đặt món, nạp tiền, reset đầu tháng...)"
                                    >
                                      <History className="w-3.5 h-3.5 text-purple-600" />
                                      <span>Lịch sử ví</span>
                                    </button>

                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setWalletModalUser(u);
                                        setWalletAmountChange(50000);
                                      }}
                                      disabled={isUserDisabled}
                                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-indigo-50 text-indigo-700 font-bold rounded-xl text-[11px] border border-slate-200 hover:border-indigo-200 transition cursor-pointer min-h-[34px] disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      Nạp / Chỉnh ví
                                    </button>

                                    {isUserDisabled ? (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDisablingUser({ user: u, willDisable: false });
                                        }}
                                        className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-xl text-[11px] border border-emerald-200 transition cursor-pointer flex items-center gap-1 min-h-[34px]"
                                        title="Kích hoạt lại tài khoản này để cán bộ có thể đăng nhập và đặt suất ăn"
                                      >
                                        <Unlock className="w-3 h-3 text-emerald-600" />
                                        <span>Mở lại</span>
                                      </button>
                                    ) : (
                                      !isSelf && (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDisablingUser({ user: u, willDisable: true });
                                          }}
                                          className="px-2.5 py-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-700 font-bold rounded-xl text-[11px] border border-slate-200 hover:border-rose-200 transition cursor-pointer flex items-center gap-1 min-h-[34px]"
                                          title="Vô hiệu hóa tài khoản: cán bộ sẽ không thể đăng nhập hoặc đặt món"
                                        >
                                          <Ban className="w-3 h-3 text-rose-500" />
                                          <span>Vô hiệu hóa</span>
                                        </button>
                                      )
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {filteredUsers.length > 0 && (
                      <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-slate-900">
                        <tr>
                          <td colSpan={5} className="py-3.5 px-4 text-xs uppercase tracking-wider text-slate-700">
                            Tổng cộng ({filteredUsers.length} cán bộ)
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-extrabold text-emerald-700">
                            {formatVnd(filteredUsersTotals.walletBalance)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-extrabold text-amber-700">
                            {formatVnd(filteredUsersTotals.usedAmount)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-extrabold text-slate-800">
                            {formatVnd(filteredUsersTotals.monthlyAllowance)}
                          </td>
                          <td className="py-3.5 px-4" />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                  {filteredUsers.length === 0 && (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      Không tìm thấy cán bộ nào trong danh sách.
                    </div>
                  )}
                </div>

                <PaginationControls
                  currentPage={userPage}
                  totalItems={filteredUsers.length}
                  pageSize={userPageSize}
                  pageSizeOptions={[10, 20, 50]}
                  onPageChange={setUserPage}
                  onPageSizeChange={(sz) => {
                    setUserPageSize(sz);
                    setUserPage(1);
                  }}
                  itemName="cán bộ"
                />
              </div>
            </div>
          )}

          {/* ================= TAB: QR TOKENS ================= */}
          {tab === 'qr' && showQrTab && (
            <div className="space-y-4">
              {/* Header & Quick Stats */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <QrCode className="w-5 h-5 text-indigo-600" />
                      <span>Quản lý Mã QR Ngoại Lệ (Exception Tokens)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Dùng khi cổng đặt món thường đã đóng (sau {timeStatus.closesAt || '16:00'}). Quản trị viên cấp mã để cán bộ đặt suất ăn bổ sung ngoài giờ quy định.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {enrichedTokens.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDeleteAllQR}
                        disabled={isDeletingAllQR}
                        className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px] transition disabled:opacity-50"
                        title="Xóa tất cả mã QR ngoại lệ hiện có"
                      >
                        {isDeletingAllQR ? (
                          <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                        ) : (
                          <Trash2 className="w-4 h-4 text-rose-600" />
                        )}
                        <span>Xóa tất cả ({enrichedTokens.length})</span>
                      </button>
                    )}
                    <button
                      onClick={() => setIsCreateQROpen(true)}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px] shadow-sm flex-shrink-0 transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo mã mới</span>
                    </button>
                  </div>
                </div>

                {/* Quick Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <p className="text-[11px] text-slate-500 font-semibold">Tổng số mã</p>
                    <p className="text-lg font-extrabold text-slate-900 mt-0.5">{enrichedTokens.length}</p>
                  </div>
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <p className="text-[11px] text-emerald-700 font-semibold">🟢 Còn hiệu lực</p>
                    <p className="text-lg font-extrabold text-emerald-800 mt-0.5">
                      {enrichedTokens.filter((t) => !t.isDisabled && !t.isExpired && !t.isFullyUsed).length}
                    </p>
                  </div>
                  <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-xl">
                    <p className="text-[11px] text-rose-700 font-semibold">⛔ Đã vô hiệu hóa</p>
                    <p className="text-lg font-extrabold text-rose-800 mt-0.5">
                      {enrichedTokens.filter((t) => t.isDisabled).length}
                    </p>
                  </div>
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl">
                    <p className="text-[11px] text-amber-700 font-semibold">⚪ Đã dùng hết</p>
                    <p className="text-lg font-extrabold text-amber-800 mt-0.5">
                      {enrichedTokens.filter((t) => t.isFullyUsed).length}
                    </p>
                  </div>
                </div>

                {/* Search & Filter Toolbar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[220px]">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={qrSearch}
                        onChange={(e) => setQrSearch(e.target.value)}
                        placeholder="Tìm theo mã, người dùng, ghi chú..."
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                      />
                    </div>

                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {[
                        { id: 'all', label: 'Tất cả' },
                        { id: 'active', label: 'Còn hiệu lực' },
                        { id: 'disabled', label: 'Đã vô hiệu hóa' },
                        { id: 'used', label: 'Đã dùng hết' },
                        { id: 'expired', label: 'Hết hạn' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setQrStatusFilter(f.id as any)}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                            qrStatusFilter === f.id
                              ? 'bg-white text-indigo-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 font-medium self-end sm:self-center">
                    Hiển thị <strong className="text-slate-900">{filteredTokens.length}</strong> mã QR
                  </div>
                </div>
              </div>

              {/* Table List */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[820px]">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Mã Token</th>
                        <th className="py-3 px-3 text-center">Số lượt cấp</th>
                        <th className="py-3 px-3 text-center">Tiến độ sử dụng</th>
                        <th className="py-3 px-4">Cán bộ đã sử dụng</th>
                        <th className="py-3 px-4">Ghi chú / Mục đích</th>
                        <th className="py-3 px-4">Hạn sử dụng</th>
                        <th className="py-3 px-4 text-center">Trạng thái</th>
                        <th className="py-3 px-4 text-center">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedTokens.map((t) => {
                        const qty = t.quantity || 1;
                        const used = t.usedCount || 0;
                        const remaining = t.remaining;
                        const isDisabled = t.isDisabled;
                        const isFullyUsed = t.isFullyUsed;
                        const isExpired = t.isExpired;
                        const isToggling = togglingQRToken === t.token;
                        const isDeleting = deletingQRToken === t.token;

                        return (
                          <tr
                            key={t.token}
                            className={`hover:bg-slate-50/80 transition-colors ${
                              isDisabled ? 'bg-rose-50/20' : ''
                            }`}
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span className={`font-mono font-extrabold text-xs ${
                                  isDisabled ? 'text-slate-400 line-through' : 'text-indigo-700'
                                }`}>
                                  {t.token}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyText(t.token)}
                                  className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition cursor-pointer"
                                  title="Sao chép mã"
                                >
                                  {copiedToken === t.token ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <span className="text-[10px] text-slate-400 block mt-0.5">
                                Tạo: {new Date(t.createdAt).toLocaleTimeString('vi-VN')} {new Date(t.createdAt).toLocaleDateString('vi-VN')} ({t.createdByName || 'Admin'})
                              </span>
                            </td>

                            <td className="py-3 px-3 text-center">
                              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-extrabold text-[11px] border border-indigo-200 inline-flex items-center gap-1">
                                <span>{qty} lượt đặt</span>
                              </span>
                            </td>

                            <td className="py-3 px-3 text-center">
                              <div className="inline-flex flex-col items-center gap-1">
                                <span className="font-bold text-slate-800 text-xs">
                                  Đã dùng: <strong className="text-orange-600 font-mono text-xs">{used}</strong> / {qty} lượt
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                    isDisabled
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : remaining > 0
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                                  }`}
                                >
                                  {isDisabled
                                    ? 'Đang bị khóa'
                                    : remaining > 0
                                    ? `Còn lại: ${remaining} lượt`
                                    : 'Hết lượt đặt'}
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-4 text-slate-700">
                              {t.usedUserNames && t.usedUserNames.length > 0 ? (
                                <div className="space-y-0.5">
                                  {t.usedUserNames.map((name, idx) => (
                                    <div key={idx} className="flex items-center gap-1 text-[11px] font-bold text-indigo-700">
                                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                      <span>{name}</span>
                                    </div>
                                  ))}
                                  {t.matchingOrdersCount > 0 && (
                                    <span className="text-[10px] text-slate-400 block">
                                      ({t.matchingOrdersCount} đơn hàng đã đặt)
                                    </span>
                                  )}
                                </div>
                              ) : t.usedBy ? (
                                <p className="text-[11px] font-bold text-slate-800">{t.usedBy}</p>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">Chưa ai sử dụng</span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-slate-700 max-w-[180px]">
                              <span className="text-xs line-clamp-2" title={t.note || ''}>
                                {t.note || '—'}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-slate-700">
                              <span className="text-xs font-medium">
                                {new Date(t.expiresAt).toLocaleTimeString('vi-VN')}
                              </span>
                              <span className="text-[10px] text-slate-400 block">
                                {new Date(t.expiresAt).toLocaleDateString('vi-VN')}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-center">
                              {isDisabled ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-50 text-rose-700 border border-rose-300 shadow-xs">
                                  <Ban className="w-3 h-3 text-rose-600" />
                                  <span>Đã vô hiệu hóa</span>
                                </span>
                              ) : isFullyUsed ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                  Đã dùng hết ({used}/{qty})
                                </span>
                              ) : isExpired ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                  Hết hạn giờ
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  🟢 Còn hiệu lực ({remaining}/{qty} lượt)
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-center">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                {/* Toggle Disable / Enable Button */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleQRDisable(t.token, isDisabled)}
                                  disabled={isToggling}
                                  className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center gap-1 transition cursor-pointer border ${
                                    isDisabled
                                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                                      : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                  }`}
                                  title={isDisabled ? 'Mở khóa / Kích hoạt lại mã QR' : 'Vô hiệu hóa mã QR (khóa không cho dùng nữa)'}
                                >
                                  {isToggling ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isDisabled ? (
                                    <>
                                      <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Mở khóa</span>
                                    </>
                                  ) : (
                                    <>
                                      <Ban className="w-3.5 h-3.5 text-rose-600" />
                                      <span>Vô hiệu hóa</span>
                                    </>
                                  )}
                                </button>

                                {/* Delete Button */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQR(t.token)}
                                  disabled={isDeleting}
                                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 transition cursor-pointer min-h-[32px] min-w-[32px] inline-flex items-center justify-center"
                                  title="Xóa vĩnh viễn mã QR"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredTokens.length === 0 && (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      {qrSearch || qrStatusFilter !== 'all'
                        ? 'Không tìm thấy mã QR nào phù hợp với bộ lọc.'
                        : 'Chưa có mã QR ngoại lệ nào.'}
                    </div>
                  )}
                </div>

                <PaginationControls
                  currentPage={qrPage}
                  totalItems={filteredTokens.length}
                  pageSize={qrPageSize}
                  pageSizeOptions={[10, 20, 50]}
                  onPageChange={setQrPage}
                  onPageSizeChange={(sz) => {
                    setQrPageSize(sz);
                    setQrPage(1);
                  }}
                  itemName="mã QR"
                />
              </div>
            </div>
          )}

          {/* ================= TAB 7: SETUP MÁY IN POS (QZ TRAY) ================= */}
          {tab === 'printers' && (currentUser?.role === 'admin' || currentUser?.role === 'super_admin') && (
            <div className="space-y-6 max-w-5xl mx-auto">
              {/* Header & QZ Tray Connection Status Card */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                        Cấu hình Đa Máy in POS & Tự Động In
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        QZ Tray ESC/POS
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Định tuyến in độc lập 3 loại bill (Tổng / Bếp Cơm / Bếp Nước) ra 3 máy in vật lý khác nhau qua giao thức raw ESC/POS
                    </p>
                  </div>

                  {/* QZ Tray Status Badge + Reconnect Button */}
                  <div className="flex items-center gap-2 self-start md:self-auto">
                    {qzStatus.isConnected ? (
                      <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>QZ Tray: Đang kết nối</span>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                        <span>QZ Tray: Chưa kết nối</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={checkQzAndLoadPrinters}
                      disabled={qzStatus.isChecking}
                      className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200 shadow-2xs"
                      title="Làm mới trạng thái kết nối và danh sách máy in"
                    >
                      <RefreshCw className={`w-4 h-4 ${qzStatus.isChecking ? 'animate-spin text-indigo-600' : ''}`} />
                    </button>
                  </div>
                </div>

                {!qzStatus.isConnected && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">Không tìm thấy phần mềm QZ Tray đang chạy trên máy tính này.</p>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Vui lòng mở ứng dụng <strong>QZ Tray</strong> trên máy tính quầy để hệ thống tự động nhận diện danh sách máy in POS và gửi lệnh in trực tiếp. Nếu chưa mở, bạn vẫn có thể nhập tên máy in thủ công bên dưới.
                      </p>
                    </div>
                  </div>
                )}

                {qzStatus.isConnected && printerListError && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">Lỗi khi tải danh sách máy in từ QZ Tray:</p>
                      <p className="text-[11px] text-rose-800 leading-relaxed">
                        {printerListError}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 2: Auto-Print Toggle Switch Card */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base font-extrabold text-slate-900">
                        Tự động in bill khi có đơn hàng mới (Auto-Print)
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                          autoPrintConfig.enabled
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {autoPrintConfig.enabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                      Khi <strong>Bật</strong>, mỗi khi cán bộ đặt suất ăn mới từ webapp, hệ thống tại quầy sẽ tự động in ngay 3 bill (hoặc 2 bill nếu chỉ có cơm/nước) ra đúng các máy in đã cấu hình mà không cần nhân viên bấm in thủ công.
                    </p>
                    {autoPrintConfig.updatedAt && (
                      <p className="text-[11px] text-slate-400 italic pt-1">
                        Cập nhật gần nhất bởi: <strong className="text-slate-600">{autoPrintConfig.updatedBy || 'Admin'}</strong> lúc{' '}
                        {new Date(autoPrintConfig.updatedAt).toLocaleString('vi-VN')}
                      </p>
                    )}
                  </div>

                  {/* Toggle Switch Component */}
                  <button
                    type="button"
                    onClick={handleToggleAutoPrint}
                    className={`relative inline-flex h-8 w-16 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      autoPrintConfig.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                    role="switch"
                    aria-checked={autoPrintConfig.enabled}
                  >
                    <span
                      className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        autoPrintConfig.enabled ? 'translate-x-8' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Section 2b: Split Bills Toggle Switch Card */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base font-extrabold text-slate-900">
                        Chế độ Tách Phiếu Bếp (Phiếu Món Cơm & Phiếu Món Nước)
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                          printerConfig.splitBillsEnabled
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}
                      >
                        {printerConfig.splitBillsEnabled ? 'TÁCH PHIẾU BẾP (3 PHIẾU)' : 'ĐƠN PHIẾU (CHỈ 1 BILL TỔNG)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                      • <strong>TẮT (Khuyên dùng cho Căn tin có 1 máy in như Hùng Vương):</strong> Khi in hoặc in tự động, hệ thống chỉ xuất <strong>1 Bill Tổng duy nhất</strong> có đầy đủ món ăn, nước uống, đơn giá và phương thức thanh toán. Đơn hàng được xác nhận &quot;Đã in đủ&quot; ngay sau đó.<br />
                      • <strong>BẬT (Dành cho Căn tin quy mô lớn có quầy Bếp riêng):</strong> Tự động phân tách thêm phiếu Món Cơm gửi máy in Bếp và phiếu Món Nước gửi máy in Pha Chế.
                    </p>
                  </div>

                  {/* Toggle Switch Component */}
                  <button
                    type="button"
                    onClick={() => {
                      setPrinterConfigState((prev) => ({
                        ...prev,
                        splitBillsEnabled: !prev.splitBillsEnabled,
                      }));
                    }}
                    className={`relative inline-flex h-8 w-16 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      printerConfig.splitBillsEnabled ? 'bg-amber-500' : 'bg-slate-300'
                    }`}
                    role="switch"
                    aria-checked={printerConfig.splitBillsEnabled}
                  >
                    <span
                      className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        printerConfig.splitBillsEnabled ? 'translate-x-8' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Section 3: 3 Physical Printers Setup */}
              <form onSubmit={handleSavePrinterConfig} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {/* Máy in 1: Bill Tổng */}
                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                          1. MÁY IN BILL TỔNG
                        </span>
                        <Receipt className="w-5 h-5 text-indigo-600" />
                      </div>

                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">Quầy Thu Ngân & Giao Món</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          In toàn bộ danh sách món, số lượng, đơn giá, tổng cộng và phương thức thanh toán ví Căn tin.
                        </p>
                      </div>

                      {/* Dropdown Selector */}
                      <div className="space-y-1.5 pt-2">
                        <label className="block text-[11px] font-bold text-slate-700">Chọn máy in từ hệ thống:</label>
                        <select
                          value={availablePrinters.includes(printerConfig.tongPrinterName) ? printerConfig.tongPrinterName : ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              setPrinterConfigState((prev) => ({ ...prev, tongPrinterName: e.target.value }));
                            }
                          }}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-hidden"
                        >
                          <option value="">-- Chọn máy in ({availablePrinters.length} máy) --</option>
                          {availablePrinters.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        {printerListError && (
                          <div className="flex items-start gap-1.5 text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2 mt-1.5 leading-snug">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-rose-500" />
                            <span>{printerListError}</span>
                          </div>
                        )}
                      </div>

                      {/* Text Input (Manual) */}
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-bold text-slate-700">Tên máy in thực tế:</label>
                        <input
                          type="text"
                          value={printerConfig.tongPrinterName}
                          onChange={(e) =>
                            setPrinterConfigState((prev) => ({ ...prev, tongPrinterName: e.target.value }))
                          }
                          placeholder="VD: XP-80C hoặc POS-80 hoặc Epson_TM_T82"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-600 focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-400 block">
                          Khuyên dùng: Chọn từ dropdown trên hoặc nhập chính xác tên máy in trong Windows/macOS.
                        </span>
                      </div>
                    </div>

                    {/* Test Print Button & Status */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestPrint('tong', printerConfig.tongPrinterName, 'Máy in Bill Tổng')}
                        disabled={testPrintStatus['tong']?.loading}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-slate-200 min-h-[38px]"
                      >
                        {testPrintStatus['tong']?.loading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                        ) : (
                          <Printer className="w-3.5 h-3.5" />
                        )}
                        <span>In thử máy này</span>
                      </button>

                      {testPrintStatus['tong']?.success && (
                        <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> In OK
                        </span>
                      )}
                      {testPrintStatus['tong']?.error && (
                        <span className="text-[10px] font-semibold text-rose-600 truncate max-w-[130px]" title={testPrintStatus['tong'].error}>
                          Lỗi in
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Máy in 2: Bill Món Cơm */}
                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-50 text-amber-700 border border-amber-200">
                          2. MÁY IN BẾP CƠM
                        </span>
                        <ChefHat className="w-5 h-5 text-amber-600" />
                      </div>

                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">Khu Vực Bếp Cơm & Món Mặn</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          In danh sách món cơm, bún, phở, món mặn (kèm món tách từ combo). Không hiển thị giá tiền.
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-2">
                        <label className="block text-[11px] font-bold text-slate-700">Chọn máy in từ hệ thống:</label>
                        <select
                          value={availablePrinters.includes(printerConfig.comPrinterName) ? printerConfig.comPrinterName : ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              setPrinterConfigState((prev) => ({ ...prev, comPrinterName: e.target.value }));
                            }
                          }}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                        >
                          <option value="">-- Chọn máy in ({availablePrinters.length} máy) --</option>
                          {availablePrinters.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        {printerListError && (
                          <div className="flex items-start gap-1.5 text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2 mt-1.5 leading-snug">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-rose-500" />
                            <span>{printerListError}</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-bold text-slate-700">Tên máy in thực tế:</label>
                        <input
                          type="text"
                          value={printerConfig.comPrinterName}
                          onChange={(e) =>
                            setPrinterConfigState((prev) => ({ ...prev, comPrinterName: e.target.value }))
                          }
                          placeholder="VD: Kitchen_Rice_Printer hoặc XP-58"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-400 block">
                          Nếu đơn không có món cơm/món mặn, máy này sẽ tự động không in bill rỗng.
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestPrint('com', printerConfig.comPrinterName, 'Máy in Bếp Cơm')}
                        disabled={testPrintStatus['com']?.loading}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-slate-200 min-h-[38px]"
                      >
                        {testPrintStatus['com']?.loading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                        ) : (
                          <Printer className="w-3.5 h-3.5" />
                        )}
                        <span>In thử máy này</span>
                      </button>

                      {testPrintStatus['com']?.success && (
                        <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> In OK
                        </span>
                      )}
                      {testPrintStatus['com']?.error && (
                        <span className="text-[10px] font-semibold text-rose-600 truncate max-w-[130px]" title={testPrintStatus['com'].error}>
                          Lỗi in
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Máy in 3: Bill Món Nước */}
                  <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-cyan-50 text-cyan-700 border border-cyan-200">
                          3. MÁY IN BẾP NƯỚC
                        </span>
                        <UtensilsCrossed className="w-5 h-5 text-cyan-600" />
                      </div>

                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">Khu Vực Pha Chế & Đồ Uống</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          In danh sách trà đào, nước ngọt, tráng miệng (kèm phần tách từ combo). Không hiển thị giá tiền.
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-2">
                        <label className="block text-[11px] font-bold text-slate-700">Chọn máy in từ hệ thống:</label>
                        <select
                          value={availablePrinters.includes(printerConfig.nuocPrinterName) ? printerConfig.nuocPrinterName : ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              setPrinterConfigState((prev) => ({ ...prev, nuocPrinterName: e.target.value }));
                            }
                          }}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-cyan-500 focus:outline-hidden"
                        >
                          <option value="">-- Chọn máy in ({availablePrinters.length} máy) --</option>
                          {availablePrinters.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        {printerListError && (
                          <div className="flex items-start gap-1.5 text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2 mt-1.5 leading-snug">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-rose-500" />
                            <span>{printerListError}</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-bold text-slate-700">Tên máy in thực tế:</label>
                        <input
                          type="text"
                          value={printerConfig.nuocPrinterName}
                          onChange={(e) =>
                            setPrinterConfigState((prev) => ({ ...prev, nuocPrinterName: e.target.value }))
                          }
                          placeholder="VD: Bar_Drink_Printer hoặc POS-58"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-cyan-500 focus:outline-hidden"
                        />
                        <span className="text-[10px] text-slate-400 block">
                          Nếu đơn không có đồ uống, máy này sẽ tự động không in bill rỗng.
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestPrint('nuoc', printerConfig.nuocPrinterName, 'Máy in Bếp Nước')}
                        disabled={testPrintStatus['nuoc']?.loading}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-cyan-50 text-slate-700 hover:text-cyan-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-slate-200 min-h-[38px]"
                      >
                        {testPrintStatus['nuoc']?.loading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-600" />
                        ) : (
                          <Printer className="w-3.5 h-3.5" />
                        )}
                        <span>In thử máy này</span>
                      </button>

                      {testPrintStatus['nuoc']?.success && (
                        <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> In OK
                        </span>
                      )}
                      {testPrintStatus['nuoc']?.error && (
                        <span className="text-[10px] font-semibold text-rose-600 truncate max-w-[130px]" title={testPrintStatus['nuoc'].error}>
                          Lỗi in
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Save Button */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isSavingPrinters}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-2xl shadow-md shadow-indigo-600/20 flex items-center gap-2 transition cursor-pointer min-h-[46px]"
                  >
                    {isSavingPrinters ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Lưu Cấu Hình Máy In (Toàn Hệ Thống)</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ================= TAB 8: SETUP MÃ QR & NGÂN HÀNG (BANK QR) ================= */}
          {tab === 'bank_qr' && (currentUser?.role === 'admin' || currentUser?.role === 'super_admin') && (
            <div className="space-y-6 max-w-5xl mx-auto">
              {/* Header Card */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                        Cấu hình Mã QR & Tài khoản Ngân hàng
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-700 border border-teal-200">
                        VietQR & Mã QR Riêng
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Thiết lập thông tin nhận chuyển khoản cho cơ sở{' '}
                      <strong className="text-slate-800">{activeSite.name}</strong> ({activeSite.code}). Thông tin này sẽ hiển thị trực tiếp cho khách hàng khi chọn hình thức Chuyển khoản QR.
                    </p>
                  </div>

                  {/* Site Switcher Pill */}
                  {isSuperAdmin ? (
                    <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                      {sitesList.map((st) => (
                        <button
                          key={st.code}
                          type="button"
                          onClick={() => handleSwitchSite(st.code)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                            selectedSiteCode === st.code
                              ? 'bg-white text-indigo-700 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {st.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold text-slate-700">
                      {userSiteCode === 'hung_vuong' ? <Building2 className="w-3.5 h-3.5 text-indigo-600" /> : <Store className="w-3.5 h-3.5 text-indigo-600" />}
                      <span>{activeSite.name}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Form & Live Preview Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: Configuration Form */}
                <form
                  onSubmit={handleSaveBankSettings}
                  className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-5"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-teal-600" />
                      <span>Thông Tin Tài Khoản Nhận Tiền</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Điền thông tin tài khoản ngân hàng hoặc tải lên ảnh QR của bạn
                    </p>
                  </div>

                  {/* Quick Select Popular Banks */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Chọn nhanh ngân hàng phổ biến:
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { code: 'MB', name: 'MB Bank (Quân Đội)' },
                        { code: 'ICB', name: 'VietinBank' },
                        { code: 'VCB', name: 'Vietcombank' },
                        { code: 'TCB', name: 'Techcombank' },
                        { code: 'BIDV', name: 'BIDV' },
                        { code: 'ACB', name: 'ACB' },
                        { code: 'VPB', name: 'VPBank' },
                        { code: 'TPB', name: 'TPBank' },
                        { code: 'VBA', name: 'Agribank' },
                      ].map((b) => (
                        <button
                          key={b.code}
                          type="button"
                          onClick={() => setBankNameForm(b.name)}
                          className={`px-2.5 py-1 text-[11px] rounded-lg font-bold border transition cursor-pointer ${
                            bankNameForm.includes(b.name) || bankNameForm.includes(b.code)
                              ? 'bg-teal-50 border-teal-500 text-teal-800 shadow-2xs'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {b.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bank Name Field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Tên Ngân hàng <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={bankNameForm}
                      onChange={(e) => setBankNameForm(e.target.value)}
                      placeholder="Ví dụ: MB Bank (Quân Đội) hoặc Vietcombank"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Account Number Field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={bankAccountNoForm}
                      onChange={(e) => setBankAccountNoForm(e.target.value)}
                      placeholder="Ví dụ: 0912345678 hoặc 999988886666"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Account Holder Name Field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Tên chủ tài khoản (Người thụ hưởng) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={bankAccountNameForm}
                      onChange={(e) => setBankAccountNameForm(e.target.value)}
                      placeholder="Ví dụ: NGUYEN VAN A hoặc CANTEEN G-GROUP"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold uppercase text-slate-900 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Custom QR Image URL / Upload Field */}
                  <div className="space-y-2 pt-1 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700">
                        Hình ảnh Mã QR tuỳ chỉnh (Ảnh bạn đã tải/gửi)
                      </label>
                      {bankQrImageUrlForm && (
                        <button
                          type="button"
                          onClick={() => setBankQrImageUrlForm('')}
                          className="text-[11px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                        >
                          Xoá ảnh (dùng VietQR tự động)
                        </button>
                      )}
                    </div>

                    <input
                      type="url"
                      value={bankQrImageUrlForm}
                      onChange={(e) => setBankQrImageUrlForm(e.target.value)}
                      placeholder="Dán link ảnh mã QR (https://...) hoặc chọn file bên dưới"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                    />

                    <div className="flex items-center gap-2">
                      <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer border border-slate-200 flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-slate-600" />
                        <span>Tải ảnh mã QR từ thiết bị</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const base64 = await fileToBase64(file);
                                setBankQrImageUrlForm(base64);
                                setMsg({ type: 'ok', text: 'Đã tải ảnh mã QR lên thành công! Xem trước ở cột bên phải.' });
                              } catch {
                                setMsg({ type: 'err', text: 'Không thể đọc file ảnh.' });
                              }
                            }
                          }}
                        />
                      </label>
                      <span className="text-[11px] text-slate-400">
                        Hỗ trợ PNG, JPG, WebP. Nếu để trống, hệ thống sẽ tự sinh VietQR chuẩn ngân hàng.
                      </span>
                    </div>
                  </div>

                  {/* Instruction Note */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Ghi chú dặn dò khách chuyển khoản:
                    </label>
                    <textarea
                      rows={2}
                      value={bankInstructionNoteForm}
                      onChange={(e) => setBankInstructionNoteForm(e.target.value)}
                      placeholder="Ghi chú hiển thị dưới mã QR..."
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden resize-none"
                    />
                  </div>

                  {/* Action Button */}
                  <div className="pt-2 flex items-center justify-end">
                    <button
                      type="submit"
                      disabled={isSavingBankSettings}
                      className="px-6 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-2xl shadow-md shadow-teal-600/20 flex items-center gap-2 transition cursor-pointer"
                    >
                      {isSavingBankSettings ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>Lưu Cài Đặt Mã QR & Ngân Hàng ({activeSite.name})</span>
                    </button>
                  </div>
                </form>

                {/* Right: Real-time Live Preview */}
                <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <QrCode className="w-4 h-4 text-teal-600" />
                        <span>Xem trước hiển thị khách hàng</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Khách quét mã sẽ nhìn thấy đúng hình ảnh này</p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                      Live Preview
                    </span>
                  </div>

                  {/* Test Bill Amount Controls & Dish Picker */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">Số tiền QR thử nghiệm:</span>
                      <span className="font-black text-teal-700 font-mono text-sm">{formatVnd(testBillAmount)}</span>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {[25000, 35000, 40000, 50000, 70000, 100000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setTestBillAmount(amt);
                            setSelectedDishForQr('');
                          }}
                          className={`flex-1 min-w-[45px] py-1 text-[10px] font-bold rounded-lg border transition cursor-pointer ${
                            testBillAmount === amt && !selectedDishForQr
                              ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {amt / 1000}k
                        </button>
                      ))}
                    </div>

                    {/* Nhập số tiền tùy chỉnh */}
                    <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60">
                      <label className="text-[11px] text-slate-600 font-medium shrink-0">Nhập số tiền món:</label>
                      <input
                        type="number"
                        min="1000"
                        step="1000"
                        value={testBillAmount}
                        onChange={(e) => {
                          setTestBillAmount(Math.max(0, parseInt(e.target.value) || 0));
                          setSelectedDishForQr('');
                        }}
                        className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-teal-800 focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    {/* Chọn nhanh theo món ăn thực tế trong thực đơn */}
                    {menu && menu.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-slate-200/60">
                        <label className="block text-[11px] font-bold text-slate-700">
                          Hoặc chọn nhanh theo món ăn trong thực đơn:
                        </label>
                        <select
                          value={selectedDishForQr}
                          onChange={(e) => {
                            const dishId = e.target.value;
                            setSelectedDishForQr(dishId);
                            const foundDish = menu.find((m) => m.id === dishId);
                            if (foundDish) {
                              setTestBillAmount(foundDish.price);
                            }
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="">-- Bấm để chọn món ăn trong thực đơn --</option>
                          {menu.map((dish) => (
                            <option key={dish.id} value={dish.id}>
                              {dish.name} — {formatVnd(dish.price)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* QR Image Box & Actions */}
                  {(() => {
                    const selectedDish = menu?.find((m) => m.id === selectedDishForQr);
                    const previewNote = selectedDish
                      ? `CT ${selectedDish.name.substring(0, 15)}`
                      : 'CT ORD-TEST';

                    const adminPreviewQrUrl =
                      bankQrImageUrlForm.trim() && !bankQrImageUrlForm.includes('img.vietqr.io')
                        ? bankQrImageUrlForm.trim()
                        : buildVietQrUrl({
                            bankName: bankNameForm,
                            bankAccountNo: bankAccountNoForm,
                            accountName: bankAccountNameForm,
                            amount: testBillAmount,
                            transferNote: previewNote,
                          });

                    const handleDownloadAdminQr = async () => {
                      if (isAdminQrDownloading) return;
                      setIsAdminQrDownloading(true);
                      try {
                        await downloadQrImage(
                          adminPreviewQrUrl,
                          `VietQR-${bankNameForm}-${testBillAmount}d`
                        );
                        setMsg({ type: 'ok', text: 'Đã tải ảnh mã VietQR về máy thành công!' });
                      } finally {
                        setTimeout(() => setIsAdminQrDownloading(false), 500);
                      }
                    };

                    return (
                      <div className="bg-gradient-to-b from-teal-50/50 to-emerald-50/30 p-4 rounded-2xl border-2 border-dashed border-teal-300 text-center space-y-3">
                        <div
                          onClick={() => setIsAdminQrZoomOpen(true)}
                          className="group relative bg-white p-3 rounded-2xl shadow-xs border border-teal-200 inline-block mx-auto max-w-[220px] cursor-pointer hover:shadow-md transition"
                          title="Bấm để phóng to mã QR"
                        >
                          <img
                            src={adminPreviewQrUrl}
                            alt="Mã QR thanh toán ngân hàng"
                            className="w-48 h-48 object-contain mx-auto rounded-lg transition group-hover:scale-102"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = `https://img.vietqr.io/image/ICB-${bankAccountNoForm.trim() || '01CN001452330060082'}-compact2.png?amount=${testBillAmount}&addInfo=${encodeURIComponent(previewNote)}&accountName=${encodeURIComponent(bankAccountNameForm.trim() || 'CANTEEN G-GROUP')}`;
                            }}
                          />
                          <div className="absolute inset-x-3 bottom-12 bg-slate-900/75 backdrop-blur-xs text-white text-[10px] font-bold py-1 px-2 rounded-lg opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 shadow-sm">
                            <ZoomIn className="w-3 h-3" />
                            <span>Bấm để phóng to</span>
                          </div>
                          <div className="mt-2 py-1 px-2.5 bg-teal-50 border border-teal-200 rounded-lg flex items-center justify-center gap-1 text-xs font-bold text-teal-800">
                            <span>Giá tiền bill:</span>
                            <span className="text-teal-950 font-black">{formatVnd(testBillAmount)}</span>
                          </div>
                          <p className="text-[9.5px] text-teal-700 mt-1 font-medium flex items-center justify-center gap-1">
                            <Maximize2 className="w-2.5 h-2.5" />
                            <span>Bấm để phóng to & tải về</span>
                          </p>
                        </div>

                        {/* Nút hành động: Phóng to & Tải về & Copy link */}
                        <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-[260px] mx-auto">
                          <button
                            type="button"
                            onClick={() => setIsAdminQrZoomOpen(true)}
                            className="flex-1 py-1.5 px-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                          >
                            <ZoomIn className="w-3 h-3 text-teal-600" />
                            <span>Phóng to</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleDownloadAdminQr}
                            disabled={isAdminQrDownloading}
                            className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer shadow-sm shadow-emerald-600/20 disabled:opacity-50"
                          >
                            {isAdminQrDownloading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>Tải ảnh QR</span>
                          </button>
                        </div>

                        {/* Information Summary */}
                        <div className="p-3 bg-white rounded-xl border border-slate-200 text-left space-y-1.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Ngân hàng:</span>
                            <span className="font-bold text-slate-800">{bankNameForm || 'Chưa điền'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Số tài khoản:</span>
                            <span className="font-mono font-bold text-slate-900">{bankAccountNoForm || 'Chưa điền'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Chủ tài khoản:</span>
                            <span className="font-bold text-slate-800 uppercase">{bankAccountNameForm || 'Chưa điền'}</span>
                          </div>
                          <div className="flex justify-between items-center bg-teal-50/80 -mx-1 px-2 py-1 rounded-lg border border-teal-200">
                            <span className="font-bold text-teal-900">Nội dung CK:</span>
                            <span className="font-mono font-black text-indigo-700">{previewNote}</span>
                          </div>
                        </div>

                        <p className="text-[11px] text-teal-800 italic leading-snug">
                          {bankInstructionNoteForm || 'Vui lòng ghi đúng nội dung chuyển khoản kèm mã đơn hàng.'}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ================= MODAL: ADD DISH ================= */}
      {isAddDishOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-base">Thêm món vào thực đơn ngày mai</h3>
              <button
                onClick={() => setIsAddDishOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddDish} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên món ăn</label>
                <input
                  type="text"
                  required
                  value={newDish.name}
                  onChange={(e) => setNewDish({ ...newDish, name: e.target.value })}
                  placeholder="VD: Cơm sườn nướng mật ong"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-bold text-slate-700">Phân loại / Danh mục</label>
                    <span className="text-[10px] text-slate-400">Chọn hoặc nhập</span>
                  </div>
                  <input
                    type="text"
                    list="add-dish-categories-list"
                    required
                    placeholder="VD: Cơm trưa, Bún / Phở, Món Chay, Canh..."
                    value={newDish.category}
                    onChange={(e) => setNewDish({ ...newDish, category: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                  <datalist id="add-dish-categories-list">
                    {menuCategories
                      .filter((c) => c !== 'all')
                      .map((c) => (
                        <option key={c} value={c} />
                      ))}
                  </datalist>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {menuCategories
                      .filter((c) => c !== 'all')
                      .slice(0, 6)
                      .map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewDish({ ...newDish, category: c })}
                          className={`text-[10px] px-2 py-0.5 rounded-md border transition cursor-pointer ${
                            newDish.category === c
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-bold'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Đơn giá (VNĐ)</label>
                  <input
                    type="number"
                    step="1000"
                    required
                    value={newDish.price}
                    onChange={(e) => setNewDish({ ...newDish, price: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Số lượng dự kiến nấu</label>
                <input
                  type="number"
                  required
                  value={newDish.preparedStock}
                  onChange={(e) => setNewDish({ ...newDish, preparedStock: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả món ăn</label>
                <textarea
                  rows={2}
                  value={newDish.description}
                  onChange={(e) => setNewDish({ ...newDish, description: e.target.value })}
                  placeholder="Thành phần dinh dưỡng, món xào hoặc canh đi kèm..."
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              {/* Image selection via Supabase Storage ImageUploader */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Hình ảnh món ăn (Tự động nén WebP & Lưu Supabase Storage)
                </label>
                <ImageUploader
                  itemId="temp"
                  currentImageUrl={newDish.imageUrl}
                  onUploaded={(url) => setNewDish({ ...newDish, imageUrl: url })}
                  onRemoved={() => setNewDish({ ...newDish, imageUrl: '' })}
                  category={newDish.category}
                  menu={menu}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddDishOpen(false)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isAddingDish}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm shadow-indigo-600/30 min-h-[44px] flex items-center justify-center gap-2 transition"
                >
                  {isAddingDish ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <span>Thêm món ngay</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: BULK MENU UPLOAD FROM EXCEL/CSV ================= */}
      <BulkMenuUploadModal
        isOpen={isBulkUploadOpen}
        onClose={() => setIsBulkUploadOpen(false)}
        currentUser={currentUser}
        siteId={selectedSiteCode}
        onSuccess={(count) => {
          setMsg({
            type: 'ok',
            text: `Đã nạp thành công ${count} món ăn vào Thực đơn cơ sở ${selectedSiteCode === 'g_group' ? 'Canteen G-Group' : 'Hùng Vương'} trên Supabase!`,
          });
          onRefresh();
        }}
      />

      {/* ================= MODAL: BULK USER UPLOAD FROM EXCEL/CSV ================= */}
      <BulkUserUploadModal
        isOpen={isBulkUserUploadOpen}
        onClose={() => setIsBulkUserUploadOpen(false)}
        currentUser={currentUser}
        existingUsers={users}
        siteId={selectedSiteCode}
        onSuccess={(res) => {
          setMsg({
            type: 'ok',
            text: `Tạo hàng loạt hoàn tất: Đã tạo ${res.createdCount} tài khoản mới${res.skippedCount > 0 ? `, bỏ qua ${res.skippedCount} email trùng` : ''}${res.failedCount > 0 ? `, ${res.failedCount} dòng lỗi` : ''}.`,
          });
          onRefresh();
        }}
      />

      {/* ================= MODAL: COPY MENU BETWEEN SITES ================= */}
      <CopyMenuModal
        isOpen={isCopyMenuOpen}
        onClose={() => setIsCopyMenuOpen(false)}
        currentUser={currentUser}
        currentSiteCode={selectedSiteCode}
        sitesList={sitesList}
        menu={menu}
        onSuccess={(count, sourceName, targetName) => {
          setMsg({
            type: 'ok',
            text: `Đã sao chép thành công ${count} món ăn từ "${sourceName}" sang "${targetName}"!`,
          });
          onRefresh();
        }}
      />

      {/* ================= MODAL: EDIT DISH ================= */}
      {editingDish && editDishForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Chỉnh sửa món ăn</h3>
                <p className="text-xs text-slate-500 mt-0.5">{editingDish.name}</p>
              </div>
              <button
                onClick={() => {
                  setEditingDish(null);
                  setEditDishForm(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditDish} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên món ăn</label>
                <input
                  type="text"
                  required
                  value={editDishForm.name}
                  onChange={(e) => setEditDishForm({ ...editDishForm, name: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-bold text-slate-700">Phân loại / Danh mục</label>
                    <span className="text-[10px] text-slate-400">Chọn hoặc nhập</span>
                  </div>
                  <input
                    type="text"
                    list="edit-dish-categories-list"
                    required
                    placeholder="VD: Cơm trưa, Bún / Phở, Món Chay, Canh..."
                    value={editDishForm.category}
                    onChange={(e) => setEditDishForm({ ...editDishForm, category: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                  <datalist id="edit-dish-categories-list">
                    {menuCategories
                      .filter((c) => c !== 'all')
                      .map((c) => (
                        <option key={c} value={c} />
                      ))}
                  </datalist>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {menuCategories
                      .filter((c) => c !== 'all')
                      .slice(0, 6)
                      .map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditDishForm({ ...editDishForm, category: c })}
                          className={`text-[10px] px-2 py-0.5 rounded-md border transition cursor-pointer ${
                            editDishForm.category === c
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-bold'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Đơn giá (VNĐ)</label>
                  <input
                    type="number"
                    step="1000"
                    required
                    value={editDishForm.price}
                    onChange={(e) =>
                      setEditDishForm({ ...editDishForm, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Suất dự kiến nấu</label>
                  <input
                    type="number"
                    required
                    value={editDishForm.preparedStock}
                    onChange={(e) =>
                      setEditDishForm({ ...editDishForm, preparedStock: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tồn kho hiện tại</label>
                  <input
                    type="number"
                    required
                    value={editDishForm.currentStock}
                    onChange={(e) =>
                      setEditDishForm({ ...editDishForm, currentStock: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả món ăn</label>
                <textarea
                  rows={2}
                  value={editDishForm.description}
                  onChange={(e) =>
                    setEditDishForm({ ...editDishForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              {/* Image selection via Supabase Storage ImageUploader */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Hình ảnh món ăn (Tự động nén WebP & Lưu Supabase Storage)
                </label>
                <ImageUploader
                  itemId={editingDish.id}
                  currentImageUrl={editDishForm.imageUrl}
                  onUploaded={(url) => setEditDishForm({ ...editDishForm, imageUrl: url })}
                  onRemoved={() => setEditDishForm({ ...editDishForm, imageUrl: '' })}
                  category={editDishForm.category}
                  menu={menu}
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="edit-dish-active"
                  checked={editDishForm.isActive}
                  onChange={(e) =>
                    setEditDishForm({ ...editDishForm, isActive: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500"
                />
                <label htmlFor="edit-dish-active" className="text-xs font-bold text-slate-700 cursor-pointer">
                  Kích hoạt hiển thị trên Thực đơn ngày mai
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingDish(null);
                    setEditDishForm(null);
                  }}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingDish}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm shadow-indigo-600/30 min-h-[44px] flex items-center justify-center gap-2 transition"
                >
                  {isSavingDish ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <span>Lưu thay đổi món ăn</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: ADJUST WALLET ================= */}
      {walletModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Điều chỉnh ví suất ăn</h3>
                <p className="text-xs text-slate-500 mt-0.5">{walletModalUser.name}</p>
              </div>
              <button
                onClick={() => setWalletModalUser(null)}
                className="text-slate-400 hover:text-slate-600 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateWallet} className="space-y-3">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
                <p className="text-[11px] text-slate-500 font-medium">Số dư hiện tại:</p>
                <p className="text-lg font-extrabold text-emerald-600">{formatVnd(walletModalUser.walletBalance)}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Số tiền thay đổi (+ nạp thêm, - trừ bớt)
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={walletAmountChange}
                  onChange={(e) => setWalletAmountChange(Number(e.target.value))}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Lý do điều chỉnh</label>
                <input
                  type="text"
                  required
                  value={walletNote}
                  onChange={(e) => setWalletNote(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <span className="text-slate-500 font-medium">Số dư sau chỉnh:</span>
                <span className="font-extrabold text-slate-900">
                  {formatVnd(Math.max(0, walletModalUser.walletBalance + walletAmountChange))}
                </span>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWalletModalUser(null)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingWallet}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer min-h-[44px] flex items-center justify-center gap-2 transition"
                >
                  {isUpdatingWallet ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Đang cập nhật...</span>
                    </>
                  ) : (
                    <span>Cập nhật ví</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: APPROVE USER & FUND INITIAL WALLET ================= */}
      {approvingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">Phê Duyệt Tài Khoản Cán Bộ</h3>
                  <p className="text-[11px] text-slate-500">Kích hoạt tài khoản & Cấp hạn mức ví</p>
                </div>
              </div>
              <button
                onClick={() => setApprovingUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* User overview info */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Cán bộ / Giáo viên:</span>
                <span className="font-bold text-slate-900">{approvingUser.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Email:</span>
                <span className="font-mono text-slate-700">{approvingUser.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bộ phận:</span>
                <span className="text-slate-700 font-semibold">{approvingUser.department || 'Nhà trường'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trạng thái hiện tại:</span>
                <span className="font-bold text-amber-600">⏳ Chờ duyệt kích hoạt</span>
              </div>
            </div>

            <form onSubmit={handleApproveUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Hạn mức cấp ví ban đầu (VNĐ) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={approvalWalletAmount}
                  onChange={(e) => setApprovalWalletAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-extrabold text-emerald-600 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />

                {/* Preset quick buttons */}
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {[500000, MONTHLY_WALLET_ALLOWANCE, 1500000, 2000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setApprovalWalletAmount(amt)}
                      className={`py-1.5 text-[10px] font-bold rounded-lg border transition cursor-pointer ${
                        approvalWalletAmount === amt
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {formatVnd(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ghi chú cấp ví & phê duyệt
                </label>
                <input
                  type="text"
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setApprovingUser(null)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isApproving}
                  className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-bold rounded-xl cursor-pointer shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 min-h-[44px]"
                >
                  {isApproving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Đang kích hoạt...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Duyệt & Cấp ví</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: VÔ HIỆU HÓA HOẶC MỞ LẠI TÀI KHOẢN CÁN BỘ ================= */}
      {disablingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                  disablingUser.willDisable
                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                    : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                }`}
              >
                {disablingUser.willDisable ? (
                  <Ban className="w-6 h-6" />
                ) : (
                  <Unlock className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {disablingUser.willDisable
                    ? 'Vô hiệu hóa tài khoản cán bộ?'
                    : 'Mở lại tài khoản cán bộ?'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {disablingUser.user.name} ({disablingUser.user.email})
                </p>
              </div>
            </div>

            <div
              className={`p-3.5 rounded-2xl text-xs space-y-2 ${
                disablingUser.willDisable
                  ? 'bg-rose-50 border border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              }`}
            >
              {disablingUser.willDisable ? (
                <>
                  <p className="font-bold">Khi vô hiệu hóa tài khoản này:</p>
                  <ul className="list-disc list-inside space-y-1 text-[11px] leading-relaxed">
                    <li>Cán bộ này sẽ <strong>không thể đăng nhập</strong> vào hệ thống.</li>
                    <li>Cán bộ này sẽ <strong>không thể đặt suất ăn</strong> (bị chặn tại giao diện và máy chủ).</li>
                    <li>Số dư ví hiện tại ({formatVnd(disablingUser.user.walletBalance)}) vẫn được bảo lưu an toàn.</li>
                    <li>Bạn có thể bấm <strong>"Mở lại"</strong> bất kỳ lúc nào để cán bộ hoạt động bình thường.</li>
                  </ul>
                </>
              ) : (
                <p className="leading-relaxed">
                  Tài khoản của cán bộ sẽ được <strong>kích hoạt lại trạng thái hoạt động bình thường</strong> ngay lập tức. Cán bộ có thể đăng nhập và đặt suất ăn bằng số dư ví ({formatVnd(disablingUser.user.walletBalance)}).
                </p>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDisablingUser(null)}
                disabled={isTogglingUserDisabled}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmToggleUserDisabled}
                disabled={isTogglingUserDisabled}
                className={`flex-1 py-3 rounded-xl text-white text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5 min-h-[44px] ${
                  disablingUser.willDisable
                    ? 'bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20'
                    : 'bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20'
                }`}
              >
                {isTogglingUserDisabled ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Đang cập nhật...</span>
                  </>
                ) : (
                  <span>
                    {disablingUser.willDisable
                      ? 'Xác nhận Vô hiệu hóa'
                      : 'Xác nhận Mở lại tài khoản'}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: LỊCH SỬ BIẾN ĐỘNG VÍ ================= */}
      {viewingTxUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[85vh]">
            {/* Header */}
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/20 text-purple-300 flex items-center justify-center border border-purple-400/30">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
                    Lịch sử ví: {viewingTxUser.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {viewingTxUser.email} · Số dư hiện tại: <strong className="text-emerald-400">{formatVnd(viewingTxUser.walletBalance)}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingTxUser(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content List */}
            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {isLoadingTx ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                  <span className="text-xs">Đang tải lịch sử ví...</span>
                </div>
              ) : userTransactions.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Chưa có giao dịch biến động ví nào được ghi nhận cho tài khoản này.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 text-[11px] font-bold">
                        <th className="py-2.5 px-3">Thời gian</th>
                        <th className="py-2.5 px-3">Loại giao dịch</th>
                        <th className="py-2.5 px-3 text-right">Biến động</th>
                        <th className="py-2.5 px-3 text-right">Số dư sau GD</th>
                        <th className="py-2.5 px-3">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {userTransactions.map((tx) => {
                        const isReset = tx.type === 'monthly_reset';
                        const isOrder = tx.type === 'order';
                        const isAllowance = tx.type === 'allowance';
                        const isRefund = tx.type === 'refund';

                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/80 transition">
                            <td className="py-3 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                              {new Date(tx.createdAt).toLocaleString('vi-VN')}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {isReset ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-300">
                                  <Sparkles className="w-3 h-3 text-purple-600" />
                                  Reset đầu tháng
                                </span>
                              ) : isOrder ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  Trừ tiền đặt món
                                </span>
                              ) : isAllowance ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Cấp hạn mức
                                </span>
                              ) : isRefund ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Hoàn tiền hủy đơn
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                  Điều chỉnh ví
                                </span>
                              )}
                            </td>
                            <td className={`py-3 px-3 text-right font-extrabold font-mono ${
                              tx.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}>
                              {tx.amount >= 0 ? `+${formatVnd(tx.amount)}` : formatVnd(tx.amount)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold font-mono text-slate-800">
                              {tx.balanceAfter !== undefined ? formatVnd(tx.balanceAfter) : '—'}
                            </td>
                            <td className="py-3 px-3 text-slate-600 text-[11px] max-w-[200px] truncate" title={tx.note}>
                              {tx.note || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingTxUser(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CREATE QR TOKEN ================= */}
      {isCreateQROpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-base">Tạo Mã QR Ngoại Lệ</h3>
              <button
                onClick={() => setIsCreateQROpen(false)}
                className="text-slate-400 hover:text-slate-600 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Số lượt đặt đơn hàng cho phép <span className="text-rose-500">*</span>
                </label>
                <p className="text-[11px] text-slate-500 mb-2 leading-relaxed">
                  Ví dụ: Cấp <strong>2 lượt đặt</strong> thì cán bộ có thể thực hiện <strong>2 đơn hàng</strong> khác nhau. Trong mỗi đơn hàng, cán bộ có thể chọn đặt <strong>nhiều suất ăn/món ăn tùy ý</strong>.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQrQuantity((prev) => Math.max(1, prev - 1))}
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={qrQuantity}
                    onChange={(e) => setQrQuantity(Math.max(1, Math.min(50, parseInt(e.target.value) || 1)))}
                    className="w-20 text-center py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setQrQuantity((prev) => Math.min(50, prev + 1))}
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition cursor-pointer"
                  >
                    +
                  </button>
                  <div className="flex gap-1 ml-auto">
                    {[1, 2, 3, 5, 10].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQrQuantity(q)}
                        className={`px-2 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                          qrQuantity === q
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {q} lượt
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Thời gian hiệu lực</label>
                <select
                  value={qrExpiryMins}
                  onChange={(e) => setQrExpiryMins(Number(e.target.value))}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                >
                  <option value={15}>15 phút</option>
                  <option value={30}>30 phút</option>
                  <option value={60}>60 phút (1 giờ)</option>
                  <option value={240}>4 giờ</option>
                  <option value={1440}>24 giờ</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú mục đích</label>
                <input
                  type="text"
                  value={qrNote}
                  onChange={(e) => setQrNote(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateQROpen(false)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Hủy
                </button>
                <button
                  onClick={handleCreateQR}
                  disabled={isCreatingQR}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer min-h-[44px] flex items-center justify-center gap-2 transition"
                >
                  {isCreatingQR ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Đang tạo...</span>
                    </>
                  ) : (
                    <span>Tạo Token ngay</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD USER (CÁN BỘ & ĐỒNG BỘ SUPABASE) ================= */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Thêm Cán Bộ / Thành Viên Mới
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Đồng bộ tức thì lên Supabase Auth & Bảng users
                </p>
              </div>
              <button
                onClick={() => setIsAddUserOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Họ và tên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: TS. Nguyễn Văn A"
                    value={newUserForm.name}
                    onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email đăng nhập <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="nguyenvana@school.edu.vn"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cơ sở trực thuộc
                  </label>
                  {isSuperAdmin ? (
                    <select
                      value={newUserForm.siteId || selectedSiteCode}
                      onChange={(e) => setNewUserForm({ ...newUserForm, siteId: e.target.value })}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                    >
                      <option value="hung_vuong">Đại học Hùng Vương</option>
                      <option value="g_group">Canteen G-Group</option>
                    </select>
                  ) : (
                    <div className="w-full px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold flex items-center gap-1.5 min-h-[38px]">
                      {userSiteCode === 'hung_vuong' ? <Building2 className="w-3.5 h-3.5 text-indigo-600" /> : <Store className="w-3.5 h-3.5 text-indigo-600" />}
                      <span>{userSiteCode === 'hung_vuong' ? 'Đại học Hùng Vương' : 'Canteen G-Group'}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu ban đầu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newUserForm.password}
                    onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Mặc định: Canteen@123456</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vai trò hệ thống
                  </label>
                  <select
                    value={newUserForm.role}
                    onChange={(e: any) =>
                      setNewUserForm({ ...newUserForm, role: e.target.value as UserRole })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  >
                    <option value="teacher">Giáo viên / Cán bộ nhân viên</option>
                    <option value="data_entry">Nhân viên Canteen / Nhập liệu</option>
                    <option value="admin">Quản trị viên (Admin)</option>
                    {isSuperAdmin && <option value="super_admin">Quản trị Cấp cao (Super Admin)</option>}
                    <option value="executive">Ban Giám Hiệu / Lãnh đạo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phòng ban / Khoa</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Tổ Chuyên Môn, Khoa CNTT..."
                    value={newUserForm.department}
                    onChange={(e) =>
                      setNewUserForm({ ...newUserForm, department: e.target.value })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phòng làm việc mặc định
                  </label>
                  <input
                    type="text"
                    placeholder="VD: P.204 Nhà A"
                    value={newUserForm.defaultRoom}
                    onChange={(e) =>
                      setNewUserForm({ ...newUserForm, defaultRoom: e.target.value })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    placeholder="0912345678"
                    value={newUserForm.phoneNumber}
                    onChange={(e) =>
                      setNewUserForm({ ...newUserForm, phoneNumber: e.target.value })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Số dư ví ban đầu (VNĐ)
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={newUserForm.walletBalance}
                    onChange={(e) =>
                      setNewUserForm({ ...newUserForm, walletBalance: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-emerald-600 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[44px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreatingUser}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm shadow-indigo-600/30 flex items-center justify-center gap-2 min-h-[44px]"
                >
                  {isCreatingUser ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>{isCreatingUser ? 'Đang tạo trên Supabase...' : 'Tạo thành viên ngay'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: XEM CHI TIẾT CÁN BỘ / NGƯỜI DÙNG ================= */}
      {viewingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center font-bold text-base">
                  {viewingUser.name ? viewingUser.name.charAt(0).toUpperCase() : 'U'}
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    {viewingUser.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {viewingUser.roleTitle || (
                      viewingUser.role === 'admin'
                        ? 'Quản trị viên'
                        : viewingUser.role === 'data_entry'
                        ? 'Nhân viên Căn tin / Nhập liệu'
                        : viewingUser.role === 'executive'
                        ? 'Ban Giám hiệu'
                        : 'Giáo viên / Cán bộ'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer rounded-xl hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Thông tin chi tiết */}
            <div className="space-y-3">
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>Email công vụ:</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-800">{viewingUser.email}</span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>Số điện thoại:</span>
                  </span>
                  <span className="font-mono font-bold text-indigo-700">
                    {viewingUser.phoneNumber || <span className="text-slate-400 font-normal">Chưa cập nhật</span>}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>Đơn vị / Phòng ban:</span>
                  </span>
                  <span className="font-semibold text-slate-800">{viewingUser.department || 'Nhà trường'}</span>
                </div>

                {viewingUser.defaultRoom && (
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>Phòng mặc định:</span>
                    </span>
                    <span className="font-semibold text-slate-800">{viewingUser.defaultRoom}</span>
                  </div>
                )}

                <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                    <span>Trạng thái tài khoản:</span>
                  </span>
                  <div>
                    {Boolean(viewingUser.isDisabled || (viewingUser.isActive === false && Number(viewingUser.walletBalance ?? 0) > 0)) ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                        <Ban className="w-3 h-3 text-rose-600" />
                        <span>Đã vô hiệu hóa</span>
                      </span>
                    ) : Boolean(!viewingUser.isDisabled && viewingUser.isActive === false && Number(viewingUser.walletBalance ?? 0) === 0) ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>Chờ duyệt & cấp ví</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Đang hoạt động</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 flex items-center gap-2">
                    <Wallet className="w-3.5 h-3.5 text-slate-400" />
                    <span>Số dư ví hiện tại:</span>
                  </span>
                  <span className="font-extrabold text-emerald-600 font-mono text-sm">
                    {formatVnd(viewingUser.walletBalance)}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 flex items-center gap-2">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                    <span>Hạn mức suất ăn / tháng:</span>
                  </span>
                  <span className="font-semibold text-slate-700 font-mono">
                    {formatVnd(viewingUser.monthlyAllowance)}
                  </span>
                </div>

                {viewingUser.createdAt && (
                  <div className="flex justify-between items-center py-1">
                    <span className="text-slate-500 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Ngày tạo tài khoản:</span>
                    </span>
                    <span className="text-slate-600 font-medium">
                      {new Date(viewingUser.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition min-h-[40px]"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POS Thermal Bill Modal (K80 / K58 Monospace) */}
      {printReceiptOrder &&
        (() => {
          const allTickets = getOrderTickets(printReceiptOrder, menu, true);
          const hasFood = allTickets.some((t) => t.ticketType === 'food');
          const hasDrink = allTickets.some((t) => t.ticketType === 'drink');

          // Nếu tắt tách bill thì 'all' mặc định chỉ hiển thị Bill Tổng (đơn phiếu)
          const effectiveTickets = printerConfig.splitBillsEnabled || previewTicketTab !== 'all'
            ? allTickets
            : [allTickets[0]];

          const displayedTickets =
            previewTicketTab === 'all'
              ? effectiveTickets
              : allTickets.filter((t) => t.ticketType === previewTicketTab);

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pos-modal-overlay">
              <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
                <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Printer className="w-5 h-5 text-indigo-400 flex-shrink-0" />
                    <div>
                      <span className="font-bold text-sm block">Hóa đơn nhiệt POS</span>
                      <span className="text-[10px] text-slate-400">
                        Khổ {receiptPaperSize === 'k58' ? 'K58 (58mm)' : 'K80 (80mm)'} ·{' '}
                        {printerConfig.splitBillsEnabled ? `${allTickets.length} Phiếu bếp` : '1 Bill Tổng duy nhất'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Paper size toggle */}
                    <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setReceiptPaperSize('k80')}
                        className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                          receiptPaperSize === 'k80'
                            ? 'bg-indigo-600 text-white font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        K80
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptPaperSize('k58')}
                        className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                          receiptPaperSize === 'k58'
                            ? 'bg-indigo-600 text-white font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        K58
                      </button>
                    </div>

                    {/* Auto-print toggle inside preview modal */}
                    <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
                      <button
                        type="button"
                        onClick={handleToggleAutoPrint}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          autoPrintConfig.enabled
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-700 hover:bg-slate-600 text-slate-300'
                        }`}
                        title="Bật/Tắt tự động in đơn mới"
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            autoPrintConfig.enabled ? 'bg-white animate-pulse' : 'bg-slate-400'
                          }`}
                        />
                        <span>Auto-in: {autoPrintConfig.enabled ? 'BẬT' : 'TẮT'}</span>
                      </button>
                    </div>

                    <button
                      onClick={() => setPrintReceiptOrder(null)}
                      className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Ticket Selection Tabs Bar */}
                <div className="bg-slate-800/90 px-4 py-2 border-b border-slate-700/80 flex items-center justify-between gap-2 overflow-x-auto">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[11px] text-slate-400 font-semibold mr-1">Xem phiếu:</span>
                    <button
                      type="button"
                      onClick={() => setPreviewTicketTab('all')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        previewTicketTab === 'all'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-700/70 text-slate-300 hover:text-white'
                      }`}
                    >
                      {printerConfig.splitBillsEnabled ? `Tất cả (${allTickets.length})` : 'Mặc định (1)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTicketTab('total')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        previewTicketTab === 'total'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-700/70 text-slate-300 hover:text-white'
                      }`}
                    >
                      Bill Tổng
                    </button>
                    {hasFood && (
                      <button
                        type="button"
                        onClick={() => setPreviewTicketTab('food')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          previewTicketTab === 'food'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'bg-slate-700/70 text-slate-300 hover:text-white'
                        }`}
                      >
                        Bếp Cơm
                      </button>
                    )}
                    {hasDrink && (
                      <button
                        type="button"
                        onClick={() => setPreviewTicketTab('drink')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          previewTicketTab === 'drink'
                            ? 'bg-cyan-600 text-white shadow-xs'
                            : 'bg-slate-700/70 text-slate-300 hover:text-white'
                        }`}
                      >
                        Bếp Nước
                      </button>
                    )}
                  </div>

                  {!printerConfig.splitBillsEnabled && (
                    <span className="text-[10px] text-amber-300 bg-amber-950/60 border border-amber-800/80 px-2 py-0.5 rounded-md whitespace-nowrap">
                      1 máy in
                    </span>
                  )}
                </div>

                <div className="p-4 sm:p-6 bg-slate-100/70 overflow-y-auto flex-1 space-y-6">
                  {(() => {
                    const orderOwner = users.find((u) => u.id === printReceiptOrder.userId);
                    const walletBalanceAfter = orderOwner?.walletBalance;
                    return displayedTickets.map((t, idx) => (
                      <div key={`${printReceiptOrder.id}-${t.ticketType}`} className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                            {t.ticketType === 'total' ? '📄 ' : t.ticketType === 'food' ? '🍲 ' : '🥤 '}
                            {t.ticketType === 'total' ? 'Bill Tổng Quầy' : t.ticketType === 'food' ? 'Phiếu Bếp Cơm' : 'Phiếu Bếp Nước'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePrintSpecificTicket(printReceiptOrder, t)}
                            disabled={isPrinting}
                            className="px-2.5 py-1 bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 rounded-lg text-[11px] font-bold shadow-2xs transition flex items-center gap-1 cursor-pointer"
                            title={`In riêng phiếu ${t.ticketType}`}
                          >
                            <Printer className="w-3 h-3 text-indigo-600" />
                            <span>In riêng phiếu này</span>
                          </button>
                        </div>
                        <PosReceiptTicket
                          order={printReceiptOrder}
                          ticket={t}
                          menu={menu}
                          paperSize={receiptPaperSize}
                          index={idx}
                          totalCount={displayedTickets.length}
                          isPrintMode={false}
                          isLast={idx === displayedTickets.length - 1}
                          isSingle={displayedTickets.length === 1}
                          walletBalanceAfter={walletBalanceAfter}
                        />
                      </div>
                    ));
                  })()}
                </div>

                <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
                  <button
                    onClick={() => setPrintReceiptOrder(null)}
                    className="px-4 py-2.5 text-slate-600 hover:text-slate-900 font-semibold text-xs rounded-xl hover:bg-slate-100 cursor-pointer min-h-[44px]"
                  >
                    Đóng
                  </button>

                  <div className="flex items-center gap-2">
                    {previewTicketTab !== 'all' && (
                      <button
                        onClick={() => handlePrintSingleReceipt(printReceiptOrder)}
                        disabled={isPrinting}
                        className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer min-h-[44px]"
                      >
                        <Printer className="w-4 h-4 text-slate-500" />
                        <span>In toàn bộ đơn</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        if (previewTicketTab === 'all') {
                          handlePrintSingleReceipt(printReceiptOrder);
                        } else if (displayedTickets.length > 0) {
                          handlePrintSpecificTicket(printReceiptOrder, displayedTickets[0]);
                        }
                      }}
                      disabled={isPrinting}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 flex items-center gap-2 cursor-pointer min-h-[44px]"
                    >
                      {isPrinting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Printer className="w-4 h-4" />
                      )}
                      <span>
                        {previewTicketTab === 'all'
                          ? `In Phiếu Nhiệt POS (${displayedTickets.length} Phiếu)`
                          : `In Phiếu: ${
                              previewTicketTab === 'total'
                                ? 'Bill Tổng'
                                : previewTicketTab === 'food'
                                ? 'Bếp Cơm'
                                : 'Bếp Nước'
                            }`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ================= MODAL: BATCH POS RECEIPTS PRINT ================= */}
      {batchPrintOrders &&
        batchPrintOrders.length > 0 &&
        (() => {
          const allTickets = displayedBatchOrders.flatMap((ord) =>
            getOrderTickets(ord, menu)
          );
          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pos-modal-overlay">
              <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
                <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Printer className="w-5 h-5 text-indigo-400 flex-shrink-0" />
                    <div>
                      <h4 className="font-bold text-sm">
                        In Hàng Loạt Hóa Đơn POS ({displayedBatchOrders.length}/{batchPrintOrders.length} đơn)
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Khổ {receiptPaperSize === 'k58' ? 'K58 (58mm)' : 'K80 (80mm)'} · Tổng {allTickets.length} Phiếu in
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Paper size toggle */}
                    <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setReceiptPaperSize('k80')}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          receiptPaperSize === 'k80'
                            ? 'bg-indigo-600 text-white font-bold shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        K80 (80mm)
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptPaperSize('k58')}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          receiptPaperSize === 'k58'
                            ? 'bg-indigo-600 text-white font-bold shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        K58 (58mm)
                      </button>
                    </div>

                    {/* Auto-print toggle inside batch modal */}
                    <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
                      <button
                        type="button"
                        onClick={handleToggleAutoPrint}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          autoPrintConfig.enabled
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-700 hover:bg-slate-600 text-slate-300'
                        }`}
                        title="Bật/Tắt tự động in đơn mới"
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            autoPrintConfig.enabled ? 'bg-white animate-pulse' : 'bg-slate-400'
                          }`}
                        />
                        <span>Auto-in: {autoPrintConfig.enabled ? 'BẬT' : 'TẮT'}</span>
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        setBatchPrintOrders(null);
                        setBatchTestCount(null);
                      }}
                      className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Chọn số lượng xuất in nhanh (2 đơn, 10 đơn, tất cả) */}
                {batchPrintOrders.length > 2 && (
                  <div className="px-4 py-2 bg-slate-800 border-t border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300 font-medium text-[11px]">
                      Số lượng xuất in:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBatchTestCount(2)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                          batchTestCount === 2
                            ? 'bg-indigo-500 text-white ring-2 ring-indigo-300'
                            : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                        }`}
                      >
                        2 đơn đầu
                      </button>
                      {batchPrintOrders.length >= 10 && (
                        <button
                          type="button"
                          onClick={() => setBatchTestCount(10)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                            batchTestCount === 10
                              ? 'bg-indigo-500 text-white ring-2 ring-indigo-300'
                              : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                          }`}
                        >
                          10 đơn đầu
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setBatchTestCount(null)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                          batchTestCount === null
                            ? 'bg-indigo-500 text-white ring-2 ring-indigo-300'
                            : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                        }`}
                      >
                        Tất cả ({batchPrintOrders.length} đơn)
                      </button>
                    </div>
                  </div>
                )}

                {/* Preview scroll container */}
                <div className="p-4 sm:p-6 bg-slate-100/80 overflow-y-auto flex-1 space-y-6">
                  {allTickets.map((t, idx) => {
                    const orderOwner = users.find((u) => u.id === t.order.userId);
                    const walletBalanceAfter = orderOwner?.walletBalance;
                    return (
                      <PosReceiptTicket
                        key={`${t.order.id}-${t.ticketType}-${idx}`}
                        order={t.order}
                        ticket={t}
                        menu={menu}
                        paperSize={receiptPaperSize}
                        index={idx}
                        totalCount={allTickets.length}
                        isPrintMode={false}
                        isLast={idx === allTickets.length - 1}
                        walletBalanceAfter={walletBalanceAfter}
                      />
                    );
                  })}
                </div>

                {/* Modal Footer */}
                <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-600">
                    <span>Xuất PDF/In: </span>
                    <strong className="text-indigo-700 font-bold font-mono">
                      {allTickets.length} trang
                    </strong>
                    <span className="text-slate-400"> ({displayedBatchOrders.length} đơn · mỗi trang 1 phiếu)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setBatchPrintOrders(null);
                        setBatchTestCount(null);
                      }}
                      className="px-4 py-2.5 text-slate-600 hover:text-slate-900 font-semibold text-xs rounded-xl hover:bg-slate-100 cursor-pointer min-h-[44px]"
                    >
                      Đóng
                    </button>
                    <button
                      onClick={() => handlePrintBatchReceipts(displayedBatchOrders)}
                      disabled={isPrinting}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 flex items-center gap-2 cursor-pointer min-h-[44px]"
                    >
                      {isPrinting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Printer className="w-4 h-4" />
                      )}
                      <span>In Tất Cả {allTickets.length} Phiếu POS</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ================= MODAL: CONSOLIDATED KITCHEN & BAR SUMMARY BILLS ================= */}
      {consolidatedPrintOrders && consolidatedSummary && (() => {
        const availableTickets: ConsolidatedSummaryTicket[] = [
          ...(consolidatedSummary.kitchenTicket ? [consolidatedSummary.kitchenTicket] : []),
          ...(consolidatedSummary.barTicket ? [consolidatedSummary.barTicket] : []),
        ];

        const renderPreviewCard = (ticket: ConsolidatedSummaryTicket | null, kind: 'kitchen' | 'bar') => {
          const isKitchen = kind === 'kitchen';
          return (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                  isKitchen
                    ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                    : 'bg-cyan-50/90 border-cyan-200 text-cyan-900'
                }`}
              >
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <span>{isKitchen ? '🍲' : '🥤'}</span>
                    <span>{isKitchen ? 'Bill Tổng Quầy Bếp (Món ăn)' : 'Bill Tổng Quầy Bar (Món nước)'}</span>
                  </h4>
                  {ticket && (
                    <p className="text-[11px] opacity-80 mt-0.5">
                      {ticket.items.length} loại · <strong>{ticket.totalQuantity} phần</strong> ({ticket.orderCount} đơn)
                    </p>
                  )}
                </div>
                {ticket && (
                  <button
                    type="button"
                    disabled={isPrinting}
                    onClick={() => handlePrintConsolidatedTickets([ticket], false)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs ${
                      isKitchen
                        ? 'bg-amber-600 hover:bg-amber-700 text-white'
                        : 'bg-cyan-600 hover:bg-cyan-700 text-white'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isKitchen ? 'In Bill Bếp' : 'In Bill Bar'}</span>
                  </button>
                )}
              </div>

              {!ticket ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Không có {isKitchen ? 'món ăn' : 'món nước'} nào trong các đơn đã chọn.
                </div>
              ) : (
                <div className="p-4 flex-1 space-y-2.5 bg-slate-50/40">
                  <div className="bg-white p-4 rounded-xl border border-dashed border-slate-300 font-sans text-slate-900 text-xs space-y-2">
                    <div className="text-center pb-2 border-b border-dashed border-slate-300">
                      <p className="font-extrabold text-sm uppercase">CƠM NGON SIBA</p>
                      <p
                        className={`inline-block mt-1 px-2 py-0.5 text-[11px] font-black uppercase border border-dashed rounded ${
                          isKitchen
                            ? 'text-amber-800 border-amber-500 bg-amber-50'
                            : 'text-cyan-800 border-cyan-500 bg-cyan-50'
                        }`}
                      >
                        {isKitchen ? 'BILL TỔNG QUẦY BẾP' : 'BILL TỔNG QUẦY BAR'}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Ngày: <strong>{ticket.dateRangeLabel}</strong> · Gộp {ticket.orderCount} đơn
                      </p>
                    </div>

                    <div className="flex justify-between text-[11px] text-slate-600 pb-1.5 border-b border-dashed border-slate-300">
                      <span>Tại quầy: <strong className="font-mono text-slate-900">{ticket.totalDineInQty}</strong></span>
                      <span>Giao phòng: <strong className="font-mono text-slate-900">{ticket.totalRoomDeliveryQty}</strong></span>
                    </div>

                    <div className="space-y-2">
                      {ticket.items.map((it, idx) => (
                        <div key={`${it.name}-${idx}`} className="pb-1.5 border-b border-dotted border-slate-200 last:border-b-0 last:pb-0">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-slate-900 leading-snug">
                              {idx + 1}. {it.name}
                            </span>
                            <span className="font-mono font-black text-sm text-slate-900 shrink-0">
                              x{it.quantity}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                            {it.dineInQty > 0 && <span>Quầy: {it.dineInQty}</span>}
                            {it.roomDeliveryQty > 0 && <span>· Giao phòng: {it.roomDeliveryQty}</span>}
                            {it.fromComboQty > 0 && (
                              <span className="px-1.5 py-0.2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded font-semibold">
                                Tách từ combo: {it.fromComboQty}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-300 flex items-center justify-between font-extrabold text-xs">
                      <span>{isKitchen ? 'TỔNG SUẤT BẾP:' : 'TỔNG MÓN BAR:'}</span>
                      <span className="font-mono text-sm">{ticket.totalQuantity} phần</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        };

        return (
          <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
              {/* Header */}
              <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
                    <UtensilsCrossed className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm">In Bill Tổng Gộp — Quầy Bếp &amp; Quầy Bar</h3>
                    <p className="text-[11px] text-slate-300">
                      Gộp {consolidatedSummary.totalOrdersIncluded} đơn hợp lệ
                      {consolidatedSummary.cancelledSkipped > 0
                        ? ` (đã bỏ qua ${consolidatedSummary.cancelledSkipped} đơn hủy)`
                        : ''}
                      {' · Tự động tách món Combo'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setReceiptPaperSize('k80')}
                      className={`px-2 py-1 rounded-md font-bold cursor-pointer transition ${
                        receiptPaperSize === 'k80' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      K80
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptPaperSize('k58')}
                      className={`px-2 py-1 rounded-md font-bold cursor-pointer transition ${
                        receiptPaperSize === 'k58' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      K58
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setConsolidatedPrintOrders(null)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Info banner */}
              <div className="px-5 py-2.5 bg-amber-50/70 border-b border-amber-100 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Hệ thống tự động tách các món Combo (VD: <strong>Bánh canh trộn + Trà dâu</strong>) để gộp riêng món ăn về <strong>Bill Quầy Bếp</strong> và đồ uống về <strong>Bill Quầy Bar</strong>.
                </span>
              </div>

              {/* 2-column Bill Preview */}
              <div className="p-4 sm:p-5 bg-slate-100/70 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
                {renderPreviewCard(consolidatedSummary.kitchenTicket, 'kitchen')}
                {renderPreviewCard(consolidatedSummary.barTicket, 'bar')}
              </div>

              {/* Footer */}
              <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  Tổng cộng: <strong className="text-slate-900">{availableTickets.length} phiếu tổng</strong> (mỗi quầy 1 bill riêng)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConsolidatedPrintOrders(null)}
                    className="px-4 py-2.5 text-slate-600 hover:text-slate-900 font-semibold text-xs rounded-xl hover:bg-slate-100 cursor-pointer min-h-[42px]"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    disabled={isPrinting || availableTickets.length === 0}
                    onClick={() => handlePrintConsolidatedTickets(availableTickets, true)}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-600/20 flex items-center gap-2 cursor-pointer min-h-[42px]"
                  >
                    {isPrinting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4" />
                    )}
                    <span>
                      {availableTickets.length === 2
                        ? 'In Cả 2 Bill Tổng (Bếp & Bar)'
                        : `In ${availableTickets.length} Bill Tổng`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= MODAL XÁC NHẬN IN THÀNH CÔNG ================= */}
      {printSuccessInfo && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setPrintSuccessInfo(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl p-6 sm:p-8 max-w-sm w-full text-center relative border border-emerald-100 transform transition-all animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPrintSuccessInfo(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-sm shadow-emerald-500/20">
              <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
            </div>

            <h3 className="text-xl font-black text-slate-900 mb-1.5">In thành công!</h3>
            <p className="text-sm font-medium text-slate-600 mb-5 leading-relaxed">
              {printSuccessInfo.message ||
                `Đã gửi in ${printSuccessInfo.printedCount} phiếu cho đơn ${printSuccessInfo.orderCode}`}
            </p>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setPrintSuccessInfo(null)}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition shadow-md shadow-emerald-600/20 cursor-pointer"
              >
                Đồng ý (tự đóng sau 2.5s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận từ chối đơn hàng khách lẻ */}
      {rejectingOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-rose-600">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center">
                  <Ban className="w-5 h-5 text-rose-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">Từ chối đơn hàng</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{rejectingOrder.orderCode}</p>
                </div>
              </div>
              <button
                onClick={() => setRejectingOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn đang từ chối đơn hàng của khách hàng <strong>{rejectingOrder.userName || 'Khách lẻ'}</strong> với tổng tiền <strong>{formatVnd(rejectingOrder.totalAmount)}</strong>. Màn hình khách sẽ lập tức được cập nhật thông báo từ chối.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Lý do từ chối đơn:</label>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Ví dụ: Chưa nhận được chuyển khoản / Hết món ăn..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500 min-h-[42px]"
                autoFocus
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingOrder(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer min-h-[42px] transition"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={handleRejectGuestPayment}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 min-h-[42px] shadow-sm shadow-rose-600/25 transition"
              >
                {isRejecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                <span>Xác nhận từ chối</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DEDICATED PRINT PORTAL CONTAINER ================= */}
      {/* Mounted directly to document.body, outside #root to completely bypass modal overflow & position constraints */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="pos-print-root" className={`pos-print-root pos-${receiptPaperSize}`}>
            <style>{`
              @media print {
                @page {
                  size: ${receiptPaperSize === 'k58' ? '58mm auto' : '80mm auto'} !important;
                  margin: 0 !important;
                }
              }
            `}</style>
            {printReceiptOrder &&
              (() => {
                const allPossible = getOrderTickets(printReceiptOrder, menu, true);
                const effectiveTickets = printerConfig.splitBillsEnabled || previewTicketTab !== 'all'
                  ? allPossible
                  : [allPossible[0]];
                const ticketsToPrint = fallbackSpecificTicket
                  ? [fallbackSpecificTicket]
                  : previewTicketTab === 'all'
                  ? effectiveTickets
                  : allPossible.filter((t) => t.ticketType === previewTicketTab);
                const orderOwner = users.find((u) => u.id === printReceiptOrder.userId);
                const walletBalanceAfter = orderOwner?.walletBalance;
                return ticketsToPrint.map((t, idx) => (
                  <PosReceiptTicket
                    key={`${printReceiptOrder.id}-${t.ticketType}`}
                    order={printReceiptOrder}
                    ticket={t}
                    menu={menu}
                    paperSize={receiptPaperSize}
                    index={idx}
                    totalCount={ticketsToPrint.length}
                    isPrintMode={true}
                    isSingle={true}
                    isLast={idx === ticketsToPrint.length - 1}
                    walletBalanceAfter={walletBalanceAfter}
                  />
                ));
              })()}
            {!printReceiptOrder &&
              displayedBatchOrders &&
              (() => {
                const allTickets = displayedBatchOrders.flatMap((ord) =>
                  getOrderTickets(ord, menu, printerConfig.splitBillsEnabled)
                );
                return allTickets.map((t, idx) => {
                  const orderOwner = users.find((u) => u.id === t.order.userId);
                  const walletBalanceAfter = orderOwner?.walletBalance;
                  return (
                    <PosReceiptTicket
                      key={`${t.order.id}-${t.ticketType}-${idx}`}
                      order={t.order}
                      ticket={t}
                      menu={menu}
                      paperSize={receiptPaperSize}
                      index={idx}
                      totalCount={allTickets.length}
                      isPrintMode={true}
                      isLast={idx === allTickets.length - 1}
                      walletBalanceAfter={walletBalanceAfter}
                    />
                  );
                });
              })()}
            {!printReceiptOrder &&
              (!displayedBatchOrders || displayedBatchOrders.length === 0) &&
              consolidatedFallbackTickets &&
              consolidatedFallbackTickets.length > 0 &&
              consolidatedFallbackTickets.map((ticket, tIdx) => (
                <div
                  key={`consolidated-${ticket.type}-${tIdx}`}
                  className={`pos-receipt-ticket ${receiptPaperSize === 'k58' ? 'pos-k58' : 'pos-k80'} ${
                    tIdx === consolidatedFallbackTickets.length - 1 ? 'is-last' : ''
                  }`}
                >
                  <div className="text-center pb-2 border-b border-dashed border-black space-y-1">
                    <h4 className="font-extrabold text-sm uppercase tracking-wider">
                      {ticket.title || 'CƠM NGON SIBA'}
                    </h4>
                    <p className="text-xs font-black uppercase border border-black py-0.5 px-2 inline-block">
                      {ticket.type === 'kitchen' ? 'BILL TỔNG QUẦY BẾP' : 'BILL TỔNG QUẦY BAR'}
                    </p>
                    <p className="text-[10px]">
                      {ticket.type === 'kitchen' ? '(MÓN CƠM · BÚN · PHỞ · MÓN ĂN)' : '(MÓN NƯỚC · TRÀ · GIẢI KHÁT)'}
                    </p>
                  </div>
                  <div className="py-2 border-b border-dashed border-black text-[11px] space-y-0.5">
                    <div className="flex justify-between">
                      <span>Ngày suất ăn:</span>
                      <strong className="font-mono">{ticket.dateRangeLabel}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Giờ in tổng:</span>
                      <span className="font-mono">
                        {new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}{' '}
                        {new Date().toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Số đơn gộp:</span>
                      <strong className="font-mono">{ticket.orderCount} đơn</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Tại quầy / Giao phòng:</span>
                      <strong className="font-mono">
                        {ticket.totalDineInQty} / {ticket.totalRoomDeliveryQty}
                      </strong>
                    </div>
                  </div>
                  <div className="py-2 space-y-1.5 text-[11px]">
                    {ticket.items.map((dish, idx) => (
                      <div key={`${dish.name}-${idx}`} className="pb-1 border-b border-dotted border-black">
                        <div className="flex justify-between gap-2">
                          <span className="font-bold">
                            {idx + 1}. {dish.name}
                          </span>
                          <strong className="font-mono text-xs shrink-0">x{dish.quantity}</strong>
                        </div>
                        <div className="text-[10px] flex flex-wrap gap-2">
                          {dish.dineInQty > 0 && <span>Quầy: {dish.dineInQty}</span>}
                          {dish.roomDeliveryQty > 0 && <span>Giao phòng: {dish.roomDeliveryQty}</span>}
                          {dish.fromComboQty > 0 && <span>(Tách combo: {dish.fromComboQty})</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-black flex justify-between text-xs font-extrabold">
                    <span>{ticket.type === 'kitchen' ? 'TỔNG SUẤT BẾP:' : 'TỔNG MÓN BAR:'}</span>
                    <strong className="font-mono">{ticket.totalQuantity} phần</strong>
                  </div>
                  <p className="text-center text-[10px] mt-2">--- HẾT BILL TỔNG ---</p>
                </div>
              ))}
            {!printReceiptOrder &&
              (!displayedBatchOrders || displayedBatchOrders.length === 0) &&
              (!consolidatedFallbackTickets || consolidatedFallbackTickets.length === 0) &&
              isPrintingKitchenSummary && (
                <div className={`pos-receipt-ticket ${receiptPaperSize === 'k58' ? 'pos-k58' : 'pos-k80'} is-last`}>
                  <div className="text-center pb-2 border-b border-dashed border-black space-y-1">
                    <h4 className="font-extrabold text-sm uppercase tracking-wider">CƠM NGON SIBA</h4>
                    <p className="text-xs font-extrabold uppercase">BẢNG TỔNG HỢP BẾP</p>
                    <p className="text-[10px]">
                      In lúc: {new Date().toLocaleTimeString('vi-VN')} - {new Date().toLocaleDateString('vi-VN')}
                    </p>
                  </div>
                  <div className="py-2 border-b border-dashed border-black text-[11px] space-y-0.5">
                    <div className="flex justify-between">
                      <span>Tổng loại món:</span>
                      <strong className="font-mono">{kitchenDishSummary.length} món</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Tổng số suất:</span>
                      <strong className="font-mono">
                        {kitchenDishSummary.reduce((s, d) => s + d.quantity, 0)} suất
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Tại Căn tin / Giao phòng:</span>
                      <strong className="font-mono">
                        {kitchenDishSummary.reduce((s, d) => s + d.dineInQty, 0)} /{' '}
                        {kitchenDishSummary.reduce((s, d) => s + d.roomDeliveryQty, 0)}
                      </strong>
                    </div>
                  </div>
                  <div className="py-2 space-y-1.5 text-[11px]">
                    {kitchenDishSummary.length === 0 ? (
                      <p className="text-center italic">Chưa có món cần nấu.</p>
                    ) : (
                      kitchenDishSummary.map((dish, idx) => (
                        <div key={dish.name || idx} className="pb-1 border-b border-dotted border-black">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold">
                              {idx + 1}. {dish.name}
                            </span>
                            <strong className="font-mono shrink-0">x{dish.quantity}</strong>
                          </div>
                          <div className="text-[10px] flex justify-between">
                            <span>Tại quầy: {dish.dineInQty}</span>
                            <span>Giao phòng: {dish.roomDeliveryQty}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
          </div>,
          document.body
        )}

      {/* ================= MODAL PHÓNG TO MÃ QR ADMIN & TẢI VỀ ================= */}
      {isAdminQrZoomOpen && (() => {
        const selectedDish = menu?.find((m) => m.id === selectedDishForQr);
        const previewNote = selectedDish
          ? `CT ${selectedDish.name.substring(0, 15)}`
          : 'CT ORD-TEST';

        const adminPreviewQrUrl =
          bankQrImageUrlForm.trim() && !bankQrImageUrlForm.includes('img.vietqr.io')
            ? bankQrImageUrlForm.trim()
            : buildVietQrUrl({
                bankName: bankNameForm,
                bankAccountNo: bankAccountNoForm,
                accountName: bankAccountNameForm,
                amount: testBillAmount,
                transferNote: previewNote,
              });

        const handleDownloadZoomQr = async () => {
          if (isAdminQrDownloading) return;
          setIsAdminQrDownloading(true);
          try {
            await downloadQrImage(
              adminPreviewQrUrl,
              `VietQR-${bankNameForm}-${testBillAmount}d`
            );
            setMsg({ type: 'ok', text: 'Đã tải ảnh mã VietQR về máy thành công!' });
          } finally {
            setTimeout(() => setIsAdminQrDownloading(false), 500);
          }
        };

        return (
          <div
            className="fixed inset-0 z-60 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150"
            onClick={() => setIsAdminQrZoomOpen(false)}
          >
            <div
              className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden p-6 space-y-4 text-center relative animate-in zoom-in-95"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
                  <QrCode className="w-4 h-4 text-teal-600" />
                  <span>Mã VietQR thanh toán {activeSite.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdminQrZoomOpen(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Đóng phóng to"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Ảnh QR to và rõ nét */}
              <div className="bg-white p-3 rounded-2xl border-2 border-teal-500 shadow-inner inline-block mx-auto">
                <img
                  src={adminPreviewQrUrl}
                  alt="VietQR thử nghiệm phóng to"
                  className="w-72 h-72 sm:w-80 sm:h-80 object-contain mx-auto rounded-lg"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://img.vietqr.io/image/ICB-${bankAccountNoForm.trim() || '01CN001452330060082'}-compact2.png?amount=${testBillAmount}&addInfo=${encodeURIComponent(previewNote)}&accountName=${encodeURIComponent(bankAccountNameForm.trim() || 'CANTEEN G-GROUP')}`;
                  }}
                />
              </div>

              {/* Thông tin số tiền & tài khoản */}
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs text-left">
                <div className="flex justify-between items-center pb-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Số tiền thiết lập:</span>
                  <span className="font-black text-base text-teal-700">{formatVnd(testBillAmount)}</span>
                </div>
                <div className="flex justify-between items-center pb-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Ngân hàng:</span>
                  <span className="font-bold text-slate-800">{bankNameForm || 'Chưa điền'}</span>
                </div>
                <div className="flex justify-between items-center pb-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Số tài khoản:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-900">{bankAccountNoForm || 'Chưa điền'}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(bankAccountNoForm);
                        setMsg({ type: 'ok', text: 'Đã sao chép số tài khoản!' });
                      }}
                      className="p-1 hover:bg-slate-200 rounded text-slate-500 cursor-pointer"
                      title="Sao chép STK"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex justify-between items-center bg-teal-50/80 -mx-1 px-2 py-1 rounded-lg border border-teal-200">
                  <span className="font-bold text-teal-900">Nội dung CK:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-black text-indigo-700">{previewNote}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(previewNote);
                        setMsg({ type: 'ok', text: 'Đã sao chép nội dung chuyển khoản!' });
                      }}
                      className="px-1.5 py-0.5 bg-indigo-600 text-white rounded text-[10px] font-bold hover:bg-indigo-700 cursor-pointer flex items-center gap-0.5"
                    >
                      <Copy className="w-2.5 h-2.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Nút tải về lớn */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadZoomQr}
                  disabled={isAdminQrDownloading}
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {isAdminQrDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Tải ảnh QR về máy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAdminQrZoomOpen(false)}
                  className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
