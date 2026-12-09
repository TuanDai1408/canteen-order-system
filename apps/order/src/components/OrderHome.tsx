import { useState, useMemo, useEffect, useRef } from 'react';
import {
  formatVnd,
  placeOrder,
  cancelOrder,
  parseItemsFromNote,
  getOrderDisplayItems,
  getQRTokens,
  getCachedQRTokens,
  getCachedOrders,
  subscribeGuestOrder,
  getVietQrBankCode,
  getSitePaymentQrUrl,
  downloadQrImage,
  fetchOrderWithItems,
  checkNeedsFirstLoginPasswordChange,
  dismissFirstLoginPasswordPrompt,
  changeUserPassword,
  updateMyProfile,
  fetchWalletTransactions,
  type WalletTransaction,
  type UserProfile,
  type MenuItem,
  type Order,
  type QRExceptionToken,
  type TimeGateStatus,
  type DeliveryMethod,
  type Site,
  type SiteCode,
  type PaymentMethod,
  type PaymentStatus,
  type OrderStatus,
} from '@canteen/shared';
import { BrandLogo } from './BrandLogo';
import { GuestPaymentModal } from './GuestPaymentModal';
import {
  UtensilsCrossed,
  ShoppingBag,
  Clock,
  Wallet,
  Building2,
  MapPin,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Sparkles,
  Search,
  Plus,
  Minus,
  Trash2,
  Copy,
  Check,
  QrCode,
  ArrowRight,
  X,
  ShieldAlert,
  Info,
  Loader2,
  RefreshCw,
  Banknote,
  CreditCard,
  UserCheck,
  Store,
  Download,
  ZoomIn,
  Maximize2,
  User,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
  Phone,
  Mail,
  History,
  Save,
} from 'lucide-react';

interface Props {
  currentUser: UserProfile;
  menu: MenuItem[];
  orders: Order[];
  timeStatus: TimeGateStatus;
  tokens?: QRExceptionToken[];
  error?: string | null;
  onRefresh: () => void;
  onLogout: () => void;
  onUserUpdate?: (u: UserProfile) => void;
  onSwitchToPortal?: () => void;
  isGuest?: boolean;
  activeSite?: Site;
  onExitGuest?: () => void;
  onSwitchSite?: (siteCode: SiteCode) => void;
}

export function OrderHome({
  currentUser,
  menu,
  orders,
  timeStatus,
  tokens = [],
  error: globalError,
  onRefresh,
  onLogout,
  onUserUpdate,
  onSwitchToPortal,
  isGuest = false,
  activeSite,
  onExitGuest,
  onSwitchSite,
}: Props) {
  const [tab, setTab] = useState<'menu' | 'orders' | 'account'>('menu');

  // Popup đổi mật khẩu lần đầu đăng nhập
  const [showFirstLoginPasswordModal, setShowFirstLoginPasswordModal] = useState(false);
  const [firstLoginNewPwd, setFirstLoginNewPwd] = useState('');
  const [firstLoginConfirmPwd, setFirstLoginConfirmPwd] = useState('');
  const [showFirstLoginPwd, setShowFirstLoginPwd] = useState(false);
  const [firstLoginPwdLoading, setFirstLoginPwdLoading] = useState(false);
  const [firstLoginPwdError, setFirstLoginPwdError] = useState<string | null>(null);

  // State cho tab Quản lý tài khoản cá nhân
  const [accountCurrPwd, setAccountCurrPwd] = useState('');
  const [accountNewPwd, setAccountNewPwd] = useState('');
  const [accountConfirmPwd, setAccountConfirmPwd] = useState('');
  const [showAccountPwd, setShowAccountPwd] = useState(false);
  const [accountPwdLoading, setAccountPwdLoading] = useState(false);
  const [accountPwdFeedback, setAccountPwdFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [profilePhone, setProfilePhone] = useState(currentUser.phoneNumber || '');
  const [profileDept, setProfileDept] = useState(currentUser.department || '');
  const [profileRoom, setProfileRoom] = useState(currentUser.defaultRoom || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [walletTxs, setWalletTxs] = useState<WalletTransaction[]>([]);
  const [isLoadingWalletTxs, setIsLoadingWalletTxs] = useState(false);

  // Đồng bộ form hồ sơ khi currentUser thay đổi
  useEffect(() => {
    setProfilePhone(currentUser.phoneNumber || '');
    setProfileDept(currentUser.department || '');
    setProfileRoom(currentUser.defaultRoom || '');
  }, [currentUser.id, currentUser.phoneNumber, currentUser.department, currentUser.defaultRoom]);

  // Kiểm tra hiển thị popup đổi mật khẩu lần đầu đăng nhập
  useEffect(() => {
    if (isGuest || !currentUser?.id) return;
    let active = true;
    checkNeedsFirstLoginPasswordChange(currentUser.id)
      .then((needs) => {
        if (active && needs) {
          setShowFirstLoginPasswordModal(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isGuest, currentUser?.id]);

  // Tải lịch sử biến động ví khi mở tab Tài khoản cá nhân
  useEffect(() => {
    if (isGuest || tab !== 'account' || !currentUser?.id) return;
    setIsLoadingWalletTxs(true);
    fetchWalletTransactions(currentUser.id)
      .then((txs) => setWalletTxs(txs || []))
      .catch(() => setWalletTxs([]))
      .finally(() => setIsLoadingWalletTxs(false));
  }, [isGuest, tab, currentUser?.id]);

  const handleFirstLoginPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFirstLoginPwdError(null);
    if (firstLoginNewPwd.trim().length < 6) {
      setFirstLoginPwdError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (firstLoginNewPwd !== firstLoginConfirmPwd) {
      setFirstLoginPwdError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setFirstLoginPwdLoading(true);
    try {
      await changeUserPassword(firstLoginNewPwd);
      setShowFirstLoginPasswordModal(false);
      setFirstLoginNewPwd('');
      setFirstLoginConfirmPwd('');
      setMessage({
        type: 'ok',
        text: 'Đã đổi mật khẩu mới thành công! Tài khoản của bạn đã được bảo mật.',
      });
    } catch (err: any) {
      setFirstLoginPwdError(err?.message || 'Không thể đổi mật khẩu lúc này.');
    } finally {
      setFirstLoginPwdLoading(false);
    }
  };

  const handleAccountPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountPwdFeedback(null);
    if (!accountCurrPwd.trim()) {
      setAccountPwdFeedback({ type: 'err', text: 'Vui lòng nhập mật khẩu hiện tại.' });
      return;
    }
    if (accountNewPwd.trim().length < 6) {
      setAccountPwdFeedback({ type: 'err', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (accountNewPwd !== accountConfirmPwd) {
      setAccountPwdFeedback({ type: 'err', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setAccountPwdLoading(true);
    try {
      await changeUserPassword(accountNewPwd, accountCurrPwd);
      setAccountCurrPwd('');
      setAccountNewPwd('');
      setAccountConfirmPwd('');
      setAccountPwdFeedback({ type: 'ok', text: 'Đổi mật khẩu thành công!' });
    } catch (err: any) {
      setAccountPwdFeedback({ type: 'err', text: err?.message || 'Đổi mật khẩu thất bại.' });
    } finally {
      setAccountPwdLoading(false);
    }
  };

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    setIsSavingProfile(true);
    try {
      const updated = await updateMyProfile(currentUser.id, {
        phoneNumber: profilePhone,
        department: profileDept,
        defaultRoom: profileRoom,
      });
      onUserUpdate?.(updated);
      if (profileRoom.trim()) setRoomNumber(profileRoom.trim());
      setProfileFeedback({ type: 'ok', text: 'Đã lưu cập nhật thông tin cá nhân!' });
    } catch (err: any) {
      setProfileFeedback({ type: 'err', text: err?.message || 'Không thể cập nhật thông tin.' });
    } finally {
      setIsSavingProfile(false);
    }
  };
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isCategoryWrap, setIsCategoryWrap] = useState(false);
  const categoryScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollCategory = (direction: 'left' | 'right') => {
    if (categoryScrollRef.current) {
      const scrollAmount = direction === 'left' ? -240 : 240;
      categoryScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('dine_in');
  const [roomNumber, setRoomNumber] = useState(currentUser.defaultRoom || '');
  const [pickupTime, setPickupTime] = useState('11:30');
  const [isCustomTimeMode, setIsCustomTimeMode] = useState(false);
  const [orderNote, setOrderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [exceptionToken, setExceptionToken] = useState('');
  const [showExceptionField, setShowExceptionField] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Guest order states
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestPaymentMethod, setGuestPaymentMethod] = useState<PaymentMethod>('cash');
  const [guestWaitingOrder, setGuestWaitingOrder] = useState<{
    id: string;
    orderCode: string;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    guestName?: string;
    guestPhone?: string;
    pickupTime?: string;
    site?: Site;
  } | null>(null);
  const [guestPaymentStatus, setGuestPaymentStatus] = useState<PaymentStatus>('pending');
  const [guestWaitingOrderStatus, setGuestWaitingOrderStatus] = useState<OrderStatus>('confirmed');
  const [guestRejectReason, setGuestRejectReason] = useState<string | undefined>(undefined);
  const [isGuestPaymentModalOpen, setIsGuestPaymentModalOpen] = useState(false);
  const [isCartQrZoomOpen, setIsCartQrZoomOpen] = useState(false);
  const [isCartQrDownloading, setIsCartQrDownloading] = useState(false);

  // Ticker cập nhật mỗi giây để đồng hồ đếm ngược 5 phút hủy món chạy chính xác
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Lắng nghe trạng thái đơn hàng thời gian thực khi đang mở màn hình chờ thanh toán
  useEffect(() => {
    if (!isGuestPaymentModalOpen || !guestWaitingOrder || guestPaymentStatus !== 'pending') return;

    const targetId = guestWaitingOrder.id || guestWaitingOrder.orderCode;

    const handlePaymentEvent = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const orderId = detail?.orderId || detail?.id || detail?.orderCode || detail?.order_code;
      if (orderId && targetId && (orderId === targetId || orderId === guestWaitingOrder.id || orderId === guestWaitingOrder.orderCode)) {
        if (e.type === 'canteen_payment_confirmed' || detail?.paymentStatus === 'paid' || detail?.payment_status === 'paid') {
          setGuestPaymentStatus('paid');
          onRefresh();
        } else if (e.type === 'canteen_payment_rejected' || detail?.paymentStatus === 'rejected' || detail?.payment_status === 'rejected' || detail?.status === 'cancelled') {
          setGuestPaymentStatus('rejected');
          setGuestRejectReason(detail?.cancelReason || detail?.reason || 'Nhân viên đã từ chối đơn hàng');
          onRefresh();
        } else if (detail?.status) {
          setGuestWaitingOrderStatus(detail.status);
          onRefresh();
        }
      }
    };

    window.addEventListener('canteen_payment_confirmed', handlePaymentEvent);
    window.addEventListener('canteen_payment_rejected', handlePaymentEvent);
    window.addEventListener('canteen_order_updated', handlePaymentEvent);
    window.addEventListener('canteen_order_cancelled', handlePaymentEvent);

    // Fallback chậm an toàn (30 giây) phòng trường hợp đứt mạng WebSocket tạm thời
    const fallbackTimer = setInterval(async () => {
      try {
        const latestOrder = await fetchOrderWithItems(targetId, 1, 0);
        if (latestOrder) {
          if (latestOrder.paymentStatus === 'paid') {
            setGuestPaymentStatus('paid');
            onRefresh();
          } else if (latestOrder.paymentStatus === 'rejected' || latestOrder.status === 'cancelled') {
            setGuestPaymentStatus('rejected');
            setGuestRejectReason(latestOrder.cancelReason || 'Nhân viên đã từ chối đơn hàng');
            onRefresh();
          }
        }
      } catch (e) {
        console.warn('[OrderHome status check note]:', e);
      }
    }, 30_000);

    return () => {
      window.removeEventListener('canteen_payment_confirmed', handlePaymentEvent);
      window.removeEventListener('canteen_payment_rejected', handlePaymentEvent);
      window.removeEventListener('canteen_order_updated', handlePaymentEvent);
      window.removeEventListener('canteen_order_cancelled', handlePaymentEvent);
      clearInterval(fallbackTimer);
    };
  }, [isGuestPaymentModalOpen, guestWaitingOrder, guestPaymentStatus, onRefresh]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  // Categories list extracted from menu
  const categories = useMemo(() => {
    const set = new Set<string>();
    menu.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return ['all', ...Array.from(set)];
  }, [menu]);

  // Filtered menu
  const filteredMenu = useMemo(() => {
    return menu.filter((item) => {
      const matchCat = selectedCategory === 'all' || item.category === selectedCategory;
      const matchSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [menu, selectedCategory, searchQuery]);

  // Cart calculation
  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([_, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = menu.find((m) => m.id === id);
        return { item: item!, qty };
      })
      .filter((i) => i.item !== undefined);
  }, [cart, menu]);

  const totalItemsCount = cartItems.reduce((acc, curr) => acc + curr.qty, 0);
  const [feedbackModal, setFeedbackModal] = useState<{
    title: string;
    message: string;
    type: 'error' | 'success' | 'warning';
  } | null>(null);

  const cartSubtotal = cartItems.reduce((s, { item, qty }) => s + item.price * qty, 0);
  const remainingWallet = currentUser.walletBalance - cartSubtotal;
  const isBalanceSufficient = remainingWallet >= 0;

  // Real-time verification of exception QR token & quota
  const tokenValidation = useMemo(() => {
    const raw = exceptionToken.trim().toUpperCase();
    if (!raw) return null;
    const allTokens = tokens && tokens.length > 0 ? tokens : getCachedQRTokens();
    const found = allTokens.find((t) => t.token.trim().toUpperCase() === raw);
    if (!found) {
      return {
        status: 'unknown' as const,
        text: 'Mã QR ngoại lệ (sẽ được đối chiếu và xác thực trên hệ thống khi đặt)',
      };
    }
    if (found.isDisabled) {
      return {
        status: 'invalid' as const,
        text: `Mã QR ngoại lệ "${raw}" đã bị Quản trị viên vô hiệu hóa. Không thể sử dụng để đặt món.`,
      };
    }
    const isExpired = new Date(found.expiresAt).getTime() < Date.now();
    const allowedQty = Number(found.quantity) || 1;
    const allOrders = getCachedOrders();
    const tokenOrders = allOrders.filter(
      (o) =>
        (o.exceptionTokenUsed && o.exceptionTokenUsed.toUpperCase() === raw) ||
        ((o as any).used_qr_token && String((o as any).used_qr_token).toUpperCase() === raw)
    );
    // Mỗi đơn hàng = 1 lượt đặt
    const usedOrdersCount = Math.max(tokenOrders.length, Number(found.usedCount || 0));

    if (found.isUsed || usedOrdersCount >= allowedQty) {
      return {
        status: 'invalid' as const,
        text: `Mã QR ngoại lệ "${raw}" đã hết số lượt đặt cho phép (đã dùng ${usedOrdersCount}/${allowedQty} lượt đặt).`,
      };
    }
    if (isExpired) {
      return {
        status: 'invalid' as const,
        text: `Mã QR ngoại lệ "${raw}" đã hết hạn lúc ${new Date(found.expiresAt).toLocaleTimeString('vi-VN')}.`,
      };
    }
    const remaining = Math.max(0, allowedQty - usedOrdersCount);
    return {
      status: 'valid' as const,
      remaining,
      allowed: allowedQty,
      text: `Mã hợp lệ: Cấp ${allowedQty} lượt đặt (Còn lại: ${remaining} lượt). Bạn có thể chọn đặt nhiều món/suất ăn tùy ý trong đơn hàng này.`,
    };
  }, [exceptionToken, tokens, orders]);

  // Tự động kiểm tra trực tiếp cơ sở dữ liệu Supabase khi người dùng nhập mã QR mới
  useEffect(() => {
    const raw = exceptionToken.trim().toUpperCase();
    if (!raw) return;
    const allTokens = tokens && tokens.length > 0 ? tokens : getCachedQRTokens();
    const found = allTokens.find((t) => t.token.trim().toUpperCase() === raw);
    if (!found) {
      const site = activeSite?.code || currentUser?.siteId || 'hung_vuong';
      getQRTokens(site).catch(() => {});
    }
  }, [exceptionToken, tokens, activeSite?.code, currentUser?.siteId]);

  const addToCart = (id: string) => {
    const item = menu.find((m) => m.id === id);
    if (!item) return;
    const currentQty = cart[id] || 0;
    const remainingStock = Math.max(0, item.currentStock - currentQty);

    if (remainingStock <= 0) {
      setFeedbackModal({
        title: 'Hết suất khả dụng',
        message: `Món "${item.name}" chỉ còn ${item.currentStock} suất trong kho và bạn đã thêm toàn bộ vào khay chọn.`,
        type: 'warning',
      });
      return;
    }
    setCart((prev) => ({ ...prev, [id]: currentQty + 1 }));
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => {
      const current = prev[id] || 0;
      if (current <= 1) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: current - 1 };
    });
  };

  const clearCart = () => {
    setCart({});
    setIsCartOpen(false);
  };

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) {
      setFeedbackModal({
        title: 'Giỏ hàng đang trống',
        message: 'Vui lòng chọn ít nhất một món ăn trước khi xác nhận đặt đơn.',
        type: 'warning',
      });
      return;
    }

    if (deliveryMethod === 'room_delivery' && !roomNumber.trim()) {
      setFeedbackModal({
        title: 'Thiếu thông tin nhận hàng',
        message: 'Vui lòng điền số phòng nhận suất ăn (Ví dụ: P.302, Phòng GV Toán...) để Căn tin chuyển đến tận nơi.',
        type: 'warning',
      });
      return;
    }

    if (isGuest) {
      // Chỉ bắt buộc nhập tên và số điện thoại khi chọn "Giao tận phòng"
      if (deliveryMethod === 'room_delivery') {
        if (!guestName.trim()) {
          setFeedbackModal({
            title: 'Thiếu thông tin khách hàng',
            message: 'Khi chọn giao tận phòng, vui lòng nhập Họ và tên để nhân viên Căn tin giao đúng người nhận.',
            type: 'warning',
          });
          return;
        }
        if (!guestPhone.trim()) {
          setFeedbackModal({
            title: 'Thiếu số điện thoại',
            message: 'Khi chọn giao tận phòng, vui lòng nhập số điện thoại để nhân viên liên hệ khi giao suất ăn.',
            type: 'warning',
          });
          return;
        }
      }
    } else {
      if (!timeStatus.isOpen && !exceptionToken.trim()) {
        setFeedbackModal({
          title: 'Cổng đặt món đã đóng',
          message: `${timeStatus.message}.\n\nNếu bạn có nhu cầu đặt suất ăn bổ sung ngoài giờ quy định, vui lòng nhập "Mã QR Ngoại Lệ" do Quản lý Căn tin cấp.`,
          type: 'warning',
        });
        setShowExceptionField(true);
        return;
      }

      if (tokenValidation && tokenValidation.status === 'invalid') {
        setFeedbackModal({
          title: 'Mã QR ngoại lệ không hợp lệ',
          message: tokenValidation.text,
          type: 'error',
        });
        return;
      }

      const isUserDisabled = Boolean(
        currentUser.isDisabled || (currentUser.isActive === false && Number(currentUser.walletBalance ?? 0) > 0)
      );
      if (isUserDisabled) {
        setFeedbackModal({
          title: 'Tài khoản đã bị vô hiệu hóa',
          message: 'Tài khoản của bạn đã bị vô hiệu hóa bởi Quản trị viên. Bạn không thể thực hiện đặt suất ăn. Vui lòng liên hệ Ban Quản lý Căn tin để được hỗ trợ mở lại.',
          type: 'error',
        });
        return;
      }

      if (currentUser.walletBalance < cartSubtotal) {
        setFeedbackModal({
          title: 'Số dư ví không đủ',
          message: `Tổng tiền đơn hàng là ${formatVnd(cartSubtotal)}, nhưng số dư ví của bạn hiện chỉ còn ${formatVnd(currentUser.walletBalance)}. Vui lòng liên hệ Quản lý Căn tin để được cấp thêm hạn mức ví.`,
          type: 'error',
        });
        return;
      }
    }

    const effectivePickupTime =
      deliveryMethod === 'room_delivery'
        ? (pickupTime === '11:30' ? '11:30' : '12:00')
        : pickupTime;

    // Kết hợp giờ dùng bữa mong muốn và ghi chú dặn dò để admin và bill POS in đầy đủ
    const finalNote = [
      effectivePickupTime ? `Giờ dùng bữa: ${effectivePickupTime}` : '',
      orderNote.trim(),
    ].filter(Boolean).join(' | ');

    setSubmitting(true);
    setMessage(null);
    try {
      const result = await placeOrder({
        items: cartItems.map(({ item, qty }) => ({
          menuItemId: item.id,
          quantity: qty,
          name: item.name,
          price: item.price,
          imageUrl: item.imageUrl,
        })),
        deliveryMethod,
        roomNumber: deliveryMethod === 'room_delivery' ? roomNumber.trim() : undefined,
        pickupTime: effectivePickupTime,
        note: finalNote || undefined,
        isExceptionOrder: !isGuest && !timeStatus.isOpen && Boolean(exceptionToken.trim()),
        exceptionToken: !isGuest ? exceptionToken.trim() || undefined : undefined,
        // Multi-site & Guest:
        isGuest,
        siteId: activeSite?.code || (isGuest ? 'g_group' : (currentUser?.siteId || 'hung_vuong')),
        guestName: isGuest
          ? guestName.trim() || (deliveryMethod === 'dine_in' ? 'Khách ăn tại Canteen' : 'Khách vãng lai')
          : undefined,
        guestPhone: isGuest ? guestPhone.trim() || undefined : undefined,
        paymentMethod: isGuest ? guestPaymentMethod : 'wallet',
      });

      if (!result.success) {
        setFeedbackModal({
          title: 'Đặt món không thành công',
          message: result.error || 'Hệ thống không thể xử lý đơn đặt món của bạn lúc này. Vui lòng thử lại.',
          type: 'error',
        });
        await onRefresh();
      } else {
        if (isGuest) {
          const guestOrderObj = {
            id: result.order_id || 'ORD-GUEST',
            orderCode: result.order_code || 'ORD-GUEST',
            totalAmount: result.total_amount || cartSubtotal,
            paymentMethod: guestPaymentMethod,
            guestName: guestName.trim() || (deliveryMethod === 'dine_in' ? 'Khách ăn tại Canteen' : 'Khách vãng lai'),
            guestPhone: guestPhone.trim() || (deliveryMethod === 'dine_in' ? 'Tại quầy' : ''),
            pickupTime: effectivePickupTime,
            site: activeSite,
          };
          setGuestWaitingOrder(guestOrderObj);
          setGuestPaymentStatus('pending');
          setGuestRejectReason(undefined);
          setIsGuestPaymentModalOpen(true);

          // Lắng nghe Realtime & Polling xác nhận từ Portal theo order id / code
          const unsub = subscribeGuestOrder(
            { orderId: result.order_id, orderCode: result.order_code },
            (update) => {
              if (update.paymentStatus === 'paid') {
                setGuestPaymentStatus('paid');
              } else if (update.paymentStatus === 'rejected' || update.status === 'cancelled') {
                setGuestPaymentStatus('rejected');
                setGuestRejectReason(update.order?.cancelReason || 'Nhân viên đã từ chối đơn hàng');
              }
              if (update.status) {
                setGuestWaitingOrderStatus(update.status);
              }
              onRefresh();
            }
          );
          setTimeout(() => unsub(), 30 * 60 * 1000);

          setCart({});
          setIsCartOpen(false);
          setOrderNote('');
          await onRefresh();
        } else {
          if (result.new_balance !== undefined) {
            currentUser.walletBalance = result.new_balance;
            onUserUpdate?.({ ...currentUser, walletBalance: result.new_balance });
          }
          setFeedbackModal({
            title: 'Đặt món thành công! 🎉',
            message: `Mã đơn hàng: ${result.order_code}\nTổng thanh toán: ${formatVnd(result.total_amount || cartSubtotal)}\nThời gian nhận: ${effectivePickupTime}${orderNote.trim() ? `\nGhi chú: ${orderNote.trim()}` : ''}`,
            type: 'success',
          });
          setCart({});
          setIsCartOpen(false);
          setOrderNote('');
          setExceptionToken('');
          setShowExceptionField(false);
          await onRefresh();
          setTab('orders');
        }
      }
    } catch (e: any) {
      setFeedbackModal({
        title: 'Lỗi kết nối khi gửi đơn',
        message: e.message || 'Không thể kết nối đến máy chủ Căn tin. Vui lòng kiểm tra mạng và thử lại.',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (targetOrder) {
      if (targetOrder.status === 'preparing') {
        setFeedbackModal({
          title: 'Không thể hủy đơn',
          message:
            'Món ăn của bạn đã được chuyển xuống Bếp và đang được chế biến. Không thể hủy đơn ở giai đoạn này. Vui lòng liên hệ trực tiếp Canteen nếu cần hỗ trợ.',
          type: 'warning',
        });
        setCancellingOrderId(null);
        await onRefresh();
        return;
      }

      const orderCreatedTime = new Date(targetOrder.createdAt).getTime();
      const elapsed = Date.now() - orderCreatedTime;
      // Nếu quá 5 phút (cho phép 10 giây độ trễ mạng)
      if (elapsed > 5 * 60 * 1000 + 10000) {
        setFeedbackModal({
          title: 'Hết thời hạn hủy món',
          message:
            'Thời gian cho phép hủy món (5 phút sau khi đặt) đã hết. Suất ăn hiện đã được chuyển tới Bếp để chuẩn bị.',
          type: 'warning',
        });
        setCancellingOrderId(null);
        await onRefresh();
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = await cancelOrder(orderId, 'Hủy bởi người dùng');
      if (result.success) {
        if (result.new_balance !== undefined) {
          currentUser.walletBalance = result.new_balance;
          onUserUpdate?.({ ...currentUser, walletBalance: result.new_balance });
        }
        setFeedbackModal({
          title: 'Hủy đơn thành công',
          message: `Đơn hàng đã được hủy thành công! ${result.refund_amount ? `Đã hoàn trả ${formatVnd(result.refund_amount)} vào ví suất ăn.` : 'Tiền đã được hoàn lại ví.'}`,
          type: 'success',
        });
        await onRefresh();
      } else {
        setFeedbackModal({
          title: 'Không thể hủy đơn',
          message: result.error || 'Đơn hàng không thể hủy vào thời điểm này.',
          type: 'error',
        });
        await onRefresh();
      }
    } catch (err: any) {
      setFeedbackModal({
        title: 'Lỗi khi hủy đơn',
        message: err.message || 'Lỗi kết nối khi gửi yêu cầu hủy đơn.',
        type: 'error',
      });
      await onRefresh();
    } finally {
      setSubmitting(false);
      setCancellingOrderId(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const sortedOrders = useMemo(() => {
    return [...orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [orders]);

  const activeOrdersCount = sortedOrders.filter((o) => o.status !== 'cancelled').length;

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col font-sans text-slate-800 pb-28 sm:pb-24">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200/90 text-slate-800 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-2.5 min-h-[64px] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="py-0.5">
              <BrandLogo height={36} showText={true} />
            </div>
            <div className="hidden sm:block border-l border-slate-200 pl-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Sync
                </span>
                {isGuest && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                    {activeSite?.name || 'Canteen G-Group'}
                  </span>
                )}
              </div>
              <p className="text-sm sm:text-base text-slate-900 font-extrabold mt-0.5 leading-tight">
                {isGuest ? 'Khách hàng vãng lai' : currentUser.name}
                {!isGuest && (
                  <span className="text-xs font-medium text-slate-500 ml-1.5">
                    · {currentUser.department || 'Cán bộ'}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {isGuest && onExitGuest && (
              <button
                onClick={onExitGuest}
                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Đăng nhập tài khoản cán bộ Hùng Vương"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Đăng nhập Cán bộ</span>
              </button>
            )}

            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition cursor-pointer"
              title="Làm mới thực đơn và ví tiền"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-teal-600' : ''}`} />
            </button>

            {onSwitchToPortal && ['admin', 'data_entry', 'executive'].includes(currentUser.role) && (
              <button
                onClick={onSwitchToPortal}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                title="Chuyển sang Quản trị & Bếp Căn tin"
              >
                <Building2 className="w-3.5 h-3.5 text-teal-600" />
                <span className="hidden md:inline">Portal Quản trị</span>
              </button>
            )}

            {!isGuest ? (
              <button
                onClick={onLogout}
                className="p-2 text-slate-500 hover:text-red-600 rounded-xl hover:bg-red-50 transition cursor-pointer"
                title="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              onExitGuest && (
                <button
                  onClick={onExitGuest}
                  className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition cursor-pointer sm:hidden"
                  title="Đổi phương thức truy cập"
                >
                  <UserCheck className="w-4 h-4 text-indigo-600" />
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 pt-5 flex-1">
        {/* User Hero & Balance Card */}
        <div className="bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 rounded-3xl p-5 sm:p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden mb-6">
          <div className="absolute right-0 bottom-0 translate-x-8 translate-y-8 w-64 h-64 bg-teal-500/10 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-5 items-center">
            {/* Left: User Welcome */}
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-400 uppercase tracking-wider mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isGuest ? `Khách lẻ · ${activeSite?.name || 'Canteen G-Group'}` : 'Hồ sơ Cán bộ · Đặt suất trưa'}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2 leading-tight">
                {isGuest ? 'Xin chào, Quý Khách!' : currentUser.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
                {isGuest ? (
                  <>
                    <span>Cơ sở: <strong>{activeSite?.name || 'Canteen G-Group'}</strong></span>
                    <span>•</span>
                    <span>Đặt món trực tiếp không cần đăng nhập</span>
                  </>
                ) : (
                  <>
                    <span>{currentUser.roleTitle || 'Giáo viên'}</span>
                    <span>•</span>
                    <span>{currentUser.department}</span>
                    {currentUser.defaultRoom && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 bg-white/10 px-2 py-0.5 rounded-md text-xs">
                          <MapPin className="w-3 h-3 text-teal-300" />
                          Phòng: {currentUser.defaultRoom}
                        </span>
                      </>
                    )}
                  </>
                )}
              </p>

              {/* Timegate Status Banner */}
              <div className="mt-3.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700/80 text-xs">
                <span className="relative flex h-2 w-2">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isGuest || timeStatus.isOpen ? 'bg-emerald-400' : 'bg-red-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isGuest || timeStatus.isOpen ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                  />
                </span>
                <span className={isGuest || timeStatus.isOpen ? 'text-emerald-300 font-medium' : 'text-rose-300 font-medium'}>
                  {isGuest ? 'Đang mở phục vụ khách lẻ (Không giới hạn khung giờ)' : timeStatus.isOpen ? 'Đang mở nhận đơn ngày mai' : 'Đã đóng cổng nhận đơn thường'}
                </span>
                {!isGuest && (
                  <span className="text-slate-400 hidden sm:inline">· Hạn chót: {timeStatus.closesAt || '16:00'} hôm nay</span>
                )}
              </div>
            </div>

            {/* Right: Wallet Balance Display OR Guest Payment Info */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-white/10 flex flex-col justify-between">
              {isGuest ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-teal-400" />
                      Hình thức thanh toán
                    </span>
                    <span className="text-[10px] bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded-full font-bold">
                      Linh hoạt
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-white tracking-tight">
                    Tiền mặt / VietQR
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Chọn món xong thanh toán tại quầy hoặc quét mã QR ngân hàng tiện lợi.
                  </p>
                  {onExitGuest && (
                    <button
                      onClick={onExitGuest}
                      className="mt-1 w-full py-1.5 px-2 bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-bold rounded-lg transition text-center cursor-pointer"
                    >
                      Đăng nhập Cán bộ Hùng Vương →
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-teal-400" />
                      Số dư ví suất ăn
                    </span>
                    <button
                      onClick={onRefresh}
                      className="text-[11px] text-teal-300 hover:text-teal-200 underline cursor-pointer"
                    >
                      Làm mới
                    </button>
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-white tracking-tight">
                    {formatVnd(currentUser.walletBalance)}
                  </div>
                  <div className="mt-2 pt-2 border-t border-white/10 flex justify-between text-[11px] text-slate-400">
                    <span>Hạn mức tháng:</span>
                    <span className="text-slate-200 font-medium">{formatVnd(currentUser.monthlyAllowance)}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Global Notifications */}
        {globalError && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-700 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-500" />
            <span>{globalError}</span>
          </div>
        )}

        {message && (
          <div
            className={`mb-4 p-4 rounded-2xl text-sm border flex items-center justify-between gap-3 shadow-sm ${
              message.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {message.type === 'ok' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
            <button
              onClick={() => setMessage(null)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Tabs — Responsive: 3 cột đều nhau trên Mobile, hàng ngang đầy đủ trên Tablet/Desktop */}
        <div
          className={`grid ${
            isGuest ? 'grid-cols-2' : 'grid-cols-3'
          } gap-1.5 p-1 bg-slate-100/90 rounded-2xl border border-slate-200/80 mb-5 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:p-0 sm:bg-transparent sm:border-0 sm:border-b sm:border-slate-200 sm:rounded-none sm:pb-3`}
        >
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 sm:px-4 sm:py-2.5 rounded-xl font-semibold text-[11px] sm:text-sm leading-tight transition cursor-pointer ${
              tab === 'menu'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'bg-white sm:bg-white text-slate-600 hover:bg-slate-50 sm:hover:bg-slate-100 sm:border sm:border-slate-200'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4 shrink-0" />
              <span
                className={`sm:hidden absolute -top-1.5 -right-3.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${
                  tab === 'menu' ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {menu.length}
              </span>
            </div>
            <span className="sm:hidden truncate max-w-full">Thực đơn</span>
            <span className="hidden sm:inline">Thực đơn ngày mai</span>
            <span
              className={`hidden sm:inline-flex text-xs px-2 py-0.5 rounded-full ${
                tab === 'menu' ? 'bg-teal-800 text-teal-100' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {menu.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('orders');
              handleManualRefresh();
            }}
            className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 sm:px-4 sm:py-2.5 rounded-xl font-semibold text-[11px] sm:text-sm leading-tight transition cursor-pointer ${
              tab === 'orders'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'bg-white sm:bg-white text-slate-600 hover:bg-slate-50 sm:hover:bg-slate-100 sm:border sm:border-slate-200'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              {activeOrdersCount > 0 && (
                <span
                  className={`sm:hidden absolute -top-1.5 -right-3.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${
                    tab === 'orders' ? 'bg-teal-900 text-teal-100' : 'bg-teal-600 text-white'
                  }`}
                >
                  {activeOrdersCount}
                </span>
              )}
            </div>
            <span className="sm:hidden truncate max-w-full">Lịch sử</span>
            <span className="hidden sm:inline">Lịch sử đặt món</span>
            {activeOrdersCount > 0 && (
              <span
                className={`hidden sm:inline-flex text-xs px-2 py-0.5 rounded-full ${
                  tab === 'orders' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800 font-bold'
                }`}
              >
                {activeOrdersCount}
              </span>
            )}
          </button>

          {!isGuest && (
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 sm:px-4 sm:py-2.5 rounded-xl font-semibold text-[11px] sm:text-sm leading-tight transition cursor-pointer ${
                tab === 'account'
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'bg-white sm:bg-white text-slate-600 hover:bg-slate-50 sm:hover:bg-slate-100 sm:border sm:border-slate-200'
              }`}
            >
              <User className="w-4 h-4 shrink-0" />
              <span className="sm:hidden truncate max-w-full">Tài khoản</span>
              <span className="hidden sm:inline">Tài khoản cá nhân</span>
            </button>
          )}
        </div>

        {/* ================= TAB 1: MENU ================= */}
        {tab === 'menu' && (
          <div className="space-y-5">
            {/* Search & Category Filter Toolbar */}
            <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                {/* Category Pills Container */}
                <div className="flex-1 min-w-0 flex items-center gap-1.5 relative">
                  {/* Left Scroll Arrow for PC */}
                  {!isCategoryWrap && (
                    <button
                      type="button"
                      onClick={() => scrollCategory('left')}
                      className="hidden sm:flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0 items-center justify-center border border-slate-200 shadow-2xs"
                      title="Cuộn danh mục sang trái"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}

                  {/* Scrollable / Wrappable Category List */}
                  <div
                    ref={categoryScrollRef}
                    onWheel={(e) => {
                      if (!isCategoryWrap && e.deltaY !== 0 && !e.shiftKey) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                    className={`flex-1 min-w-0 flex items-center gap-1.5 transition-all ${
                      isCategoryWrap
                        ? 'flex-wrap py-1'
                        : 'overflow-x-auto py-1 scroll-smooth'
                    }`}
                    style={{
                      scrollbarWidth: 'thin',
                    }}
                  >
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                          selectedCategory === cat
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 border border-slate-200'
                        }`}
                      >
                        {cat === 'all' ? 'Tất cả món' : cat}
                      </button>
                    ))}
                  </div>

                  {/* Right Scroll Arrow for PC */}
                  {!isCategoryWrap && (
                    <button
                      type="button"
                      onClick={() => scrollCategory('right')}
                      className="hidden sm:flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0 items-center justify-center border border-slate-200 shadow-2xs"
                      title="Cuộn danh mục sang phải"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}

                  {/* Toggle Wrap on PC if categories are plentiful */}
                  {categories.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setIsCategoryWrap((prev) => !prev)}
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition cursor-pointer shrink-0 ml-1 shadow-2xs"
                      title={isCategoryWrap ? 'Chuyển sang dạng cuộn 1 dòng' : 'Mở rộng tất cả danh mục'}
                    >
                      {isCategoryWrap ? 'Thu gọn' : `Tất cả (${categories.length})`}
                    </button>
                  )}
                </div>

                {/* Search input */}
                <div className="relative w-full sm:w-64 sm:shrink-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Tìm món ăn, cơm, bún..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 shadow-2xs transition"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Menu List */}
            {filteredMenu.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-sm">
                <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3 text-slate-400">
                  <UtensilsCrossed className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-slate-700">
                  {menu.length === 0 ? 'Chưa có món ăn trong thực đơn Căn tin' : 'Không tìm thấy món ăn phù hợp'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  {menu.length === 0
                    ? 'Dữ liệu thực đơn được kết nối trực tiếp từ Supabase Cloud. Quản trị viên vui lòng thêm món tại Portal Quản Lý để mở bán.'
                    : 'Vui lòng thử chọn danh mục khác hoặc xóa bộ lọc tìm kiếm.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                {filteredMenu.map((item) => {
                  const qtyInCart = cart[item.id] || 0;
                  const effectiveStock = Math.max(0, item.currentStock - qtyInCart);
                  const isSoldOut = effectiveStock <= 0;
                  const isLowStock = effectiveStock > 0 && effectiveStock <= 5;

                  return (
                    <div
                      key={item.id}
                      className={`bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between ${
                        item.currentStock <= 0 ? 'opacity-70 bg-slate-50/80' : ''
                      }`}
                    >
                      <div>
                        {/* Food Image */}
                        <div className="w-full h-28 sm:h-36 bg-slate-100 relative overflow-hidden">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400 bg-slate-100">
                              <UtensilsCrossed className="w-8 h-8" />
                            </div>
                          )}
                          {item.category && (
                            <span className="absolute top-1.5 left-1.5 text-[9px] sm:text-[10px] font-semibold bg-slate-900/80 text-white px-1.5 sm:px-2 py-0.5 rounded-md backdrop-blur-xs">
                              {item.category}
                            </span>
                          )}
                          <div className="absolute bottom-1.5 right-1.5">
                            {isSoldOut ? (
                              <span className="text-[9px] sm:text-[10px] font-bold text-red-600 bg-white/95 px-1.5 py-0.5 rounded shadow-xs">
                                {item.currentStock <= 0 ? 'Hết suất' : 'Hết khả dụng'}
                              </span>
                            ) : isLowStock ? (
                              <span className="text-[9px] sm:text-[10px] font-bold text-amber-700 bg-white/95 px-1.5 py-0.5 rounded shadow-xs">
                                Còn {effectiveStock} {qtyInCart > 0 ? `(chọn ${qtyInCart})` : ''}
                              </span>
                            ) : (
                              <span className="text-[9px] sm:text-[10px] font-semibold text-emerald-700 bg-white/95 px-1.5 py-0.5 rounded shadow-xs">
                                Còn {effectiveStock} {qtyInCart > 0 ? `(chọn ${qtyInCart})` : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Food Info */}
                        <div className="p-2.5 sm:p-3.5">
                          <h3 className="font-bold text-slate-800 text-xs sm:text-sm leading-snug line-clamp-2 min-h-[32px] sm:min-h-[38px]">
                            {item.name}
                          </h3>
                          <p className="text-[10px] sm:text-xs text-slate-500 mt-1 line-clamp-1 sm:line-clamp-2 leading-relaxed">
                            {item.description || 'Suất ăn dinh dưỡng tiêu chuẩn chuẩn bị bởi Căn tin.'}
                          </p>

                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-xs sm:text-sm md:text-base font-extrabold text-teal-700 font-mono">
                              {formatVnd(item.price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Card Footer Action */}
                      <div className="px-2.5 sm:px-3.5 py-2 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-1">
                        <span className="text-[10px] sm:text-xs text-slate-500 truncate">
                          {qtyInCart > 0 ? (
                            <span className="text-teal-700 font-semibold font-mono">
                              x{qtyInCart}
                            </span>
                          ) : (
                            <span className="text-slate-400">Chọn</span>
                          )}
                        </span>

                        <div className="flex items-center gap-1 sm:gap-1.5">
                          {qtyInCart > 0 && (
                            <>
                              <button
                                onClick={() => removeFromCart(item.id)}
                                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shadow-xs transition cursor-pointer active:scale-95"
                                aria-label="Giảm số lượng"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-5 text-center font-bold text-slate-800 text-xs font-mono">
                                {qtyInCart}
                              </span>
                            </>
                          )}
                          <button
                            onClick={() => addToCart(item.id)}
                            disabled={isSoldOut || effectiveStock <= 0}
                            className={`h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg sm:rounded-xl font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer shadow-xs ${
                              isSoldOut || effectiveStock <= 0
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-teal-700 hover:bg-teal-800 text-white shadow-teal-700/20 active:scale-95'
                            }`}
                            aria-label="Thêm vào khay"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span className="text-[10px] sm:text-xs">{qtyInCart === 0 ? 'Thêm' : ''}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: MY ORDERS ================= */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-1">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Lịch sử đặt suất ăn</h3>
                <p className="text-[11px] text-slate-500">Được đồng bộ trực tiếp từ Căn tin Supabase</p>
              </div>
              <button
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Đang đồng bộ...' : 'Làm mới'}</span>
              </button>
            </div>
            {sortedOrders.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-sm">
                <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3 text-slate-400">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-slate-700">Bạn chưa có đơn đặt suất ăn nào</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Hãy quay lại tab "Thực đơn ngày mai" để chọn món ngon cho bữa trưa của bạn.
                </p>
                <button
                  onClick={() => setTab('menu')}
                  className="mt-4 px-5 py-2.5 bg-teal-600 text-white text-xs font-semibold rounded-xl hover:bg-teal-700 transition cursor-pointer"
                >
                  Xem thực đơn ngay
                </button>
              </div>
            ) : (
              sortedOrders.map((o) => {
                const isCancelled = o.status === 'cancelled';
                const isCompleted = o.status === 'completed';
                const isPreparing = o.status === 'preparing';
                const isConfirmed = o.status === 'confirmed';
                const orderItems = getOrderDisplayItems(o, menu);

                return (
                  <div
                    key={o.id}
                    className={`bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4 transition ${
                      isCancelled ? 'opacity-60 bg-slate-50/80' : ''
                    }`}
                  >
                    {/* Order Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-800">
                            {o.orderCode}
                          </span>
                          <button
                            onClick={() => copyToClipboard(o.orderCode)}
                            className="text-slate-400 hover:text-slate-600 p-1"
                            title="Sao chép mã đơn"
                          >
                            {copiedCode === o.orderCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Đặt lúc: {new Date(o.createdAt).toLocaleString('vi-VN')} · Nhận suất:{' '}
                          <strong className="text-slate-700">{o.pickupTime}</strong>
                        </p>
                      </div>

                      {/* Status Badge */}
                      {o.paymentStatus === 'pending' ? (
                        <button
                          onClick={() => {
                            setGuestWaitingOrder({
                              id: o.id,
                              orderCode: o.orderCode,
                              totalAmount: o.totalAmount,
                              paymentMethod: o.paymentMethod || 'cash',
                              guestName: o.guestName,
                              guestPhone: o.guestPhone,
                              pickupTime: o.pickupTime,
                              site: activeSite,
                            });
                            setGuestPaymentStatus('pending');
                            setIsGuestPaymentModalOpen(true);
                          }}
                          className="text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 animate-pulse cursor-pointer shadow-2xs"
                          title="Bấm để xem thông tin thanh toán & quét mã QR"
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                          <span>Chờ thanh toán ({o.paymentMethod === 'bank_transfer' ? 'Chuyển khoản' : 'Tiền mặt'})</span>
                        </button>
                      ) : (
                        <span
                          className={`text-xs px-3 py-1 rounded-full font-semibold flex items-center gap-1.5 ${
                            isCancelled
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : isCompleted
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isPreparing
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-teal-50 text-teal-700 border border-teal-200'
                          }`}
                        >
                          {isCancelled && <XCircle className="w-3.5 h-3.5" />}
                          {isCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {isPreparing && <Clock className="w-3.5 h-3.5 animate-spin" />}
                          {isConfirmed && <Check className="w-3.5 h-3.5" />}
                          <span>
                            {isCancelled
                              ? 'Đã hủy'
                              : isCompleted
                                ? 'Đã hoàn thành'
                                : isPreparing
                                  ? 'Bếp đang nấu'
                                  : 'Đã xác nhận'}
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Delivery Mode Info */}
                    <div className="bg-slate-50 rounded-2xl p-3 flex items-center justify-between text-xs text-slate-600 border border-slate-100">
                      <div className="flex items-center gap-2">
                        {o.deliveryMethod === 'room_delivery' ? (
                          <>
                            <Building2 className="w-4 h-4 text-teal-600" />
                            <span>
                              Giao tận phòng: <strong>{o.roomNumber || 'Theo phòng khoa'}</strong>
                            </span>
                          </>
                        ) : (
                          <>
                            <UtensilsCrossed className="w-4 h-4 text-emerald-600" />
                            <span>Nhận và dùng bữa tại Canteen</span>
                          </>
                        )}
                      </div>
                      <span className="text-slate-400">Giờ ăn: {o.pickupTime}</span>
                    </div>

                    {/* Order Items — Chữ to rõ để nhân viên dễ đối chiếu */}
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      {orderItems && orderItems.length > 0 ? (
                        orderItems.map((it, idx) => (
                          <div key={idx} className="flex items-start justify-between gap-2 text-sm sm:text-base text-slate-900">
                            <span className="flex items-start gap-2 font-bold leading-snug">
                              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 font-mono font-black text-sm shrink-0">
                                {it.quantity}×
                              </span>
                              <span>{it.name || 'Suất ăn Căn tin'}</span>
                            </span>
                            <span className="font-mono font-bold text-xs sm:text-sm text-slate-700 shrink-0 pt-0.5">
                              {formatVnd((it.price || 0) * (it.quantity || 1))}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="flex justify-between text-xs text-slate-700">
                          <span>
                            <strong className="text-slate-900">1×</strong> Suất ăn Căn tin
                          </span>
                          <span className="font-medium">{formatVnd(o.totalAmount)}</span>
                        </div>
                      )}
                    </div>

                    {/* Order Total & Cancel Action */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                      <div>
                        <span className="text-xs text-slate-500">Tổng thanh toán: </span>
                        <span className="text-sm font-bold text-teal-700">
                          {formatVnd(o.totalAmount)}
                        </span>
                      </div>

                      {isConfirmed && (() => {
                        const orderCreatedTime = new Date(o.createdAt).getTime();
                        const elapsedMs = nowMs - orderCreatedTime;
                        const CANCEL_LIMIT_MS = 5 * 60 * 1000; // 5 phút
                        const remainingMs = Math.max(0, CANCEL_LIMIT_MS - elapsedMs);
                        const canCancel = remainingMs > 0;
                        const remainingSec = Math.floor(remainingMs / 1000);
                        const mins = Math.floor(remainingSec / 60);
                        const secs = remainingSec % 60;
                        const countdownStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

                        if (canCancel) {
                          return (
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-xl shadow-2xs">
                                <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                                <span>Hủy trong <strong className="font-mono text-amber-900">{countdownStr}</strong></span>
                              </div>

                              <button
                                onClick={() => setCancellingOrderId(o.id)}
                                className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl border border-red-200 transition cursor-pointer shrink-0"
                              >
                                Hủy đơn & hoàn tiền
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 bg-slate-100/90 border border-slate-200/60 px-2.5 py-1 rounded-xl">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>Hết hạn hủy (quá 5 phút)</span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================= TAB 3: TÀI KHOẢN CÁ NHÂN ================= */}
        {tab === 'account' && !isGuest && (() => {
          const walletRemaining = Number(currentUser.walletBalance || 0);
          const walletAllowance = Number(currentUser.monthlyAllowance || 0);
          const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled');
          const totalOrdersSpent = nonCancelledOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
          const walletUsed =
            walletAllowance > 0
              ? Math.max(0, walletAllowance - walletRemaining)
              : totalOrdersSpent;
          const usedPercent =
            walletAllowance > 0
              ? Math.min(100, Math.round((walletUsed / walletAllowance) * 100))
              : 0;

          return (
            <div className="space-y-5">
              {/* 1. Tổng quan Ví suất ăn */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Ví Suất Ăn Cá Nhân
                      </h3>
                      <p className="text-xs text-slate-500">
                        Theo dõi số dư hiện tại, chi tiêu trong tháng và lịch sử giao dịch ví
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span>Cập nhật số dư</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-100">
                      Số dư ví còn lại
                    </p>
                    <p className="text-2xl font-black font-mono mt-1">{formatVnd(walletRemaining)}</p>
                    <p className="text-[11px] text-teal-100 mt-1">Sẵn sàng dùng để đặt món</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                      Số tiền đã sử dụng
                    </p>
                    <p className="text-2xl font-black font-mono text-amber-900 mt-1">
                      {formatVnd(walletUsed)}
                    </p>
                    <p className="text-[11px] text-amber-700 mt-1">
                      {nonCancelledOrders.length} đơn hợp lệ (tổng đơn: {formatVnd(totalOrdersSpent)})
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Hạn mức ví tháng
                    </p>
                    <p className="text-2xl font-black font-mono text-slate-900 mt-1">
                      {formatVnd(walletAllowance)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Đã dùng {usedPercent}% hạn mức tháng
                    </p>
                  </div>
                </div>

                {walletAllowance > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>Tỷ lệ sử dụng hạn mức ví</span>
                      <span className="font-mono">{usedPercent}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className={`h-full transition-all duration-300 ${
                          usedPercent >= 90
                            ? 'bg-rose-500'
                            : usedPercent >= 70
                            ? 'bg-amber-500'
                            : 'bg-teal-600'
                        }`}
                        style={{ width: `${usedPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Thông tin cá nhân + Đổi mật khẩu */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Hồ sơ cá nhân */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white font-black text-lg flex items-center justify-center shrink-0">
                      {(currentUser.name || 'U').trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900 truncate">
                        {currentUser.name}
                      </h4>
                      <p className="text-xs text-slate-500 flex items-center gap-1 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{currentUser.email}</span>
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {currentUser.roleTitle || 'Cán bộ / Giáo viên'} · Đang hoạt động
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleSaveMyProfile} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Số điện thoại
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          value={profilePhone}
                          onChange={(e) => setProfilePhone(e.target.value)}
                          placeholder="VD: 0912345678"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phòng ban / Đơn vị
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={profileDept}
                          onChange={(e) => setProfileDept(e.target.value)}
                          placeholder="VD: Tổ Toán - Tin"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phòng nhận suất ăn mặc định
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={profileRoom}
                          onChange={(e) => setProfileRoom(e.target.value)}
                          placeholder="VD: P.302"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    {profileFeedback && (
                      <div
                        className={`p-2.5 rounded-xl text-xs font-medium ${
                          profileFeedback.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {profileFeedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      {isSavingProfile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>Lưu thông tin cá nhân</span>
                    </button>
                  </form>
                </div>

                {/* Đổi mật khẩu */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Đổi Mật Khẩu</h4>
                        <p className="text-[11px] text-slate-500">
                          Nên sử dụng mật khẩu mạnh từ 6 ký tự trở lên
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAccountPwd((v) => !v)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                      title={showAccountPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showAccountPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <form onSubmit={handleAccountPasswordSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mật khẩu hiện tại
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showAccountPwd ? 'text' : 'password'}
                          value={accountCurrPwd}
                          onChange={(e) => setAccountCurrPwd(e.target.value)}
                          placeholder="Nhập mật khẩu đang sử dụng"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mật khẩu mới
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showAccountPwd ? 'text' : 'password'}
                          value={accountNewPwd}
                          onChange={(e) => setAccountNewPwd(e.target.value)}
                          placeholder="Tối thiểu 6 ký tự"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Xác nhận mật khẩu mới
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showAccountPwd ? 'text' : 'password'}
                          value={accountConfirmPwd}
                          onChange={(e) => setAccountConfirmPwd(e.target.value)}
                          placeholder="Nhập lại mật khẩu mới"
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    {accountPwdFeedback && (
                      <div
                        className={`p-2.5 rounded-xl text-xs font-medium ${
                          accountPwdFeedback.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {accountPwdFeedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={accountPwdLoading}
                      className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition shadow-sm shadow-indigo-600/20"
                    >
                      {accountPwdLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      <span>Cập nhật mật khẩu mới</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* 3. Lịch sử đặt món gần đây & Biến động ví */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Lịch sử đặt món gần đây */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-teal-600" />
                      <span>Đơn đặt gần đây ({orders.length})</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Xem tất cả</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {orders.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      Bạn chưa có đơn đặt suất ăn nào.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {orders.slice(0, 5).map((ord) => {
                        const items = getOrderDisplayItems(ord, menu);
                        const summary = items.map((it) => `${it.quantity}x ${it.name}`).join(', ');
                        return (
                          <div key={ord.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-xs font-bold text-slate-900">
                                  #{ord.orderCode}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {ord.targetDate} · {ord.pickupTime || '11:30'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 truncate mt-0.5">{summary}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-xs font-extrabold text-slate-900">
                                {formatVnd(ord.totalAmount)}
                              </p>
                              <span
                                className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                  ord.status === 'cancelled'
                                    ? 'bg-rose-50 text-rose-700'
                                    : ord.status === 'completed'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-teal-50 text-teal-700'
                                }`}
                              >
                                {ord.status === 'cancelled'
                                  ? 'Đã hủy'
                                  : ord.status === 'completed'
                                  ? 'Hoàn tất'
                                  : 'Đang xử lý'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Lịch sử biến động ví */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <History className="w-4 h-4 text-indigo-600" />
                      <span>Biến động ví gần đây</span>
                    </h4>
                  </div>

                  {isLoadingWalletTxs ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tải lịch sử ví...</span>
                    </div>
                  ) : walletTxs.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      Chưa có lịch sử biến động ví nào.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                      {walletTxs.slice(0, 10).map((tx) => {
                        const isCredit = tx.amount >= 0;
                        return (
                          <div key={tx.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 truncate">
                                {tx.note || (isCredit ? 'Nạp / Hoàn tiền ví' : 'Thanh toán suất ăn')}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {tx.createdAt ? new Date(tx.createdAt).toLocaleString('vi-VN') : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p
                                className={`font-mono text-xs font-extrabold ${
                                  isCredit ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {isCredit ? '+' : ''}
                                {formatVnd(tx.amount)}
                              </p>
                              {tx.balanceAfter !== undefined && (
                                <p className="text-[10px] font-mono text-slate-400">
                                  Còn: {formatVnd(tx.balanceAfter)}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </main>

      {/* Floating Bottom Cart Bar (Sticky when cart has items) */}
      {tab === 'menu' && totalItemsCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl p-4 transition-all">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
            <div
              onClick={() => setIsCartOpen(true)}
              className="flex items-center gap-3 cursor-pointer group"
            >
              <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center relative shadow-md shadow-teal-600/30 group-hover:bg-teal-700 transition">
                <ShoppingBag className="w-6 h-6" />
                <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-white">
                  {totalItemsCount}
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">Giỏ hàng của bạn</p>
                <p className="text-base font-extrabold text-slate-900 tracking-tight">
                  {formatVnd(cartSubtotal)}
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsCartOpen(true)}
              className="px-6 py-3 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-bold text-sm rounded-2xl shadow-lg shadow-teal-600/25 flex items-center gap-2 transition cursor-pointer"
            >
              <span>Xem đơn & Đặt món</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Checkout Drawer / Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in slide-in-from-bottom duration-200"
            role="dialog"
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-teal-600" />
                <h2 className="font-bold text-slate-800 text-base">Xác nhận suất ăn ngày mai</h2>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-300 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Selected Items List */}
              <div className="space-y-2.5">
                <div className="flex justify-between items-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  <span>Món đã chọn</span>
                  <button
                    onClick={clearCart}
                    className="text-red-500 hover:text-red-700 cursor-pointer capitalize font-normal flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Xóa tất cả</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl p-3 bg-slate-50/50">
                  {cartItems.map(({ item, qty }) => (
                    <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-teal-700 font-medium">
                          {formatVnd(item.price)} × {qty} = {formatVnd(item.price * qty)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => removeFromCart(item.id)}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold hover:bg-slate-100 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-4 text-center font-bold text-xs text-slate-800">{qty}</span>
                        <button
                          onClick={() => addToCart(item.id)}
                          disabled={qty >= item.currentStock}
                          className="w-6 h-6 rounded-lg bg-teal-600 text-white flex items-center justify-center text-xs font-bold hover:bg-teal-700 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Delivery Method Choice */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Hình thức nhận suất ăn
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod('dine_in')}
                    className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition cursor-pointer ${
                      deliveryMethod === 'dine_in'
                        ? 'border-teal-600 bg-teal-50/60 ring-2 ring-teal-500/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <UtensilsCrossed
                      className={`w-5 h-5 mb-1.5 ${
                        deliveryMethod === 'dine_in' ? 'text-teal-600' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">Ăn tại Canteen</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Nhận khay tại quầy</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryMethod('room_delivery');
                      setPickupTime((prev) => (prev === '11:30' || prev === '12:00' ? prev : '12:00'));
                      setIsCustomTimeMode(false);
                    }}
                    className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition cursor-pointer ${
                      deliveryMethod === 'room_delivery'
                        ? 'border-teal-600 bg-teal-50/60 ring-2 ring-teal-500/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Building2
                      className={`w-5 h-5 mb-1.5 ${
                        deliveryMethod === 'room_delivery' ? 'text-teal-600' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">Giao tận phòng</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Khung 11:30 hoặc 12:00</p>
                    </div>
                  </button>
                </div>

                {deliveryMethod === 'room_delivery' && (
                  <div className="mt-2 pt-1 animate-in fade-in">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Số phòng học / Tổ bộ môn
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={roomNumber}
                        onChange={(e) => setRoomNumber(e.target.value)}
                        placeholder="Ví dụ: P.302 - Tổ Ngoại ngữ"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Pickup Time Choice */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    {deliveryMethod === 'room_delivery' ? 'Khung giờ giao tận phòng' : 'Giờ dùng bữa mong muốn'}
                  </label>
                  <span className="text-xs font-bold text-teal-700 font-mono bg-teal-50 px-2.5 py-0.5 rounded-lg border border-teal-200">
                    {deliveryMethod === 'room_delivery'
                      ? (pickupTime === '11:30' ? '11:30' : '12:00')
                      : (pickupTime || '11:30')}
                  </span>
                </div>

                {deliveryMethod === 'room_delivery' ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {(['11:30', '12:00'] as const).map((time) => {
                        const isSelected = (pickupTime === '11:30' ? '11:30' : '12:00') === time;
                        return (
                          <button
                            key={time}
                            type="button"
                            onClick={() => {
                              setPickupTime(time);
                              setIsCustomTimeMode(false);
                            }}
                            className={`py-2.5 rounded-xl text-sm font-extrabold transition cursor-pointer font-mono border ${
                              isSelected
                                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {time}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-teal-700 bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-2">
                      Đơn giao tận phòng chỉ áp dụng 2 khung giờ: <strong>11:30</strong> hoặc <strong>12:00</strong>.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Preset Options from 9h30 to 13h */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {['09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00'].map((time) => (
                        <button
                          key={time}
                          type="button"
                          onClick={() => {
                            setPickupTime(time);
                            setIsCustomTimeMode(false);
                          }}
                          className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer font-mono ${
                            pickupTime === time && !isCustomTimeMode
                              ? 'bg-slate-900 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {time}
                        </button>
                      ))}
                    </div>

                    {/* Custom Time Input */}
                    <div className="pt-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsCustomTimeMode(!isCustomTimeMode)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                            isCustomTimeMode
                              ? 'bg-teal-50 border-teal-300 text-teal-800 font-bold'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{isCustomTimeMode ? 'Đang tự nhập giờ:' : 'Tự nhập giờ mong muốn'}</span>
                        </button>
                        {isCustomTimeMode && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="time"
                              min="09:00"
                              max="14:00"
                              value={pickupTime}
                              onChange={(e) => setPickupTime(e.target.value)}
                              className="px-2.5 py-1.5 bg-white border border-teal-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                            <input
                              type="text"
                              placeholder="Hoặc gõ VD: 11h20..."
                              value={pickupTime}
                              onChange={(e) => setPickupTime(e.target.value)}
                              className="w-28 px-2.5 py-1.5 bg-white border border-teal-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Dish Note for Kitchen & POS Bill */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Ghi chú về món ăn / Dặn dò bếp (In ra bill POS)
                </label>
                <div className="relative">
                  <textarea
                    rows={2}
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    placeholder="Ghi chú cho bếp (VD: ít cơm, không hành ớt, canh nóng, lấy lúc 11h20...)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white resize-none"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Thông tin giờ dùng bữa và ghi chú sẽ được chuyển tới Bếp ăn và in ở phần <strong>"Ghi chú"</strong> trên phiếu POS.
                </p>
              </div>

              {/* Customer / Payment info */}
              {isGuest ? (
                <div className="space-y-3 p-4 bg-teal-50/70 rounded-2xl border border-teal-200">
                  <div className="flex items-center gap-2 text-xs font-bold text-teal-900">
                    <UserCheck className="w-4 h-4 text-teal-600" />
                    <span>Thông tin khách hàng nhận món</span>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Họ và tên khách hàng{' '}
                      {deliveryMethod === 'room_delivery' ? (
                        <span className="text-rose-500 font-bold">* (Bắt buộc)</span>
                      ) : (
                        <span className="text-slate-400 font-normal text-[10px]">(Không bắt buộc khi ăn tại Canteen)</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder={deliveryMethod === 'room_delivery' ? 'Ví dụ: Nguyễn Văn A' : 'Ví dụ: Nguyễn Văn A (không bắt buộc)'}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Số điện thoại liên hệ{' '}
                      {deliveryMethod === 'room_delivery' ? (
                        <span className="text-rose-500 font-bold">* (Bắt buộc)</span>
                      ) : (
                        <span className="text-slate-400 font-normal text-[10px]">(Không bắt buộc khi ăn tại Canteen)</span>
                      )}
                    </label>
                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder={deliveryMethod === 'room_delivery' ? 'Ví dụ: 0912345678' : 'Ví dụ: 0912345678 (không bắt buộc)'}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  {/* Chọn phương thức thanh toán */}
                  <div className="pt-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                      Phương thức thanh toán <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setGuestPaymentMethod('cash')}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                          guestPaymentMethod === 'cash'
                            ? 'border-teal-600 bg-white ring-2 ring-teal-500/20 font-bold text-teal-950 shadow-xs'
                            : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                        }`}
                      >
                        <Banknote className="w-4 h-4 text-amber-600 shrink-0" />
                        <div>
                          <p className="text-xs">Tiền mặt</p>
                          <p className="text-[10px] text-slate-400 font-normal">Tại quầy</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setGuestPaymentMethod('bank_transfer')}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                          guestPaymentMethod === 'bank_transfer'
                            ? 'border-teal-600 bg-white ring-2 ring-teal-500/20 font-bold text-teal-950 shadow-xs'
                            : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                        }`}
                      >
                        <QrCode className="w-4 h-4 text-teal-600 shrink-0" />
                        <div>
                          <p className="text-xs">Chuyển khoản</p>
                          <p className="text-[10px] text-slate-400 font-normal">Mã VietQR</p>
                        </div>
                      </button>
                    </div>

                    {/* Hiển thị QR kèm giá tiền bill ngay khi chọn Chuyển khoản QR */}
                    {guestPaymentMethod === 'bank_transfer' && (() => {
                      const cartBankName = activeSite?.bankName || activeSite?.bankAccountInfo?.bankName || 'VietinBank';
                      const cartBankAccountNo = activeSite?.bankAccountNo || activeSite?.bankAccountInfo?.accountNumber || '01CN001452330060082';
                      const cartBankAccountName = activeSite?.bankAccountName || activeSite?.bankAccountInfo?.accountHolder || 'CANTEEN G-GROUP';
                      const cartTransferNote = `CT ${activeSite?.code || 'G-GROUP'}`;
                      const cartQrUrl = getSitePaymentQrUrl(activeSite, cartSubtotal, cartTransferNote);

                      const handleDownloadCartQr = async () => {
                        if (isCartQrDownloading) return;
                        setIsCartQrDownloading(true);
                        try {
                          await downloadQrImage(cartQrUrl, `VietQR-Bill-${activeSite?.code || 'Canteen'}`);
                        } finally {
                          setTimeout(() => setIsCartQrDownloading(false), 500);
                        }
                      };

                      return (
                        <div className="mt-2.5 p-3.5 bg-gradient-to-br from-teal-50 to-emerald-50 rounded-2xl border-2 border-dashed border-teal-300 text-center space-y-2.5 animate-in fade-in zoom-in-95 duration-150">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-teal-900 uppercase tracking-wider flex items-center gap-1.5">
                              <QrCode className="w-3.5 h-3.5 text-teal-600" />
                              Mã VietQR thanh toán bill
                            </span>
                            <span className="text-xs font-black text-teal-700 bg-white/90 border border-teal-200 px-2 py-0.5 rounded-full shadow-2xs">
                              {formatVnd(cartSubtotal)}
                            </span>
                          </div>

                          {/* Hình ảnh QR kèm số tiền của bill - Bấm để phóng to */}
                          <div
                            onClick={() => setIsCartQrZoomOpen(true)}
                            className="group relative bg-white p-2.5 rounded-xl shadow-xs border border-teal-200 inline-block mx-auto cursor-pointer hover:shadow-md transition"
                            title="Bấm để phóng to mã QR"
                          >
                            <img
                              src={cartQrUrl}
                              alt="VietQR thanh toán suất ăn"
                              className="w-44 h-44 object-contain mx-auto rounded-lg transition group-hover:scale-102"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = `https://img.vietqr.io/image/ICB-${cartBankAccountNo}-compact2.png?amount=${cartSubtotal}&addInfo=${encodeURIComponent(cartTransferNote)}&accountName=${encodeURIComponent(cartBankAccountName)}`;
                              }}
                            />
                            <div className="absolute inset-x-2.5 bottom-10 bg-slate-900/75 backdrop-blur-xs text-white text-[10px] font-bold py-1 px-2 rounded-lg opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 shadow-sm">
                              <ZoomIn className="w-3 h-3" />
                              <span>Bấm để phóng to QR</span>
                            </div>
                            <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-center gap-1 text-xs font-bold text-teal-900">
                              <span className="text-slate-500 font-normal">Giá tiền bill:</span>
                              <span className="text-teal-700 font-black">{formatVnd(cartSubtotal)}</span>
                            </div>
                            <p className="text-[9.5px] text-teal-700 mt-0.5 font-medium flex items-center justify-center gap-1">
                              <Maximize2 className="w-2.5 h-2.5" />
                              <span>Bấm để phóng to & tải về</span>
                            </p>
                          </div>

                          {/* 2 nút thao tác nhanh: Phóng to & Tải về máy */}
                          <div className="flex items-center justify-center gap-2 max-w-[240px] mx-auto">
                            <button
                              type="button"
                              onClick={() => setIsCartQrZoomOpen(true)}
                              className="flex-1 py-1.5 px-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                            >
                              <ZoomIn className="w-3 h-3 text-teal-600" />
                              <span>Phóng to</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadCartQr}
                              disabled={isCartQrDownloading}
                              className="flex-1 py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer shadow-sm shadow-emerald-600/20 disabled:opacity-50"
                            >
                              {isCartQrDownloading ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>Tải ảnh QR</span>
                            </button>
                          </div>

                          <div className="text-[11px] text-slate-700 bg-white/90 p-2.5 rounded-xl text-left space-y-1 border border-teal-100 font-medium">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Ngân hàng:</span>
                              <span className="font-bold text-slate-800">{cartBankName}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Số tài khoản:</span>
                              <span className="font-mono font-bold text-slate-900">{cartBankAccountNo}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Chủ tài khoản:</span>
                              <span className="font-bold text-slate-800">{cartBankAccountName}</span>
                            </div>
                          </div>

                          <p className="text-[10px] text-teal-700 italic">
                            💡 Quét mã QR trên bằng mọi app Ngân hàng (app sẽ tự động điền đúng {formatVnd(cartSubtotal)}). Sau khi bấm "Xác nhận đặt đơn", bạn sẽ nhận mã đơn chính thức để đối soát.
                          </p>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="pt-2 border-t border-teal-200/80 flex justify-between items-center text-xs">
                    <span className="text-slate-600 font-medium">Tổng tiền thanh toán:</span>
                    <span className="text-base font-black text-teal-700">{formatVnd(cartSubtotal)}</span>
                  </div>
                </div>
              ) : (
                /* Cán bộ: Wallet Deduction Preview */
                <div className="bg-slate-900 rounded-2xl p-4 text-white space-y-2">
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Số dư ví hiện tại:</span>
                    <span className="font-semibold">{formatVnd(currentUser.walletBalance)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Tổng tiền suất ăn:</span>
                    <span className="font-semibold text-teal-400">− {formatVnd(cartSubtotal)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex justify-between text-sm font-bold">
                    <span>Số dư dự kiến sau đặt:</span>
                    <span className={isBalanceSufficient ? 'text-emerald-400' : 'text-red-400'}>
                      {formatVnd(remainingWallet)}
                    </span>
                  </div>
                  {!isBalanceSufficient && (
                    <p className="text-[11px] text-red-300 bg-red-500/20 p-2 rounded-lg mt-1 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>Số dư ví không đủ. Vui lòng liên hệ Quản lý Căn tin để nạp thêm.</span>
                    </p>
                  )}
                </div>
              )}

              {/* Exception Token field (chỉ cho cán bộ khi đóng cổng) */}
              {!isGuest && (!timeStatus.isOpen || showExceptionField) && (
                <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                    <QrCode className="w-4 h-4 text-amber-600" />
                    <span>Mã Ngoại lệ Đặt khẩn cấp (Emergency Token)</span>
                  </div>
                  <p className="text-[11px] text-amber-700">
                    Cổng đặt suất ăn tiêu chuẩn đã đóng lúc {timeStatus.closesAt || '17:00'}. Để đặt bổ sung, vui lòng nhập mã QR ngoại lệ do Quản trị viên cấp.
                  </p>
                  <input
                    type="text"
                    value={exceptionToken}
                    onChange={(e) => setExceptionToken(e.target.value)}
                    placeholder="Nhập mã token (VD: QR-...)"
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />

                  {tokenValidation && (
                    <div
                      className={`text-[11px] px-2.5 py-2 rounded-xl border leading-relaxed ${
                        tokenValidation.status === 'valid'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : tokenValidation.status === 'invalid'
                          ? 'bg-rose-50 text-rose-800 border-rose-200 font-bold'
                          : 'bg-amber-100/70 text-amber-900 border-amber-300'
                      }`}
                    >
                      {tokenValidation.text}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="w-1/3 py-3 border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Tiếp tục chọn
              </button>

              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={
                  submitting ||
                  (isGuest && deliveryMethod === 'room_delivery' && (!guestName.trim() || !guestPhone.trim() || !roomNumber.trim())) ||
                  (!isGuest && (
                    (!timeStatus.isOpen && !exceptionToken.trim()) ||
                    tokenValidation?.status === 'invalid' ||
                    Boolean(
                      tokenValidation?.status === 'valid' &&
                        tokenValidation.remaining !== undefined &&
                        tokenValidation.remaining <= 0
                    )
                  ))
                }
                className="flex-1 py-3 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 disabled:opacity-40 text-white font-bold text-xs rounded-xl shadow-md shadow-teal-600/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Đang xác nhận đơn...</span>
                  </>
                ) : (
                  <>
                    <span>{isGuest ? `Thanh toán (${formatVnd(cartSubtotal)})` : `Xác nhận đặt suất (${formatVnd(cartSubtotal)})`}</span>
                    <Check className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Confirmation Modal */}
      {cancellingOrderId && (() => {
        const targetOrder = orders.find((o) => o.id === cancellingOrderId);
        const orderCreatedTime = targetOrder ? new Date(targetOrder.createdAt).getTime() : 0;
        const elapsedMs = nowMs - orderCreatedTime;
        const remainingMs = Math.max(0, 5 * 60 * 1000 - elapsedMs);
        const remainingSec = Math.floor(remainingMs / 1000);
        const mins = Math.floor(remainingSec / 60);
        const secs = remainingSec % 60;
        const countdownStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4">
              <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="text-center">
                <h3 className="font-bold text-slate-800 text-base">Xác nhận hủy đơn hàng</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Bạn có chắc chắn muốn hủy đơn hàng này? Số tiền đã thanh toán sẽ được hoàn trả lại ngay vào ví suất ăn của bạn.
                </p>
                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-800">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Thời gian còn lại để hủy: <strong className="font-mono text-amber-900">{countdownStr}</strong></span>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setCancellingOrderId(null)}
                  className="flex-1 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
                >
                  Không, giữ đơn
                </button>
                <button
                  onClick={() => handleCancelOrder(cancellingOrderId)}
                  disabled={submitting || remainingMs <= 0}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                      <span>Đang hoàn tiền ví...</span>
                    </>
                  ) : (
                    'Xác nhận hủy'
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= MODAL: FEEDBACK / POPUP THÔNG BÁO ================= */}
      {feedbackModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center shadow-inner">
              {feedbackModal.type === 'error' && (
                <div className="w-14 h-14 rounded-2xl bg-red-100 border border-red-200 text-red-600 flex items-center justify-center">
                  <XCircle className="w-8 h-8" />
                </div>
              )}
              {feedbackModal.type === 'warning' && (
                <div className="w-14 h-14 rounded-2xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <AlertCircle className="w-8 h-8" />
                </div>
              )}
              {feedbackModal.type === 'success' && (
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
              )}
            </div>

            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {feedbackModal.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed whitespace-pre-line font-medium">
                {feedbackModal.message}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setFeedbackModal(null)}
                className={`w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer active:scale-95 ${
                  feedbackModal.type === 'error'
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : feedbackModal.type === 'warning'
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: GUEST PAYMENT STATUS ================= */}
      {isGuestPaymentModalOpen && guestWaitingOrder && (
        <GuestPaymentModal
          isOpen={isGuestPaymentModalOpen}
          order={guestWaitingOrder}
          status={guestPaymentStatus}
          orderStatus={guestWaitingOrderStatus}
          rejectReason={guestRejectReason}
          onPaymentStatusChange={(newPStatus, newOStatus) => {
            setGuestPaymentStatus(newPStatus);
            if (newOStatus) setGuestWaitingOrderStatus(newOStatus);
            onRefresh();
          }}
          onClose={() => {
            setIsGuestPaymentModalOpen(false);
            setTab('orders');
          }}
        />
      )}

      {/* ================= MODAL: PHÓNG TO QR THANH TOÁN GIỎ HÀNG & TẢI VỀ ================= */}
      {isCartQrZoomOpen && (() => {
        const cartBankName = activeSite?.bankName || activeSite?.bankAccountInfo?.bankName || 'VietinBank';
        const cartBankAccountNo = activeSite?.bankAccountNo || activeSite?.bankAccountInfo?.accountNumber || '01CN001452330060082';
        const cartBankAccountName = activeSite?.bankAccountName || activeSite?.bankAccountInfo?.accountHolder || 'CANTEEN G-GROUP';
        const cartTransferNote = `CT ${activeSite?.code || 'G-GROUP'}`;
        const cartQrUrl = getSitePaymentQrUrl(activeSite, cartSubtotal, cartTransferNote);

        const handleDownloadZoomQr = async () => {
          if (isCartQrDownloading) return;
          setIsCartQrDownloading(true);
          try {
            await downloadQrImage(cartQrUrl, `VietQR-Bill-${activeSite?.code || 'Canteen'}`);
          } finally {
            setTimeout(() => setIsCartQrDownloading(false), 500);
          }
        };

        return (
          <div
            className="fixed inset-0 z-60 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150"
            onClick={() => setIsCartQrZoomOpen(false)}
          >
            <div
              className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden p-6 space-y-4 text-center relative animate-in zoom-in-95"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
                  <QrCode className="w-4 h-4 text-teal-600" />
                  <span>Mã VietQR thanh toán bill {activeSite?.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCartQrZoomOpen(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Đóng phóng to"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Ảnh QR to và rõ nét */}
              <div className="bg-white p-3 rounded-2xl border-2 border-teal-500 shadow-inner inline-block mx-auto">
                <img
                  src={cartQrUrl}
                  alt="VietQR thanh toán suất ăn phóng to"
                  className="w-72 h-72 sm:w-80 sm:h-80 object-contain mx-auto rounded-lg"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://img.vietqr.io/image/ICB-${cartBankAccountNo}-compact2.png?amount=${cartSubtotal}&addInfo=${encodeURIComponent(cartTransferNote)}&accountName=${encodeURIComponent(cartBankAccountName)}`;
                  }}
                />
              </div>

              {/* Thông tin số tiền & tài khoản */}
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs text-left">
                <div className="flex justify-between items-center pb-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Số tiền thanh toán:</span>
                  <span className="font-black text-base text-teal-700">{formatVnd(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between items-center pb-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Ngân hàng:</span>
                  <span className="font-bold text-slate-800">{cartBankName}</span>
                </div>
                <div className="flex justify-between items-center pb-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Số tài khoản:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-900">{cartBankAccountNo}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(cartBankAccountNo);
                        setMessage({ type: 'ok', text: 'Đã sao chép số tài khoản!' });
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
                    <span className="font-mono font-black text-indigo-700">{cartTransferNote}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(cartTransferNote);
                        setMessage({ type: 'ok', text: 'Đã sao chép nội dung chuyển khoản!' });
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
                  disabled={isCartQrDownloading}
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {isCartQrDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Tải ảnh QR về máy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCartQrZoomOpen(false)}
                  className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= POPUP ĐỔI MẬT KHẨU LẦN ĐẦU ĐĂNG NHẬP ================= */}
      {showFirstLoginPasswordModal && !isGuest && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-teal-700 to-emerald-700 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm">Đổi mật khẩu lần đầu đăng nhập</h3>
                  <p className="text-[11px] text-teal-100">
                    Xin chào {currentUser.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  dismissFirstLoginPasswordPrompt(currentUser.id);
                  setShowFirstLoginPasswordModal(false);
                }}
                className="p-1.5 text-teal-100 hover:text-white rounded-lg cursor-pointer"
                title="Để sau"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFirstLoginPasswordSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Để bảo vệ tài khoản và số dư ví suất ăn của bạn, vui lòng đặt mật khẩu cá nhân mới (tối thiểu <strong>6 ký tự</strong>). Bạn cũng có thể đổi lại bất kỳ lúc nào trong mục <strong>Tài khoản cá nhân</strong>.
              </p>

              {firstLoginPwdError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{firstLoginPwdError}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mật khẩu mới
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showFirstLoginPwd ? 'text' : 'password'}
                      value={firstLoginNewPwd}
                      onChange={(e) => setFirstLoginNewPwd(e.target.value)}
                      placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
                      autoFocus
                      className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFirstLoginPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showFirstLoginPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Xác nhận mật khẩu mới
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showFirstLoginPwd ? 'text' : 'password'}
                      value={firstLoginConfirmPwd}
                      onChange={(e) => setFirstLoginConfirmPwd(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={firstLoginPwdLoading}
                  onClick={() => {
                    dismissFirstLoginPasswordPrompt(currentUser.id);
                    setShowFirstLoginPasswordModal(false);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition"
                >
                  Để sau
                </button>
                <button
                  type="submit"
                  disabled={firstLoginPwdLoading}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-extrabold rounded-xl shadow-md shadow-teal-600/20 flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  {firstLoginPwdLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Đổi mật khẩu ngay</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
