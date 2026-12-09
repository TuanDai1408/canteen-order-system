import React from 'react';
import {
  formatVnd,
  getOrderDisplayItems,
  getOrderTickets,
  type Order,
  type MenuItem,
  type OrderTicket,
  type TicketType,
} from '@canteen/shared';

export type PaperSize = 'k80' | 'k58';

interface PosReceiptTicketProps {
  order: Order;
  ticket?: OrderTicket;
  menu: MenuItem[];
  paperSize?: PaperSize;
  index?: number;
  totalCount?: number;
  isPrintMode?: boolean;
  isLast?: boolean;
  isSingle?: boolean;
  walletBalanceAfter?: number;
}

export const PosReceiptTicket: React.FC<PosReceiptTicketProps> = ({
  order,
  ticket,
  menu,
  paperSize = 'k80',
  index = 0,
  totalCount = 1,
  isPrintMode = false,
  isLast = false,
  isSingle = false,
  walletBalanceAfter,
}) => {
  // Nếu không truyền ticket riêng, mặc định dùng ticket từ getOrderTickets
  const currentTicket: OrderTicket =
    ticket || getOrderTickets(order, menu)[0] || {
      id: `${order.id || order.orderCode}-fallback`,
      ticketType: 'total',
      title: 'CƠM NGON SIBA',
      subtitle: 'ĂN SẠCH – SỐNG KHỎE · PHIẾU BẾP & XUẤT SUẤT ĂN',
      items: getOrderDisplayItems(order, menu),
      order,
      totalQuantity: 1,
      totalAmount: order.totalAmount,
    };

  const ticketType: TicketType = currentTicket.ticketType;
  const items = currentTicket.items;
  const isK58 = paperSize === 'k58';

  const formatPriceNum = (num: number) => {
    return formatVnd(num).replace(' ₫', '').replace(' đ', '');
  };

  const ticketBadgeLabel =
    ticketType === 'total'
      ? 'BILL TỔNG'
      : ticketType === 'food'
      ? 'BẾP CƠM'
      : 'BẾP NƯỚC';

  // Base container class depending on mode and paper size
  const containerClasses = isPrintMode
    ? `pos-receipt-ticket ${isK58 ? 'pos-k58' : 'pos-k80'} ${isLast ? 'is-last' : ''}`
    : `bg-white p-4 sm:p-5 rounded-xl border border-slate-300 shadow-xs font-sans leading-relaxed text-slate-900 mx-auto relative ${
        isK58 ? 'max-w-[270px] text-[11px]' : 'max-w-[340px] text-xs'
      }`;

  return (
    <div className={containerClasses}>
      {/* Page Number indicator in preview mode */}
      {!isPrintMode && (
        <div className="no-print absolute top-2 right-2 px-2 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-700 border border-slate-300">
          #{index + 1}/{totalCount} · {ticketBadgeLabel}
        </div>
      )}

      {/* Hình thức ăn nổi bật ngay đầu bill */}
      <div className="bg-slate-900 text-white text-center py-1.5 px-2 rounded-sm mb-1.5">
        <p className={`font-black uppercase tracking-wide leading-tight ${isK58 ? 'text-xs' : 'text-sm'}`}>
          {order.deliveryMethod === 'room_delivery'
            ? 'GIAO TẬN PHÒNG / MANG ĐI'
            : 'ĂN TẠI CĂN TIN'}
        </p>
        {order.deliveryMethod === 'room_delivery' && order.roomNumber && (
          <p className={`font-extrabold uppercase mt-0.5 leading-tight ${isK58 ? 'text-[11px]' : 'text-xs'}`}>
            PHÒNG: {order.roomNumber}
          </p>
        )}
      </div>

      {/* Header gọn tiết kiệm giấy */}
      <div className="text-center pb-1.5 border-b border-dashed border-slate-400 space-y-0.5">
        <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-900">
          CƠM NGON SIBA
          {ticketType === 'food'
            ? ' · BẾP CƠM'
            : ticketType === 'drink'
            ? ' · QUẦY BAR'
            : ''}
        </h4>
        {!isPrintMode && (
          <p className="text-[10px] text-slate-400 no-print">
            {isK58 ? 'Khổ nhiệt mini K58 (58mm)' : 'Khổ nhiệt tiêu chuẩn K80 (80mm)'}
          </p>
        )}
      </div>

      {/* Mã đơn hàng & Tên Khách hàng cỡ lớn */}
      <div className="py-1.5 border-b border-dashed border-slate-400 space-y-1">
        <div className="text-center space-y-0.5 pb-1">
          <div className={`font-black text-slate-900 font-mono tracking-wide leading-tight ${isK58 ? 'text-base' : 'text-lg'}`}>
            #{order.orderCode}
          </div>
          <div className={`font-black text-slate-900 leading-snug break-words ${isK58 ? 'text-sm' : 'text-base'}`}>
            KH: {order.userName || (order as any).guestName || 'Khách vãng lai'}
          </div>
        </div>

        <div className="space-y-0.5 text-[11px]">
          {(order.userPhone || (order as any).guestPhone) && (
            <div className="flex justify-between">
              <span className="text-slate-600">SĐT:</span>
              <span className="font-mono text-slate-900 font-semibold">
                {order.userPhone || (order as any).guestPhone}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Giờ nhận:</span>
            <span className="font-bold text-amber-700">{order.pickupTime}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Thanh toán:</span>
            <span className="font-semibold text-slate-800">
              {order.isGuest
                ? (order.paymentMethod === 'bank_transfer' ? 'Chuyển khoản VietQR' : 'Tiền mặt')
                : 'Trừ ví suất ăn'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Giờ in:</span>
            <span className="font-semibold text-slate-800">
              {new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · {new Date().toLocaleDateString('vi-VN')}
            </span>
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="py-2 border-b border-dashed border-slate-400">
        {ticketType === 'total' ? (
          // ================= BILL TỔNG: Chung 1 dòng TÊN MÓN | SL | Đ.GIÁ | T.TIỀN — SL & Đ.GIÁ lớn, tách cột, có line phân cách =================
          <div>
            <div className="flex items-center text-[10px] font-extrabold text-slate-700 mb-1 border-b border-slate-400 pb-1 gap-1">
              <span className="flex-1 min-w-0">Tên món</span>
              <span className="w-8 text-center shrink-0">SL</span>
              <span className={`${isK58 ? 'w-12' : 'w-16'} text-right shrink-0`}>Đ.Giá</span>
              <span className={`${isK58 ? 'w-12' : 'w-16'} text-right shrink-0`}>T.Tiền</span>
            </div>
            <div className="divide-y divide-dashed divide-slate-400">
              {(items && items.length > 0
                ? items
                : [{ name: 'Suất ăn Căn tin', quantity: 1, price: order.totalAmount }]
              ).map((it, i) => (
                <div key={i} className="py-1.5 flex items-start gap-1 leading-snug">
                  <span className={`flex-1 min-w-0 font-bold text-slate-900 whitespace-normal break-words ${isK58 ? 'text-[11px]' : 'text-xs'}`}>
                    {it.name}
                  </span>
                  <span className={`w-8 text-center font-black font-mono text-slate-900 shrink-0 ${isK58 ? 'text-xs' : 'text-sm'}`}>
                    {it.quantity}
                  </span>
                  <span className={`${isK58 ? 'w-12 text-[11px]' : 'w-16 text-xs'} text-right font-bold font-mono text-slate-800 shrink-0`}>
                    {formatPriceNum(it.price || 0)}
                  </span>
                  <span className={`${isK58 ? 'w-12 text-[11px]' : 'w-16 text-xs'} text-right font-black font-mono text-slate-900 shrink-0`}>
                    {formatPriceNum((it.quantity || 1) * (it.price || 0))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          // ================= BILL BẾP CƠM / BẾP NƯỚC: CHỈ HIỂN THỊ TÊN MÓN VÀ SỐ LƯỢNG =================
          isK58 ? (
            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between font-bold text-slate-600 pb-1 border-b border-slate-300">
                <span className="flex-1 min-w-0 pr-1">
                  {ticketType === 'food' ? 'Tên món cơm' : 'Tên đồ uống'}
                </span>
                <span className="w-10 text-right shrink-0">SL</span>
              </div>
              {items && items.length > 0 ? (
                items.map((it, i) => (
                  <div key={i} className="flex justify-between items-center py-1 border-b border-dotted border-slate-200 last:border-none leading-tight">
                    <div className="flex-1 min-w-0 pr-1">
                      <span className="font-bold text-slate-900 whitespace-normal break-words">
                        {it.name}
                      </span>
                      {it.isFromCombo && (
                        <span className="block text-[9px] text-slate-500 font-normal">
                          (Từ Combo)
                        </span>
                      )}
                    </div>
                    <span className="w-10 text-right font-black text-sm text-slate-900 shrink-0 font-mono">
                      x{it.quantity}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-slate-500 italic py-1">Không có món</div>
              )}
            </div>
          ) : (
            <div>
              <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1 border-b border-slate-300 pb-1">
                <span className="flex-1 min-w-0 pr-2">
                  {ticketType === 'food' ? 'Tên món ăn / Cơm' : 'Tên đồ uống / Tráng miệng'}
                </span>
                <span className="w-16 text-right shrink-0">Số lượng</span>
              </div>
              <div className="space-y-1 text-[11px]">
                {items && items.length > 0 ? (
                  items.map((it, i) => (
                    <div key={i} className="flex justify-between items-center py-1 border-b border-dotted border-slate-200 last:border-none leading-tight">
                      <div className="flex-1 min-w-0 pr-2">
                        <span className="font-bold text-slate-900 whitespace-normal break-words leading-snug">
                          {it.name}
                        </span>
                        {it.isFromCombo && (
                          <span className="block text-[9px] text-slate-500 font-normal">
                            (Từ phần Combo)
                          </span>
                        )}
                      </div>
                      <span className="w-16 text-right font-black text-base text-slate-900 shrink-0 font-mono">
                        x{it.quantity}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-500 italic py-1">Không có món</div>
                )}
              </div>
            </div>
          )
        )}
      </div>

      {/* Note if any */}
      {order.note && (
        <div className="py-1.5 border-b border-dashed border-slate-400 text-[10px] text-slate-800 break-words">
          <strong>Ghi chú:</strong> {order.note}
        </div>
      )}

      {/* Summary Section */}
      {ticketType === 'total' ? (
        <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
          <div className="flex justify-between font-bold text-xs pt-0.5">
            <span>TỔNG CỘNG:</span>
            <span className="text-indigo-700 font-black text-sm font-mono tracking-tight">
              {formatVnd(order.totalAmount)}
            </span>
          </div>
          {typeof walletBalanceAfter === 'number' && (
            <div className="flex justify-between text-[10px] text-slate-600 pt-0.5">
              <span>Số dư ví hiện tại:</span>
              <span className="font-bold text-slate-800">{formatVnd(walletBalanceAfter)}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
          <div className="flex justify-between font-bold text-xs pt-0.5">
            <span>{ticketType === 'food' ? 'TỔNG MÓN BẾP CƠM:' : 'TỔNG ĐỒ UỐNG:'}</span>
            <span className="font-black text-sm font-mono tracking-tight text-slate-900">
              {currentTicket.totalQuantity} {ticketType === 'food' ? 'suất' : 'ly/phần'}
            </span>
          </div>
        </div>
      )}

      {/* Footer message */}
      <div className="text-center pt-2 text-[10px] text-slate-600 space-y-0.5">
        <p className="font-semibold text-slate-800">Chúc quý khách ngon miệng!</p>
      </div>

      {/* Paper tear line separator in preview modal */}
      {!isPrintMode && !isLast && (
        <div className="no-print mt-4 pt-2 text-center text-[10px] text-slate-400 border-t border-dashed border-slate-400 font-mono">
          ✂ - - - - - - - - [ VẾT CẮT GIẤY IN NHIỆT POS ] - - - - - - - - ✂
        </div>
      )}
    </div>
  );
};

