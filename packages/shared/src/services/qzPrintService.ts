// @ts-ignore
import qz from 'qz-tray';
import { Order, MenuItem, PrinterConfig, BillType } from '../types';
import {
  getOrderTickets,
  OrderTicket,
  TicketItem,
  markBillPrinted,
  type ConsolidatedSummaryTicket,
} from './canteenApi';
import { formatVnd } from '../utils/date';

export interface PrintBillResult {
  printerName: string;
  ticketType: 'total' | 'food' | 'drink';
  billType: BillType;
  ticketTitle: string;
  success: boolean;
  error?: string;
}

export interface MultiPrinterPrintResult {
  success: boolean;
  results: PrintBillResult[];
  hasErrors: boolean;
  fallbackNeeded?: boolean;
  errorMessage?: string;
}

export interface AvailablePrintersResult {
  printers: string[];
  error?: string;
}

// Cấu hình chữ ký bảo mật QZ Tray (Silent Print không hiện popup xác nhận)
// - Public Certificate được phục vụ tại /qz-certificate.pem (đã cài override.crt vào QZ Tray)
// - Signature RSA-SHA512 được ký an toàn qua Vercel API Route /api/qz-sign (dùng QZ_PRIVATE_KEY trên server)
let securityConfigured = false;
let cachedQzCertificate: string | null = null;

async function fetchQzCertificate(): Promise<string | undefined> {
  if (cachedQzCertificate !== null) {
    return cachedQzCertificate || undefined;
  }
  try {
    const resp = await fetch('/qz-certificate.pem', { cache: 'force-cache' });
    if (resp.ok) {
      const text = (await resp.text()).trim();
      if (text.includes('BEGIN CERTIFICATE')) {
        cachedQzCertificate = text;
        return text;
      }
    }
  } catch (err) {
    console.warn('[qzPrintService] Không tải được /qz-certificate.pem, dùng chế độ dự phòng:', err);
  }
  cachedQzCertificate = '';
  return undefined;
}

function ensureQzSecurity() {
  if (securityConfigured) return;
  try {
    if (qz && qz.security) {
      if (typeof qz.security.setSignatureAlgorithm === 'function') {
        qz.security.setSignatureAlgorithm('SHA512');
      }

      qz.security.setCertificatePromise((resolve: (cert?: any) => void) => {
        fetchQzCertificate()
          .then((cert) => resolve(cert))
          .catch(() => resolve());
      });

      // qz-tray 2.x/2.3.x yêu cầu setSignaturePromise nhận (dataToSign) và trả về (resolve, reject)
      qz.security.setSignaturePromise((dataToSign: string) => {
        return (resolve: (sig?: any) => void) => {
          fetch('/api/qz-sign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ request: dataToSign }),
          })
            .then(async (resp) => {
              if (resp.ok) {
                const sig = (await resp.text()).trim();
                if (sig) {
                  resolve(sig);
                  return;
                }
              }
              console.warn(
                `[qzPrintService] /api/qz-sign trả về ${resp.status} — fallback sang chế độ chưa ký (sẽ hiện popup QZ Tray).`
              );
              resolve();
            })
            .catch((err) => {
              console.warn('[qzPrintService] Lỗi gọi /api/qz-sign, fallback chưa ký:', err);
              resolve();
            });
        };
      });

      securityConfigured = true;
    }
  } catch (err) {
    console.warn('[qzPrintService] Security setup warning:', err);
  }
}

/**
 * Kiểm tra xem WebSocket của QZ Tray có đang kết nối hay không
 */
export function isQzConnected(): boolean {
  try {
    return Boolean(qz?.websocket?.isActive && qz.websocket.isActive());
  } catch {
    return false;
  }
}

/**
 * Kết nối tới phần mềm QZ Tray đang chạy trên máy tính
 */
export async function connectQz(): Promise<{ success: boolean; error?: string }> {
  try {
    ensureQzSecurity();
    if (isQzConnected()) {
      return { success: true };
    }

    await qz.websocket.connect({ retries: 1, delay: 0.5 });
    return { success: true };
  } catch (err: any) {
    const errorMsg =
      err?.message ||
      'Không tìm thấy QZ Tray đang chạy trên máy này. Vui lòng mở ứng dụng QZ Tray trước khi thực hiện in.';
    console.warn('[qzPrintService] QZ Tray connection failed:', errorMsg);
    return {
      success: false,
      error: errorMsg,
    };
  }
}

/**
 * Ngắt kết nối QZ Tray (nếu cần dọn dẹp)
 */
export async function disconnectQz(): Promise<void> {
  try {
    if (isQzConnected()) {
      await qz.websocket.disconnect();
    }
  } catch (err) {
    console.warn('[qzPrintService] Disconnect notice:', err);
  }
}

/**
 * Lấy danh sách tất cả máy in mà hệ điều hành nhận diện được thông qua QZ Tray.
 * Trả về cả danh sách máy in và thông báo lỗi thực tế (nếu có).
 */
export async function listAvailablePrinters(): Promise<AvailablePrintersResult> {
  try {
    const conn = await connectQz();
    if (!conn.success) {
      return {
        printers: [],
        error: conn.error || 'Không tìm thấy QZ Tray đang chạy trên máy này.',
      };
    }

    const list = await qz.printers.find();
    if (Array.isArray(list)) {
      const printers = list.filter((p) => typeof p === 'string' && p.trim().length > 0);
      return { printers };
    }
    return { printers: [] };
  } catch (err: any) {
    const errMsg = err?.message || String(err) || 'Lỗi khi tìm kiếm máy in qua QZ Tray.';
    console.warn('[qzPrintService] listAvailablePrinters error:', err);
    return {
      printers: [],
      error: errMsg,
    };
  }
}

// ============================================================
// VIETNAMESE FONT & TONE SANITIZER FOR RAW ESC/POS TEXT
// ============================================================

/**
 * Loại bỏ dấu tiếng Việt có chủ đích khi tạo lệnh ESC/POS text thô.
 * Lý do: Hầu hết máy in nhiệt (XP-80, POS-80...) chỉ hỗ trợ bảng mã đơn byte (Code Page 437/850/1252),
 * không giải mã được UTF-8 tiếng Việt đa byte, dẫn đến in ra ký tự lạ, ô vuông, dấu vỡ nét.
 * Để đảm bảo bill in luôn đọc được rõ ràng và không bị rác ký tự, hàm này chủ động chuẩn hóa sang tiếng Việt không dấu.
 */
export function removeVietnameseTones(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/–|—/g, '-');
}

// ============================================================
// CANVAS THERMAL RECEIPT RENDERER (ẢNH NHIỆT SẮC NÉT TIẾNG VIỆT)
// ============================================================

/**
 * Render phiếu in ra ảnh PNG đen trắng độ tương phản cao trên HTML5 Canvas.
 * - Giữ nguyên 100% tiếng Việt có dấu sắc nét (sử dụng font hệ thống / Be Vietnam Pro).
 * - Hỗ trợ chuẩn xác khổ giấy K80 (576 dots / 72mm) và K58 (384 dots / 48mm) ở 203 DPI.
 * - Xuất ra Base64 Data URL (data:image/png;base64,...) để in dạng Raw Image hoặc Pixel Image qua QZ Tray.
 */
export function renderTicketToCanvasImage(
  ticket: OrderTicket,
  paperSize: 'k80' | 'k58' = 'k80',
  walletBalanceAfter?: number
): string {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser/DOM environment.');
  }

  const isK58 = paperSize === 'k58';
  // Chuẩn số điểm in nhiệt ở độ phân giải 203 DPI: K80 = 576 dots, K58 = 384 dots
  const width = isK58 ? 384 : 576;
  const padX = isK58 ? 8 : 12;
  const contentWidth = width - padX * 2;
  const s = isK58 ? 0.75 : 1;

  // Font chữ hỗ trợ tiếng Việt đầy đủ và đẹp nhất
  const fontSans = '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
  const fontMono = '"JetBrains Mono", "SF Pro Text", Consolas, Menlo, monospace';

  // Dùng canvas tạm để đo chiều cao văn bản
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 4000;
  const mCtx = measureCanvas.getContext('2d')!;

  function wrap(text: string, maxWidth: number, font: string): string[] {
    mCtx.font = font;
    const words = (text || '').trim().split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (!w) continue;
      // Nếu 1 từ dài hơn hẳn chiều rộng cho phép (chuỗi liên tục không khoảng trắng)
      if (mCtx.measureText(w).width > maxWidth) {
        if (cur) {
          lines.push(cur);
          cur = '';
        }
        let chunk = '';
        for (const char of w) {
          if (mCtx.measureText(chunk + char).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = char;
          } else {
            chunk += char;
          }
        }
        if (chunk) cur = chunk;
        continue;
      }

      const test = cur ? `${cur} ${w}` : w;
      if (mCtx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines.length > 0 ? lines : [''];
  }

  type DrawCmd = (c: CanvasRenderingContext2D) => void;
  const drawList: DrawCmd[] = [];
  let y = 0;

  function addDashedLine() {
    y += 5 * s;
    const lineY = y;
    drawList.push((c) => {
      c.save();
      c.beginPath();
      c.setLineDash([6 * s, 4 * s]);
      c.moveTo(padX, lineY);
      c.lineTo(width - padX, lineY);
      c.strokeStyle = '#000000';
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    });
    y += 6 * s;
  }

  function addSolidLine(lineWidth = 1) {
    y += 8 * s;
    const lineY = y;
    drawList.push((c) => {
      c.beginPath();
      c.setLineDash([]);
      c.moveTo(padX, lineY);
      c.lineTo(width - padX, lineY);
      c.strokeStyle = '#000000';
      c.lineWidth = lineWidth;
      c.stroke();
    });
    y += 10 * s;
  }

  function addDoubleLine() {
    y += 8 * s;
    const lineY = y;
    drawList.push((c) => {
      c.beginPath();
      c.setLineDash([]);
      c.moveTo(padX, lineY - 1.5);
      c.lineTo(width - padX, lineY - 1.5);
      c.moveTo(padX, lineY + 1.5);
      c.lineTo(width - padX, lineY + 1.5);
      c.strokeStyle = '#000000';
      c.lineWidth = 1.2;
      c.stroke();
    });
    y += 10 * s;
  }

  // 1. HÌNH THỨC ĂN NỔI BẬT NGAY ĐẦU BILL (ĂN TẠI CĂN TIN / GIAO TẬN PHÒNG - MANG ĐI)
  const order = ticket.order;
  const now = new Date();
  const isRoomDelivery = order.deliveryMethod === 'room_delivery';
  const topDeliveryBanner = isRoomDelivery ? 'GIAO TẬN PHÒNG / MANG ĐI' : 'ĂN TẠI CĂN TIN';
  const topRoomLine = isRoomDelivery && order.roomNumber ? `PHÒNG: ${order.roomNumber}` : '';

  {
    const bannerFont = `900 ${Math.round(25 * s)}px ${fontSans}`;
    const roomFont = `900 ${Math.round(21 * s)}px ${fontSans}`;
    const bannerLines = wrap(topDeliveryBanner, contentWidth - 16 * s, bannerFont);
    const roomLines = topRoomLine ? wrap(topRoomLine, contentWidth - 16 * s, roomFont) : [];
    const bLineH = Math.round(29 * s);
    const rLineH = Math.round(25 * s);
    const boxPadY = 7 * s;
    const boxH = bannerLines.length * bLineH + roomLines.length * rLineH + boxPadY * 2;
    const boxY = y;

    drawList.push((c) => {
      c.save();
      c.fillStyle = '#000000';
      c.fillRect(padX, boxY, contentWidth, boxH);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.font = bannerFont;
      let curY = boxY + boxPadY;
      for (const bl of bannerLines) {
        curY += bLineH - 4 * s;
        c.fillText(bl, width / 2, curY);
        curY += 4 * s;
      }
      if (roomLines.length > 0) {
        c.font = roomFont;
        for (const rl of roomLines) {
          curY += rLineH - 4 * s;
          c.fillText(rl, width / 2, curY);
          curY += 4 * s;
        }
      }
      c.restore();
    });
    y = boxY + boxH + 6 * s;
  }

  // 2. TIÊU ĐỀ THƯƠNG HIỆU & LOẠI PHIẾU (Gọn để tiết kiệm giấy)
  const ticketType = ticket.ticketType;
  const brandTitle =
    ticketType === 'food'
      ? 'CƠM NGON SIBA · BẾP CƠM'
      : ticketType === 'drink'
      ? 'CƠM NGON SIBA · QUẦY BAR'
      : 'CƠM NGON SIBA';
  const brandY = y + 20 * s;
  drawList.push((c) => {
    c.font = `800 ${Math.round(20 * s)}px ${fontSans}`;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText(brandTitle, width / 2, brandY);
  });
  y += 24 * s;

  addDashedLine();

  // 3. MÃ ĐƠN HÀNG & TÊN KHÁCH HÀNG CỠ LỚN (Dễ nhìn cho Admin / Bếp / Bar)
  const orderCodeText = `#${order.orderCode || order.id}`;
  const orderCodeFont = `900 ${Math.round(28 * s)}px ${fontMono}`;
  const orderCodeY = y + 26 * s;
  drawList.push((c) => {
    c.font = orderCodeFont;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText(orderCodeText, width / 2, orderCodeY);
  });
  y += 32 * s;

  const customerNameText = order.userName || (order as any).guestName || 'Khách hàng';
  const customerNameFont = `900 ${Math.round(25 * s)}px ${fontSans}`;
  const customerLines = wrap(`KH: ${customerNameText}`, contentWidth, customerNameFont);
  for (const cl of customerLines) {
    const cY = y + 24 * s;
    drawList.push((c) => {
      c.font = customerNameFont;
      c.textAlign = 'center';
      c.fillStyle = '#000000';
      c.fillText(cl, width / 2, cY);
    });
    y += 28 * s;
  }

  // Thông tin phụ gọn gàng
  const infoFont = `${Math.round(15 * s)}px ${fontSans}`;
  const infoBoldFont = `bold ${Math.round(15 * s)}px ${fontSans}`;
  const infoMonoBold = `bold ${Math.round(15 * s)}px ${fontMono}`;

  function addInfoRow(label: string, value: string, isMono = false, isBold = false) {
    const rowY = y + 15 * s;
    const vFont = isMono ? infoMonoBold : isBold ? infoBoldFont : infoFont;
    drawList.push((c) => {
      c.font = infoFont;
      c.textAlign = 'left';
      c.fillStyle = '#000000';
      c.fillText(label, padX, rowY);

      c.font = vFont;
      c.textAlign = 'right';
      c.fillText(value, width - padX, rowY);
    });
    y += 20 * s;
  }

  if (order.userPhone) {
    addInfoRow('SĐT:', order.userPhone, true, false);
  }
  addInfoRow(
    'Giờ nhận:',
    `${order.pickupTime || '--:--'} · ${order.targetDate || 'Hôm nay'}`,
    false,
    true
  );
  addInfoRow(
    'Giờ in:',
    `${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${now.toLocaleDateString('vi-VN')}`,
    false,
    false
  );

  addDashedLine();

  // 3. NỘI DUNG MÓN ĂN
  if (ticketType === 'total') {
    // === BILL TỔNG: Chung 1 dòng TÊN MÓN | SL | Đ.GIÁ | T.TIỀN — chữ SL & Đ.GIÁ to rõ, tách cột không dính nhau, có line phân cách ===
    const colHeaderFont = `800 ${Math.round(14 * s)}px ${fontSans}`;
    const headerY = y + 14 * s;
    const colSubtotalRightX = width - padX;
    const colPriceRightX = width - padX - Math.round(104 * s);
    const colQtyCenterX = width - padX - Math.round(224 * s);
    const colNameMaxW = Math.max(120 * s, contentWidth - Math.round(256 * s));

    drawList.push((c) => {
      c.font = colHeaderFont;
      c.fillStyle = '#000000';
      c.textAlign = 'left';
      c.fillText('TÊN MÓN', padX, headerY);

      c.textAlign = 'center';
      c.fillText('SL', colQtyCenterX, headerY);

      c.textAlign = 'right';
      c.fillText('Đ.GIÁ', colPriceRightX, headerY);

      c.textAlign = 'right';
      c.fillText('T.TIỀN', colSubtotalRightX, headerY);
    });
    y += 19 * s;
    addSolidLine(1.5);

    const itemNameFont = `800 ${Math.round(17 * s)}px ${fontSans}`;
    const qtyLargeFont = `900 ${Math.round(20 * s)}px ${fontMono}`;
    const priceLargeFont = `800 ${Math.round(18 * s)}px ${fontMono}`;
    const subtotalLargeFont = `900 ${Math.round(18 * s)}px ${fontMono}`;

    const displayItems: TicketItem[] =
      ticket.items && ticket.items.length > 0
        ? ticket.items
        : [
            {
              name: 'Suất ăn Căn tin',
              quantity: 1,
              price: ticket.totalAmount || order.totalAmount || 0,
              isFromCombo: false,
            },
          ];

    displayItems.forEach((it, idx) => {
      const name = it.name || 'Suất ăn Căn tin';
      const qtyStr = `${it.quantity}`;
      const priceStr = (it.price || 0).toLocaleString('vi-VN');
      const subtotalStr = ((it.price || 0) * (it.quantity || 1)).toLocaleString('vi-VN');

      const lines = wrap(name, colNameMaxW, itemNameFont);
      const firstLine = lines[0] || '';
      const rowY = y + 19 * s;

      drawList.push((c) => {
        c.fillStyle = '#000000';

        c.font = itemNameFont;
        c.textAlign = 'left';
        c.fillText(firstLine, padX, rowY);

        c.font = qtyLargeFont;
        c.textAlign = 'center';
        c.fillText(qtyStr, colQtyCenterX, rowY);

        c.font = priceLargeFont;
        c.textAlign = 'right';
        c.fillText(priceStr, colPriceRightX, rowY);

        c.font = subtotalLargeFont;
        c.textAlign = 'right';
        c.fillText(subtotalStr, colSubtotalRightX, rowY);
      });
      y += 23 * s;

      // Chỉ xuống dòng phần tên món dư nếu tên món quá dài
      for (let i = 1; i < lines.length; i++) {
        const extraLine = lines[i];
        const extraY = y + 16 * s;
        drawList.push((c) => {
          c.font = itemNameFont;
          c.textAlign = 'left';
          c.fillStyle = '#000000';
          c.fillText(extraLine, padX, extraY);
        });
        y += 20 * s;
      }

      // Line phân cách rõ giữa các món để không bị nhìn nhầm
      if (idx < displayItems.length - 1) {
        y += 3 * s;
        const sepY = y;
        drawList.push((c) => {
          c.save();
          c.beginPath();
          c.setLineDash([4 * s, 3 * s]);
          c.moveTo(padX, sepY);
          c.lineTo(width - padX, sepY);
          c.strokeStyle = '#000000';
          c.lineWidth = 1.2;
          c.stroke();
          c.restore();
        });
        y += 4 * s;
      }
    });

    addDoubleLine();

    // TỔNG CỘNG
    const totalAmount = ticket.totalAmount || order.totalAmount || 0;
    const totalStr = `${totalAmount.toLocaleString('vi-VN')} đ`;
    const totalY = y + 22 * s;
    drawList.push((c) => {
      c.fillStyle = '#000000';
      c.font = `bold ${Math.round(17 * s)}px ${fontSans}`;
      c.textAlign = 'left';
      c.fillText('TỔNG CỘNG:', padX, totalY);

      c.font = `bold ${Math.round(24 * s)}px ${fontMono}`;
      c.textAlign = 'right';
      c.fillText(totalStr, width - padX, totalY);
    });
    y += 32 * s;

    // SỐ DƯ VÍ HIỆN TẠI
    if (typeof walletBalanceAfter === 'number') {
      const balStr = `${walletBalanceAfter.toLocaleString('vi-VN')}đ`;
      const balY = y + 16 * s;
      drawList.push((c) => {
        c.font = infoBoldFont;
        c.textAlign = 'left';
        c.fillStyle = '#000000';
        c.fillText('Số dư ví hiện tại:', padX, balY);

        c.font = infoMonoBold;
        c.textAlign = 'right';
        c.fillText(balStr, width - padX, balY);
      });
      y += 24 * s;
    }

    // TỔNG SỐ LƯỢNG MÓN
    const qtyY = y + 16 * s;
    drawList.push((c) => {
      c.font = infoFont;
      c.textAlign = 'left';
      c.fillStyle = '#000000';
      c.fillText('Tổng số món:', padX, qtyY);

      c.font = infoBoldFont;
      c.textAlign = 'right';
      c.fillText(`${ticket.totalQuantity} suất`, width - padX, qtyY);
    });
    y += 24 * s;
  } else {
    // === BILL MÓN CƠM / BẾP NƯỚC ===
    const kHeaderY = y + 17 * s;
    drawList.push((c) => {
      c.font = `bold ${Math.round(17 * s)}px ${fontSans}`;
      c.textAlign = 'left';
      c.fillStyle = '#000000';
      c.fillText('DANH SÁCH MÓN XUẤT BẾP:', padX, kHeaderY);
    });
    y += 25 * s;
    addSolidLine(1);

    const kitchenItemFont = `bold ${Math.round(20 * s)}px ${fontSans}`;
    const comboNoteFont = `italic ${Math.round(14 * s)}px ${fontSans}`;

    const kitchenItems: TicketItem[] =
      ticket.items && ticket.items.length > 0
        ? ticket.items
        : [
            {
              name: 'Suất ăn Căn tin',
              quantity: 1,
              price: 0,
              isFromCombo: false,
            },
          ];

    kitchenItems.forEach((it, idx) => {
      const itemTitle = `[ ${it.quantity} ]  ${(it.name || '').toUpperCase()}`;
      const lines = wrap(itemTitle, contentWidth, kitchenItemFont);

      for (const line of lines) {
        const lineY = y + 20 * s;
        drawList.push((c) => {
          c.font = kitchenItemFont;
          c.textAlign = 'left';
          c.fillStyle = '#000000';
          c.fillText(line, padX, lineY);
        });
        y += 26 * s;
      }

      if (it.isFromCombo) {
        const comboY = y + 14 * s;
        drawList.push((c) => {
          c.font = comboNoteFont;
          c.textAlign = 'left';
          c.fillStyle = '#000000';
          c.fillText('(Từ phần ăn Combo)', padX + 20 * s, comboY);
        });
        y += 20 * s;
      }

      if (idx < kitchenItems.length - 1) {
        y += 4 * s;
        const sepY = y;
        drawList.push((c) => {
          c.save();
          c.beginPath();
          c.setLineDash([4 * s, 3 * s]);
          c.moveTo(padX, sepY);
          c.lineTo(width - padX, sepY);
          c.strokeStyle = '#000000';
          c.lineWidth = 1.2;
          c.stroke();
          c.restore();
        });
        y += 6 * s;
      } else {
        y += 4 * s;
      }
    });

    addDashedLine();

    // TỔNG SỐ LƯỢNG MÓN
    const totalDishesY = y + 18 * s;
    const unitStr = ticketType === 'food' ? 'suất' : 'ly/phần';
    drawList.push((c) => {
      c.font = infoBoldFont;
      c.textAlign = 'left';
      c.fillStyle = '#000000';
      c.fillText('TỔNG SỐ LƯỢNG MÓN:', padX, totalDishesY);

      c.font = `bold ${Math.round(18 * s)}px ${fontMono}`;
      c.textAlign = 'right';
      c.fillText(`${ticket.totalQuantity} ${unitStr}`, width - padX, totalDishesY);
    });
    y += 26 * s;
  }

  // 4. GHI CHÚ (NẾU CÓ)
  const orderNote = order.note || order.notes;
  if (orderNote && orderNote.trim()) {
    addDashedLine();
    const noteY = y + 16 * s;
    drawList.push((c) => {
      c.font = `bold ${Math.round(16 * s)}px ${fontSans}`;
      c.textAlign = 'left';
      c.fillStyle = '#000000';
      c.fillText('GHI CHÚ:', padX, noteY);
    });
    y += 22 * s;

    const noteLines = wrap(orderNote.trim(), contentWidth - 10 * s, `${Math.round(15 * s)}px ${fontSans}`);
    for (const line of noteLines) {
      const lineY = y + 15 * s;
      drawList.push((c) => {
        c.font = `${Math.round(15 * s)}px ${fontSans}`;
        c.textAlign = 'left';
        c.fillStyle = '#000000';
        c.fillText(line, padX + 8 * s, lineY);
      });
      y += 20 * s;
    }
  }

  // 5. CHÂN TRANG GỌN TIẾT KIỆM GIẤY
  addDashedLine();
  const footMainY = y + 14 * s;
  drawList.push((c) => {
    c.font = `bold ${Math.round(14 * s)}px ${fontSans}`;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText('Chúc quý khách ngon miệng!', width / 2, footMainY);
  });
  y += 20 * s;

  // Cắt gọn khoảng trắng cuối phiếu (tránh tốn giấy vì ESC_POS_FEED_AND_CUT đã đẩy vừa đủ qua dao cắt)
  y += 6 * s;

  // Tạo canvas chuẩn với chiều cao thực tế chính xác
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = Math.ceil(y);
  const finalCtx = finalCanvas.getContext('2d')!;

  // Nền trắng tinh khiết
  finalCtx.fillStyle = '#ffffff';
  finalCtx.fillRect(0, 0, width, finalCanvas.height);

  // Thực thi vẽ toàn bộ nội dung
  for (const cmd of drawList) {
    cmd(finalCtx);
  }

  return finalCanvas.toDataURL('image/png');
}

/**
 * Render phiếu in thử nghiệm (Test Print) ra ảnh Canvas PNG với tiếng Việt sắc nét.
 */
export function renderTestTicketToCanvasImage(
  printerName: string,
  printerRole: string = 'Kiểm tra máy in',
  paperSize: 'k80' | 'k58' = 'k80'
): string {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser environment.');
  }

  const isK58 = paperSize === 'k58';
  const width = isK58 ? 384 : 576;
  const padX = isK58 ? 14 : 22;
  const s = isK58 ? 0.75 : 1;

  const fontSans = '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
  const fontMono = '"JetBrains Mono", Consolas, Menlo, monospace';

  type DrawCmd = (c: CanvasRenderingContext2D) => void;
  const drawList: DrawCmd[] = [];
  let y = 0;

  function addDashedLine() {
    y += 5 * s;
    const lineY = y;
    drawList.push((c) => {
      c.save();
      c.beginPath();
      c.setLineDash([6 * s, 4 * s]);
      c.moveTo(padX, lineY);
      c.lineTo(width - padX, lineY);
      c.strokeStyle = '#000000';
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    });
    y += 6 * s;
  }

  // Header
  const titleY = y + 24 * s;
  drawList.push((c) => {
    c.font = `bold ${Math.round(26 * s)}px ${fontSans}`;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText('CƠM NGON SIBA', width / 2, titleY);
  });
  y += 30 * s;

  const subTitleY = y + 18 * s;
  drawList.push((c) => {
    c.font = `bold ${Math.round(18 * s)}px ${fontSans}`;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText('PHIẾU IN THỬ NGHIỆM (TEST)', width / 2, subTitleY);
  });
  y += 24 * s;

  addDashedLine();

  const now = new Date();
  const timeStr = `${now.toLocaleTimeString('vi-VN')} · ${now.toLocaleDateString('vi-VN')}`;

  function addRow(label: string, val: string) {
    const rowY = y + 16 * s;
    drawList.push((c) => {
      c.font = `${Math.round(16 * s)}px ${fontSans}`;
      c.textAlign = 'left';
      c.fillStyle = '#000000';
      c.fillText(label, padX, rowY);

      c.font = `bold ${Math.round(16 * s)}px ${fontMono}`;
      c.textAlign = 'right';
      c.fillText(val, width - padX, rowY);
    });
    y += 22 * s;
  }

  addRow('Máy in:', printerName);
  addRow('Vai trò:', printerRole);
  addRow('Thời gian:', timeStr);
  addRow('Giao thức:', 'In ảnh POS nhiệt (QZ Tray)');

  addDashedLine();

  const successY = y + 18 * s;
  drawList.push((c) => {
    c.font = `bold ${Math.round(18 * s)}px ${fontSans}`;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText('KẾT NỐI VÀ IN ẤN HOÀN TOÀN THÀNH CÔNG!', width / 2, successY);
  });
  y += 26 * s;

  const subSuccessY = y + 14 * s;
  drawList.push((c) => {
    c.font = `${Math.round(14 * s)}px ${fontSans}`;
    c.textAlign = 'center';
    c.fillStyle = '#000000';
    c.fillText('Tiếng Việt sắc nét 100% · Không lỗi font', width / 2, subSuccessY);
  });
  y += 22 * s;

  addDashedLine();
  y += 8 * s;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = width;
  finalCanvas.height = Math.ceil(y);
  const finalCtx = finalCanvas.getContext('2d')!;
  finalCtx.fillStyle = '#ffffff';
  finalCtx.fillRect(0, 0, width, finalCanvas.height);

  for (const cmd of drawList) {
    cmd(finalCtx);
  }

  return finalCanvas.toDataURL('image/png');
}

// ============================================================
// ESC/POS COMMAND BUILDER (FALLBACK CHO LỆNH TEXT THÔ)
// ============================================================

// ============================================================
// ESC/POS FEED & CUT COMMANDS CHUẨN CÔNG NGHIỆP POS NHIỆT
// ============================================================

const ESC = '\x1B';
const GS = '\x1D';

/**
 * Lệnh ESC/POS đẩy giấy gọn tối đa và cắt giấy:
 * - \n (1 dòng tối thiểu) + \x1DV\x01 (Partial Cut) để cắt sát đuôi và giảm tối đa giấy trắng đầu tờ kế tiếp.
 */
export const ESC_POS_FEED_AND_CUT = '\n\x1DV\x01';

const CMD = {
  INIT: `${ESC}@`,
  ALIGN_LEFT: `${ESC}a\x00`,
  ALIGN_CENTER: `${ESC}a\x01`,
  ALIGN_RIGHT: `${ESC}a\x02`,
  BOLD_ON: `${ESC}E\x01`,
  BOLD_OFF: `${ESC}E\x00`,
  UNDERLINE_ON: `${ESC}-\x01`,
  UNDERLINE_OFF: `${ESC}-\x00`,
  TEXT_NORMAL: `${GS}!\x00`,
  TEXT_DOUBLE_HEIGHT: `${GS}!\x01`,
  TEXT_DOUBLE_WIDTH: `${GS}!\x10`,
  TEXT_LARGE: `${GS}!\x11`, // Double width + double height
  CUT_FULL: `${GS}V\x00`, // Full cut
  CUT_PARTIAL: `${GS}V\x01`, // Partial cut
  FEED_AND_CUT: ESC_POS_FEED_AND_CUT, // Feed lines & cut
};

/**
 * Tạo một chuỗi lệnh ESC/POS chuẩn cho máy in nhiệt.
 * - Đã chủ động loại bỏ dấu tiếng Việt (removeVietnameseTones) để tránh ký tự rác khi gửi UTF-8 vào máy in chỉ có CodePage 1 byte.
 */
export function buildEscPosCommands(
  ticket: OrderTicket,
  paperColumns: number = 40,
  walletBalanceAfter?: number
): string {
  const lineSeparator = '-'.repeat(paperColumns) + '\n';
  const doubleSeparator = '='.repeat(paperColumns) + '\n';
  const order = ticket.order;

  let buffer = '';

  // Khởi tạo máy in
  buffer += CMD.INIT;

  // 1. HÌNH THỨC ĂN NỔI BẬT NGAY ĐẦU PHIẾU
  buffer += CMD.ALIGN_CENTER;
  buffer += CMD.BOLD_ON + CMD.TEXT_LARGE;
  buffer += `${order.deliveryMethod === 'room_delivery' ? 'GIAO PHONG / MANG DI' : 'AN TAI CAN TIN'}\n`;
  buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  if (order.deliveryMethod === 'room_delivery' && order.roomNumber) {
    buffer += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
    buffer += `PHONG: ${removeVietnameseTones(order.roomNumber)}\n`;
    buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  }
  buffer += `${removeVietnameseTones(ticket.title || 'COM NGON SIBA')} - ${removeVietnameseTones(ticket.subtitle || 'PHIEU SUAT AN')}\n`;
  buffer += lineSeparator;

  // 2. MÃ ĐƠN HÀNG & KHÁCH HÀNG CỠ LỚN
  buffer += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
  buffer += `#${order.orderCode || order.id}\n`;
  buffer += `KH: ${removeVietnameseTones(order.userName || 'Khach hang')}\n`;
  buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  buffer += CMD.ALIGN_LEFT;
  if (order.userPhone) {
    buffer += `SDT: ${order.userPhone}\n`;
  }
  buffer += `Gio nhan: ${order.pickupTime || '--:--'} - ${order.targetDate || 'Hom nay'}\n`;

  buffer += lineSeparator;

  // 3. NỘI DUNG MÓN ĂN
  if (ticket.ticketType === 'total') {
    // === BILL TỔNG (Có số lượng, đơn giá và thành tiền) ===
    buffer += CMD.BOLD_ON;
    buffer += 'TEN MON                       SL    T.TIEN\n';
    buffer += CMD.BOLD_OFF;
    buffer += lineSeparator;

    for (const it of ticket.items) {
      const name = removeVietnameseTones(it.name || 'Suat an Can tin');
      const qtyStr = `${it.quantity}x`;
      const itemSubtotal = (it.price || 0) * (it.quantity || 1);
      const subtotalStr = `${itemSubtotal.toLocaleString('vi-VN')}d`;

      buffer += CMD.BOLD_ON;
      buffer += `${name}\n`;
      buffer += CMD.BOLD_OFF;

      // Căn lề số lượng và thành tiền
      const spaceCount = Math.max(2, paperColumns - qtyStr.length - subtotalStr.length - 4);
      buffer += `    ${qtyStr}${' '.repeat(spaceCount)}${subtotalStr}\n`;
    }

    buffer += doubleSeparator;

    // TỔNG TIỀN VÀ THANH TOÁN
    buffer += CMD.ALIGN_RIGHT;
    buffer += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
    const totalStr = `${(ticket.totalAmount || order.totalAmount || 0).toLocaleString('vi-VN')} d`;
    buffer += `TONG CONG: ${totalStr}\n`;
    buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;

    if (typeof walletBalanceAfter === 'number') {
      buffer += CMD.ALIGN_LEFT;
      buffer += `So du vi hien tai: ${walletBalanceAfter.toLocaleString('vi-VN')}d\n`;
    }

    buffer += CMD.ALIGN_LEFT;
    buffer += `Tong so mon:  ${ticket.totalQuantity} suat\n`;
  } else {
    // === BILL MÓN CƠM / BILL MÓN NƯỚC ===
    buffer += CMD.BOLD_ON;
    buffer += 'DANH SACH MON XUAT BEP:\n';
    buffer += CMD.BOLD_OFF;
    buffer += lineSeparator;

    for (const it of ticket.items) {
      buffer += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
      buffer += `[ ${it.quantity} ]  ${removeVietnameseTones(it.name || '').toUpperCase()}\n`;
      buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;

      if (it.isFromCombo) {
        buffer += `      (Tu phan an Combo)\n`;
      }
    }

    buffer += lineSeparator;
    buffer += CMD.BOLD_ON;
    buffer += `TONG SO LUONG MON: ${ticket.totalQuantity}\n`;
    buffer += CMD.BOLD_OFF;
  }

  // 4. GHI CHÚ (NẾU CÓ)
  const orderNote = order.note || order.notes;
  if (orderNote && orderNote.trim()) {
    buffer += lineSeparator;
    buffer += CMD.BOLD_ON;
    buffer += `GHI CHU: ${removeVietnameseTones(orderNote.trim())}\n`;
    buffer += CMD.BOLD_OFF;
  }

  // 5. CHÂN TRANG & THỜI GIAN IN
  buffer += lineSeparator;
  buffer += CMD.ALIGN_CENTER;
  const now = new Date();
  const printTimeStr = `${now.toLocaleTimeString('vi-VN')} · ${now.toLocaleDateString('vi-VN')}`;
  buffer += `In luc: ${printTimeStr}\n`;
  buffer += 'CHUC QUY KHACH NGON MIENG!\n';
  buffer += CMD.ALIGN_LEFT;

  // Đẩy giấy 6 dòng và cắt giấy chuẩn POS
  buffer += ESC_POS_FEED_AND_CUT;

  return buffer;
}

/**
 * Gửi lệnh in 1 phiếu trực tiếp tới máy in qua QZ Tray:
 * Ưu tiên 1: In dạng ẢNH ESC/POS Raw (hoặc Pixel Image) để hiển thị trọn vẹn 100% tiếng Việt có dấu và bố cục chuẩn POS.
 * Kèm lệnh đẩy giấy 6 dòng và cắt giấy (partial cut) ngay sau khi in ảnh.
 * Fallback: In lệnh ESC/POS text command (đã loại bỏ dấu có chủ đích để không bị rác ký tự).
 */
export async function printTicketAsImageToPrinter(
  printerName: string,
  ticket: OrderTicket,
  paperSize: 'k80' | 'k58' = 'k80',
  walletBalanceAfter?: number
): Promise<PrintBillResult> {
  const ticketTitle = ticket.subtitle || ticket.title || 'Phiếu in POS';

  if (!printerName || !printerName.trim()) {
    throw new Error(`Chưa chỉ định tên máy in cho "${ticketTitle}".`);
  }

  const conn = await connectQz();
  if (!conn.success) {
    throw new Error(conn.error || 'Chưa thể kết nối tới QZ Tray.');
  }

  const cleanPrinter = printerName.trim();
  const billType: BillType =
    ticket.ticketType === 'total' ? 'tong' : ticket.ticketType === 'food' ? 'com' : 'nuoc';

  // 1. Thử tạo ảnh Canvas PNG với font tiếng Việt sắc nét
  let dataUrl = '';
  try {
    dataUrl = renderTicketToCanvasImage(ticket, paperSize, walletBalanceAfter);
  } catch (renderErr) {
    console.warn('[qzPrintService] Không thể render ảnh phiếu trên Canvas, chuyển sang ESC/POS text:', renderErr);
  }

  if (dataUrl) {
    // 2. Thử gửi lệnh in dạng ẢNH ESC/POS Raw qua QZ Tray (tương thích máy in nhiệt POS nhiệt)
    // Bao gồm cả ảnh và lệnh đẩy 6 dòng + cắt giấy trong cùng một luồng công việc in
    try {
      const rawConfig = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
      const rawPrintData = [
        {
          type: 'raw',
          format: 'command',
          flavor: 'plain',
          data: '\x1B@\x1B3\x00',
          options: { encoding: 'UTF-8' },
        },
        {
          type: 'raw',
          format: 'image',
          flavor: 'base64',
          data: dataUrl,
          options: {
            language: 'ESCPOS',
            dotDensity: 'double',
          },
        },
        {
          type: 'raw',
          format: 'command',
          flavor: 'plain',
          data: ESC_POS_FEED_AND_CUT,
          options: { encoding: 'UTF-8' },
        },
      ];
      await qz.print(rawConfig, rawPrintData);
      return {
        printerName: cleanPrinter,
        ticketType: ticket.ticketType,
        billType,
        ticketTitle,
        success: true,
      };
    } catch (rawErr: any) {
      console.warn(
        `[qzPrintService] In RAW ESC/POS Image thất bại trên "${cleanPrinter}", thử chế độ Pixel Image:`,
        rawErr?.message || rawErr
      );

      // 3. Fallback sang Pixel Image (cho máy in cài driver Windows đồ họa / Generic)
      try {
        const pixelConfig = qz.configs.create(cleanPrinter, {
          scaleContent: false,
          rasterize: true,
          units: 'mm',
          margins: { top: 0, right: 0, bottom: 0, left: 0 },
        });
        const pixelPrintData = [
          {
            type: 'pixel',
            format: 'image',
            flavor: 'base64',
            data: dataUrl,
          },
        ];
        await qz.print(pixelConfig, pixelPrintData);

        // Sau khi in ảnh Pixel Image xong, gửi lệnh Raw đẩy giấy và cắt giấy
        try {
          const cutConfig = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
          await qz.print(cutConfig, [
            {
              type: 'raw',
              format: 'command',
              flavor: 'plain',
              data: ESC_POS_FEED_AND_CUT,
              options: { encoding: 'UTF-8' },
            },
          ]);
        } catch (cutErr) {
          console.warn('[qzPrintService] Gửi lệnh cắt giấy sau Pixel Image notice:', cutErr);
        }

        return {
          printerName: cleanPrinter,
          ticketType: ticket.ticketType,
          billType,
          ticketTitle,
          success: true,
        };
      } catch (pixelErr: any) {
        console.warn(
          `[qzPrintService] In Pixel Image cũng thất bại trên "${cleanPrinter}", chuyển sang lệnh text ESC/POS xử lý dấu:`,
          pixelErr?.message || pixelErr
        );
      }
    }
  }

  // 4. Fallback cuối cùng: In lệnh ESC/POS text command (đã chuẩn hóa không dấu có chủ đích và có lệnh cắt)
  const escPosData = buildEscPosCommands(
    ticket,
    paperSize === 'k58' ? 32 : 40,
    walletBalanceAfter
  );
  const config = qz.configs.create(cleanPrinter, {
    encoding: 'UTF-8',
  });
  const printData = [
    {
      type: 'raw',
      format: 'command',
      flavor: 'plain',
      data: escPosData,
      options: { encoding: 'UTF-8' },
    },
  ];

  await qz.print(config, printData);

  return {
    printerName: cleanPrinter,
    ticketType: ticket.ticketType,
    billType,
    ticketTitle,
    success: true,
  };
}

/**
 * Gửi lệnh in 1 phiếu trực tiếp tới một máy in cụ thể qua QZ Tray
 */
export async function printBillToPrinter(
  printerName: string,
  ticket: OrderTicket,
  walletBalanceAfter?: number,
  paperSize: 'k80' | 'k58' = 'k80'
): Promise<PrintBillResult> {
  return printTicketAsImageToPrinter(printerName, ticket, paperSize, walletBalanceAfter);
}

/**
 * In phiếu thử nghiệm (Test Print) cho từng máy in riêng biệt
 */
export async function printTestTicket(
  printerName: string,
  printerRole: string = 'Kiểm tra máy in',
  paperSize: 'k80' | 'k58' = 'k80'
): Promise<PrintBillResult> {
  if (!printerName || !printerName.trim()) {
    throw new Error('Vui lòng chọn hoặc nhập tên máy in cần in thử.');
  }

  const conn = await connectQz();
  if (!conn.success) {
    throw new Error(conn.error || 'Chưa thể kết nối tới QZ Tray.');
  }

  const cleanPrinter = printerName.trim();

  // 1. Thử in dạng ảnh Canvas PNG sắc nét tiếng Việt
  let dataUrl = '';
  try {
    dataUrl = renderTestTicketToCanvasImage(cleanPrinter, printerRole, paperSize);
  } catch (e) {
    console.warn('[printTestTicket] Canvas test render error:', e);
  }

  if (dataUrl) {
    try {
      const rawConfig = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
      await qz.print(rawConfig, [
        {
          type: 'raw',
          format: 'image',
          flavor: 'base64',
          data: dataUrl,
          options: {
            language: 'ESCPOS',
            dotDensity: 'double',
          },
        },
        {
          type: 'raw',
          format: 'command',
          flavor: 'plain',
          data: ESC_POS_FEED_AND_CUT,
          options: { encoding: 'UTF-8' },
        },
      ]);
      return {
        printerName: cleanPrinter,
        ticketType: 'total',
        billType: 'tong',
        ticketTitle: `Phiếu in thử (${printerRole})`,
        success: true,
      };
    } catch (rawErr) {
      console.warn('[printTestTicket] Raw image failed, trying pixel image:', rawErr);
      try {
        const pixelConfig = qz.configs.create(cleanPrinter, {
          scaleContent: false,
          rasterize: true,
          units: 'mm',
          margins: { top: 0, right: 0, bottom: 0, left: 0 },
        });
        await qz.print(pixelConfig, [
          {
            type: 'pixel',
            format: 'image',
            flavor: 'base64',
            data: dataUrl,
          },
        ]);

        // Sau khi in ảnh Pixel Image xong, gửi lệnh Raw đẩy giấy và cắt giấy
        try {
          const cutConfig = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
          await qz.print(cutConfig, [
            {
              type: 'raw',
              format: 'command',
              flavor: 'plain',
              data: ESC_POS_FEED_AND_CUT,
              options: { encoding: 'UTF-8' },
            },
          ]);
        } catch (cutErr) {
          console.warn('[printTestTicket] Gửi lệnh cắt sau pixel print:', cutErr);
        }

        return {
          printerName: cleanPrinter,
          ticketType: 'total',
          billType: 'tong',
          ticketTitle: `Phiếu in thử (${printerRole})`,
          success: true,
        };
      } catch (pixelErr) {
        console.warn('[printTestTicket] Pixel image failed, falling back to text:', pixelErr);
      }
    }
  }

  // Fallback text
  const cleanRole = removeVietnameseTones(printerRole);
  const now = new Date();
  const timeStr = `${now.toLocaleTimeString('vi-VN')} ${now.toLocaleDateString('vi-VN')}`;

  let buffer = '';
  buffer += CMD.INIT;
  buffer += CMD.ALIGN_CENTER;
  buffer += CMD.BOLD_ON + CMD.TEXT_LARGE;
  buffer += 'COM NGON SIBA\n';
  buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  buffer += '----------------------------------------\n';
  buffer += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
  buffer += 'PHIEU IN THU NGHIEM (TEST)\n';
  buffer += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  buffer += '----------------------------------------\n';
  buffer += CMD.ALIGN_LEFT;
  buffer += `May in:    ${cleanPrinter}\n`;
  buffer += `Vai tro:   ${cleanRole}\n`;
  buffer += `Thoi gian: ${timeStr}\n`;
  buffer += `Giao thuc: ESC/POS Raw qua QZ Tray\n`;
  buffer += '----------------------------------------\n';
  buffer += CMD.ALIGN_CENTER;
  buffer += CMD.BOLD_ON;
  buffer += 'KET NOI VA IN AN HOAN TOAN THANH CONG!\n';
  buffer += CMD.BOLD_OFF;
  buffer += '----------------------------------------\n';
  // Đẩy giấy 6 dòng và cắt giấy chuẩn POS
  buffer += ESC_POS_FEED_AND_CUT;

  const config = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
  const printData = [
    {
      type: 'raw',
      format: 'command',
      flavor: 'plain',
      data: buffer,
      options: { encoding: 'UTF-8' },
    },
  ];

  await qz.print(config, printData);

  return {
    printerName: cleanPrinter,
    ticketType: 'total',
    billType: 'tong',
    ticketTitle: `Phiếu in thử (${printerRole})`,
    success: true,
  };
}

/**
 * HÀM TỔNG HỢP: In 1 đơn hàng ra đúng các máy in vật lý tương ứng:
 * - Bill Tổng -> printerConfig.tongPrinterName
 * - Bill Món Cơm -> printerConfig.comPrinterName (chỉ in nếu đơn có món cơm)
 * - Bill Món Nước -> printerConfig.nuocPrinterName (chỉ in nếu đơn có món nước)
 *
 * Xử lý lỗi từng máy in độc lập bằng Promise.allSettled:
 * Nếu 1 máy in bị lỗi (hết giấy, mất kết nối), 2 máy còn lại vẫn in bình thường.
 */
export async function printOrderToAllPrinters(
  order: Order,
  menu: MenuItem[] = [],
  printerConfig: PrinterConfig,
  walletBalanceAfter?: number,
  paperSize: 'k80' | 'k58' = 'k80'
): Promise<MultiPrinterPrintResult> {
  // 1. Kiểm tra kết nối QZ Tray
  const conn = await connectQz();
  if (!conn.success) {
    return {
      success: false,
      fallbackNeeded: true,
      errorMessage: conn.error || 'Không tìm thấy QZ Tray đang chạy trên máy này.',
      results: [],
      hasErrors: true,
    };
  }

  // 2. Tạo danh sách các phiếu in theo logic chuẩn của dự án (tự động tách combo, lọc bỏ bill rỗng)
  const tickets = getOrderTickets(order, menu, printerConfig.splitBillsEnabled);

  // 3. Ghép phiếu in với máy in tương ứng
  interface PrintTask {
    ticket: OrderTicket;
    printerName: string;
    roleName: string;
  }

  const tasks: PrintTask[] = [];

  for (const t of tickets) {
    if (t.ticketType === 'total') {
      tasks.push({
        ticket: t,
        printerName: printerConfig.tongPrinterName || '',
        roleName: 'Máy in Bill Tổng',
      });
    } else if (t.ticketType === 'food') {
      // Chỉ gửi in bếp cơm nếu cấu hình máy in bếp cơm có tồn tại
      if (printerConfig.comPrinterName?.trim()) {
        tasks.push({
          ticket: t,
          printerName: printerConfig.comPrinterName.trim(),
          roleName: 'Máy in Bếp Cơm',
        });
      }
    } else if (t.ticketType === 'drink') {
      // Chỉ gửi in bếp nước nếu cấu hình máy in bếp nước có tồn tại
      if (printerConfig.nuocPrinterName?.trim()) {
        tasks.push({
          ticket: t,
          printerName: printerConfig.nuocPrinterName.trim(),
          roleName: 'Máy in Bếp Nước',
        });
      }
    }
  }

  // 4. Thực thi in TUẦN TỰ LẦN LƯỢT TỪNG PHIẾU theo đúng quy trình bắt buộc:
  //    1. Chọn máy in cấu hình
  //    2. Gửi nội dung đầy đủ (ảnh có font tiếng Việt hoặc text)
  //    3. Feed 6 dòng giấy (~25-30mm) đẩy nội dung hoàn toàn qua khỏi dao cắt
  //    4. Lệnh cắt giấy (partial cut / full cut)
  //    5. Tự động markBillPrinted cho phiếu tương ứng
  //    6. Nghỉ 600ms giữa các phiếu để dao cắt hoàn thành hành trình trước khi in phiếu kế tiếp
  const results: PrintBillResult[] = [];

  for (let i = 0; i < tasks.length; i++) {
    const { ticket, printerName, roleName } = tasks[i];
    const ticketTitle = ticket.subtitle || ticket.title;
    const billType: BillType =
      ticket.ticketType === 'total' ? 'tong' : ticket.ticketType === 'food' ? 'com' : 'nuoc';

    if (!printerName || !printerName.trim()) {
      results.push({
        printerName: '(Chưa cấu hình)',
        ticketType: ticket.ticketType,
        billType,
        ticketTitle,
        success: false,
        error: `Chưa cấu hình tên máy in cho [${roleName}]`,
      });
      continue;
    }

    try {
      console.info(`[qzPrintService] Bắt đầu in [${roleName}] "${ticketTitle}" trên máy in "${printerName.trim()}"...`);
      const res = await printBillToPrinter(
        printerName.trim(),
        ticket,
        ticket.ticketType === 'total' ? walletBalanceAfter : undefined,
        paperSize
      );

      results.push(res);

      if (res.success && order.id) {
        try {
          await markBillPrinted(order.id, billType);
        } catch (err) {
          console.warn('[qzPrintService] Auto markBillPrinted notice:', err);
        }
      }

      // Giãn cách an toàn giữa các phiếu (600ms) để cụm dao cắt hoàn thành và bộ đệm máy in sẵn sàng cho phiếu kế tiếp
      if (i < tasks.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    } catch (err: any) {
      console.warn(`[qzPrintService] Lỗi in tại ${roleName} ("${printerName}"):`, err);
      results.push({
        printerName: printerName.trim(),
        ticketType: ticket.ticketType,
        billType,
        ticketTitle,
        success: false,
        error: err?.message || 'Lỗi gửi lệnh in ESC/POS tới máy in.',
      });
    }
  }

  const hasErrors = results.some((r) => !r.success);
  const successCount = results.filter((r) => r.success).length;

  return {
    success: successCount > 0,
    hasErrors,
    results,
    fallbackNeeded: successCount === 0 && tasks.length > 0,
    errorMessage: hasErrors
      ? `Một số phiếu in gặp sự cố: ${results
          .filter((r) => !r.success)
          .map((r) => `${r.ticketTitle} (${r.error})`)
          .join('; ')}`
      : undefined,
  };
}

/**
 * In riêng 1 phiếu in đơn lẻ (chỉ in Bill Tổng, hoặc chỉ in Bếp Cơm, hoặc chỉ in Bếp Nước)
 */
export async function printSingleTicket(
  order: Order,
  ticket: OrderTicket,
  printerConfig: PrinterConfig,
  walletBalanceAfter?: number,
  paperSize: 'k80' | 'k58' = 'k80'
): Promise<PrintBillResult> {
  const conn = await connectQz();
  const billType: BillType =
    ticket.ticketType === 'total' ? 'tong' : ticket.ticketType === 'food' ? 'com' : 'nuoc';
  const ticketTitle = ticket.subtitle || ticket.title;

  if (!conn.success) {
    return {
      printerName: '',
      ticketType: ticket.ticketType,
      billType,
      ticketTitle,
      success: false,
      error: conn.error || 'Không tìm thấy QZ Tray đang chạy trên máy này.',
    };
  }

  let targetPrinter = printerConfig.tongPrinterName || '';
  if (ticket.ticketType === 'food' && printerConfig.comPrinterName?.trim()) {
    targetPrinter = printerConfig.comPrinterName.trim();
  } else if (ticket.ticketType === 'drink' && printerConfig.nuocPrinterName?.trim()) {
    targetPrinter = printerConfig.nuocPrinterName.trim();
  }

  if (!targetPrinter || !targetPrinter.trim()) {
    return {
      printerName: '(Chưa cấu hình)',
      ticketType: ticket.ticketType,
      billType,
      ticketTitle,
      success: false,
      error: `Chưa cấu hình máy in cho phiếu [${ticketTitle}]`,
    };
  }

  try {
    const res = await printBillToPrinter(
      targetPrinter.trim(),
      ticket,
      ticket.ticketType === 'total' ? walletBalanceAfter : undefined,
      paperSize
    );

    if (res.success && order.id) {
      try {
        await markBillPrinted(order.id, billType);
      } catch (e) {
        console.warn('[printSingleTicket] markBillPrinted warning:', e);
      }
    }

    return res;
  } catch (err: any) {
    return {
      printerName: targetPrinter.trim(),
      ticketType: ticket.ticketType,
      billType,
      ticketTitle,
      success: false,
      error: err?.message || 'Lỗi gửi lệnh in ESC/POS tới máy in.',
    };
  }
}

// ============================================================
// IN BILL TỔNG GỘP QUẦY BẾP & QUẦY BAR (CONSOLIDATED SUMMARY)
// ============================================================

/**
 * Render Bill Tổng gộp (Quầy Bếp hoặc Quầy Bar) ra ảnh PNG đen trắng 203 DPI
 * giữ nguyên 100% tiếng Việt có dấu sắc nét cho máy in nhiệt K80 / K58.
 */
export function renderConsolidatedTicketToCanvasImage(
  ticket: ConsolidatedSummaryTicket,
  paperSize: 'k80' | 'k58' = 'k80',
  siteName?: string
): string {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser/DOM environment.');
  }

  const isK58 = paperSize === 'k58';
  const width = isK58 ? 384 : 576;
  const padX = isK58 ? 14 : 22;
  const contentWidth = width - padX * 2;
  const s = isK58 ? 0.75 : 1;

  const fontSans = '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
  const fontMono = '"JetBrains Mono", "SF Pro Text", Consolas, Menlo, monospace';

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 4000;
  const mCtx = measureCanvas.getContext('2d')!;

  function wrap(text: string, maxWidth: number, font: string): string[] {
    mCtx.font = font;
    const words = (text || '').trim().split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (!w) continue;
      if (mCtx.measureText(w).width > maxWidth) {
        if (cur) {
          lines.push(cur);
          cur = '';
        }
        let chunk = '';
        for (const char of w) {
          if (mCtx.measureText(chunk + char).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = char;
          } else {
            chunk += char;
          }
        }
        if (chunk) cur = chunk;
        continue;
      }
      const test = cur ? `${cur} ${w}` : w;
      if (mCtx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines.length > 0 ? lines : [''];
  }

  type DrawCmd = (c: CanvasRenderingContext2D) => void;
  const drawList: DrawCmd[] = [];
  let y = 0;

  function addDashedLine() {
    y += 5 * s;
    const lineY = y;
    drawList.push((c) => {
      c.save();
      c.beginPath();
      c.setLineDash([6 * s, 4 * s]);
      c.moveTo(padX, lineY);
      c.lineTo(width - padX, lineY);
      c.strokeStyle = '#000000';
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    });
    y += 6 * s;
  }

  function addSolidLine(lineWidth = 1.5) {
    y += 8 * s;
    const lineY = y;
    drawList.push((c) => {
      c.beginPath();
      c.setLineDash([]);
      c.moveTo(padX, lineY);
      c.lineTo(width - padX, lineY);
      c.strokeStyle = '#000000';
      c.lineWidth = lineWidth;
      c.stroke();
    });
    y += 10 * s;
  }

  function addCenteredText(text: string, fontSize: number, weight = '800', extraGap = 4) {
    const font = `${weight} ${Math.round(fontSize * s)}px ${fontSans}`;
    const lines = wrap(text, contentWidth, font);
    const lineHeight = Math.round(fontSize * s * 1.28);
    for (const line of lines) {
      y += lineHeight;
      const drawY = y;
      drawList.push((c) => {
        c.font = font;
        c.fillStyle = '#000000';
        c.textAlign = 'center';
        c.fillText(line, width / 2, drawY);
      });
    }
    y += extraGap * s;
  }

  function addBoxedHeader(text: string, fontSize: number) {
    const font = `900 ${Math.round(fontSize * s)}px ${fontSans}`;
    const lines = wrap(text, contentWidth - 20 * s, font);
    const lineHeight = Math.round(fontSize * s * 1.3);
    const boxPadY = 8 * s;
    const boxHeight = lines.length * lineHeight + boxPadY * 2;
    const boxY = y + 4 * s;

    drawList.push((c) => {
      c.save();
      c.strokeStyle = '#000000';
      c.lineWidth = 2.5;
      c.setLineDash([]);
      c.strokeRect(padX, boxY, contentWidth, boxHeight);
      c.font = font;
      c.fillStyle = '#000000';
      c.textAlign = 'center';
      lines.forEach((line, idx) => {
        c.fillText(line, width / 2, boxY + boxPadY + (idx + 1) * lineHeight - 4 * s);
      });
      c.restore();
    });

    y = boxY + boxHeight + 8 * s;
  }

  function addInfoRow(label: string, value: string, boldValue = true) {
    const labelFont = `600 ${Math.round(19 * s)}px ${fontSans}`;
    const valFont = `${boldValue ? '800' : '600'} ${Math.round(19 * s)}px ${fontMono}`;
    const lineHeight = Math.round(25 * s);
    y += lineHeight;
    const drawY = y;
    drawList.push((c) => {
      c.fillStyle = '#000000';
      c.font = labelFont;
      c.textAlign = 'left';
      c.fillText(label, padX, drawY);
      c.font = valFont;
      c.textAlign = 'right';
      c.fillText(value, width - padX, drawY);
    });
  }

  const now = new Date();
  const printTimeStr = `${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ${now.toLocaleDateString('vi-VN')}`;

  // Header
  addCenteredText(ticket.title || 'CƠM NGON SIBA', 28, '900', 4);
  addBoxedHeader(
    ticket.type === 'kitchen' ? 'BILL TỔNG QUẦY BẾP' : 'BILL TỔNG QUẦY BAR',
    24
  );
  addCenteredText(
    ticket.type === 'kitchen' ? '(MÓN CƠM · BÚN · PHỞ · MÓN ĂN)' : '(MÓN NƯỚC · TRÀ · CÀ PHÊ · GIẢI KHÁT)',
    16,
    '700',
    2
  );
  if (siteName) {
    addCenteredText(`Cơ sở: ${siteName}`, 17, '700', 2);
  }

  addDashedLine();
  addInfoRow('Ngày suất ăn:', ticket.dateRangeLabel, true);
  addInfoRow('Giờ in tổng:', printTimeStr, false);
  addInfoRow('Số đơn gộp:', `${ticket.orderCount} đơn`, true);
  addInfoRow('Tổng số món:', `${ticket.items.length} loại · ${ticket.totalQuantity} phần`, true);
  addInfoRow('Tại quầy / Giao phòng:', `${ticket.totalDineInQty} / ${ticket.totalRoomDeliveryQty}`, true);
  addSolidLine(2);

  // Table header
  const colHdrY = y + Math.round(22 * s);
  drawList.push((c) => {
    c.fillStyle = '#000000';
    c.font = `800 ${Math.round(18 * s)}px ${fontSans}`;
    c.textAlign = 'left';
    c.fillText('TÊN MÓN', padX, colHdrY);
    c.textAlign = 'right';
    c.fillText('SL', width - padX, colHdrY);
  });
  y = colHdrY + 6 * s;
  addSolidLine(1.5);

  // Items
  const qtyColWidth = 86 * s;
  const nameColWidth = contentWidth - qtyColWidth - 8 * s;

  ticket.items.forEach((item, idx) => {
    const nameFont = `800 ${Math.round(21 * s)}px ${fontSans}`;
    const qtyFont = `900 ${Math.round(24 * s)}px ${fontMono}`;
    const subFont = `600 ${Math.round(16 * s)}px ${fontSans}`;

    const nameLines = wrap(`${idx + 1}. ${item.name}`, nameColWidth, nameFont);
    const lineHeight = Math.round(27 * s);

    nameLines.forEach((line, lIdx) => {
      y += lineHeight;
      const drawY = y;
      drawList.push((c) => {
        c.fillStyle = '#000000';
        c.font = nameFont;
        c.textAlign = 'left';
        c.fillText(line, padX, drawY);
        if (lIdx === 0) {
          c.font = qtyFont;
          c.textAlign = 'right';
          c.fillText(`x${item.quantity}`, width - padX, drawY);
        }
      });
    });

    // Sub-details: Tại quầy / Giao phòng / tách combo
    const subParts: string[] = [];
    if (item.dineInQty > 0) subParts.push(`Quầy: ${item.dineInQty}`);
    if (item.roomDeliveryQty > 0) subParts.push(`Phòng: ${item.roomDeliveryQty}`);
    if (item.fromComboQty > 0) subParts.push(`Tách combo: ${item.fromComboQty}`);
    if (subParts.length > 0) {
      const subText = `   (${subParts.join(' · ')})`;
      y += Math.round(20 * s);
      const drawY = y;
      drawList.push((c) => {
        c.fillStyle = '#000000';
        c.font = subFont;
        c.textAlign = 'left';
        c.fillText(subText, padX, drawY);
      });
    }

    if (idx < ticket.items.length - 1) {
      y += 6 * s;
      const sepY = y;
      drawList.push((c) => {
        c.save();
        c.beginPath();
        c.setLineDash([3 * s, 3 * s]);
        c.moveTo(padX, sepY);
        c.lineTo(width - padX, sepY);
        c.strokeStyle = '#000000';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
      });
      y += 4 * s;
    }
  });

  addSolidLine(2);
  addInfoRow(
    ticket.type === 'kitchen' ? 'TỔNG SUẤT BẾP:' : 'TỔNG LY/MÓN BAR:',
    `${ticket.totalQuantity}`,
    true
  );
  addDashedLine();
  addCenteredText('--- HẾT BILL TỔNG ---', 15, '700', 2);

  const finalHeight = Math.ceil(y + 6 * s);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = finalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, finalHeight);
  drawList.forEach((cmd) => cmd(ctx));

  return canvas.toDataURL('image/png');
}

/**
 * Tạo lệnh ESC/POS text không dấu dự phòng cho Bill Tổng Quầy Bếp / Quầy Bar
 */
export function buildConsolidatedEscPosCommands(
  ticket: ConsolidatedSummaryTicket,
  lineWidth = 40,
  siteName?: string
): string {
  const sep = '-'.repeat(lineWidth) + '\n';
  const now = new Date();
  const printTimeStr = `${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ${now.toLocaleDateString('vi-VN')}`;

  let buf = '';
  buf += CMD.INIT;
  buf += CMD.ALIGN_CENTER;
  buf += CMD.BOLD_ON + CMD.TEXT_LARGE;
  buf += `${removeVietnameseTones(ticket.title || 'COM NGON SIBA')}\n`;
  buf += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  buf += sep;
  buf += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
  buf += `${ticket.type === 'kitchen' ? 'BILL TONG QUAY BEP' : 'BILL TONG QUAY BAR'}\n`;
  buf += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  if (siteName) {
    buf += `Co so: ${removeVietnameseTones(siteName)}\n`;
  }
  buf += sep;
  buf += CMD.ALIGN_LEFT;
  buf += `Ngay: ${ticket.dateRangeLabel}\n`;
  buf += `In luc: ${printTimeStr}\n`;
  buf += `So don gop: ${ticket.orderCount} don\n`;
  buf += `Tong: ${ticket.items.length} loai | ${ticket.totalQuantity} phan\n`;
  buf += `Quay: ${ticket.totalDineInQty} | Giao phong: ${ticket.totalRoomDeliveryQty}\n`;
  buf += sep;

  ticket.items.forEach((it, idx) => {
    const cleanName = removeVietnameseTones(`${idx + 1}. ${it.name}`);
    const qtyStr = `x${it.quantity}`;
    const pad = Math.max(1, lineWidth - cleanName.length - qtyStr.length);
    buf += CMD.BOLD_ON + `${cleanName}${' '.repeat(pad)}${qtyStr}\n` + CMD.BOLD_OFF;
    const subParts: string[] = [];
    if (it.dineInQty > 0) subParts.push(`Quay:${it.dineInQty}`);
    if (it.roomDeliveryQty > 0) subParts.push(`Phong:${it.roomDeliveryQty}`);
    if (it.fromComboQty > 0) subParts.push(`Combo:${it.fromComboQty}`);
    if (subParts.length > 0) {
      buf += `   (${subParts.join(' | ')})\n`;
    }
  });

  buf += sep;
  buf += CMD.BOLD_ON + CMD.TEXT_DOUBLE_HEIGHT;
  buf += `TONG CONG: ${ticket.totalQuantity} PHAN\n`;
  buf += CMD.TEXT_NORMAL + CMD.BOLD_OFF;
  buf += CMD.ALIGN_CENTER;
  buf += '--- HET BILL TONG ---\n';
  buf += ESC_POS_FEED_AND_CUT;
  return buf;
}

/**
 * In 1 Bill Tổng (Quầy Bếp hoặc Quầy Bar) tới 1 máy in cụ thể qua QZ Tray
 */
export async function printConsolidatedTicketToPrinter(
  printerName: string,
  ticket: ConsolidatedSummaryTicket,
  paperSize: 'k80' | 'k58' = 'k80',
  siteName?: string
): Promise<PrintBillResult> {
  const cleanPrinter = printerName.trim();
  const billType: BillType = ticket.type === 'kitchen' ? 'com' : 'nuoc';
  const ticketType: 'food' | 'drink' = ticket.type === 'kitchen' ? 'food' : 'drink';
  const ticketTitle = ticket.subtitle;

  let dataUrl = '';
  try {
    dataUrl = renderConsolidatedTicketToCanvasImage(ticket, paperSize, siteName);
  } catch (e) {
    console.warn('[printConsolidatedTicketToPrinter] Canvas render error:', e);
  }

  if (dataUrl) {
    try {
      const rawConfig = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
      await qz.print(rawConfig, [
        {
          type: 'raw',
          format: 'image',
          flavor: 'base64',
          data: dataUrl,
          options: { language: 'ESCPOS', dotDensity: 'double' },
        },
        {
          type: 'raw',
          format: 'command',
          flavor: 'plain',
          data: ESC_POS_FEED_AND_CUT,
          options: { encoding: 'UTF-8' },
        },
      ]);
      return { printerName: cleanPrinter, ticketType, billType, ticketTitle, success: true };
    } catch (rawErr) {
      console.warn('[printConsolidatedTicketToPrinter] Raw image failed, trying pixel image:', rawErr);
      try {
        const pixelConfig = qz.configs.create(cleanPrinter, {
          scaleContent: false,
          rasterize: true,
          units: 'mm',
          margins: { top: 0, right: 0, bottom: 0, left: 0 },
        });
        await qz.print(pixelConfig, [
          { type: 'pixel', format: 'image', flavor: 'base64', data: dataUrl },
        ]);
        try {
          const cutConfig = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
          await qz.print(cutConfig, [
            {
              type: 'raw',
              format: 'command',
              flavor: 'plain',
              data: ESC_POS_FEED_AND_CUT,
              options: { encoding: 'UTF-8' },
            },
          ]);
        } catch {}
        return { printerName: cleanPrinter, ticketType, billType, ticketTitle, success: true };
      } catch (pixelErr) {
        console.warn('[printConsolidatedTicketToPrinter] Pixel image failed, fallback text:', pixelErr);
      }
    }
  }

  // Fallback ESC/POS text
  const escPosData = buildConsolidatedEscPosCommands(ticket, paperSize === 'k58' ? 32 : 40, siteName);
  const config = qz.configs.create(cleanPrinter, { encoding: 'UTF-8' });
  await qz.print(config, [
    {
      type: 'raw',
      format: 'command',
      flavor: 'plain',
      data: escPosData,
      options: { encoding: 'UTF-8' },
    },
  ]);
  return { printerName: cleanPrinter, ticketType, billType, ticketTitle, success: true };
}

/**
 * In danh sách Bill Tổng (Quầy Bếp & Quầy Bar) qua QZ Tray:
 * - Bill Tổng Quầy Bếp -> comPrinterName (fallback tongPrinterName)
 * - Bill Tổng Quầy Bar -> nuocPrinterName (fallback tongPrinterName)
 */
export async function printConsolidatedBills(
  tickets: ConsolidatedSummaryTicket[],
  printerConfig: PrinterConfig,
  paperSize: 'k80' | 'k58' = 'k80',
  siteName?: string
): Promise<MultiPrinterPrintResult> {
  if (!tickets || tickets.length === 0) {
    return { success: false, results: [], hasErrors: false, errorMessage: 'Không có phiếu tổng để in.' };
  }

  const conn = await connectQz();
  if (!conn.success) {
    return {
      success: false,
      fallbackNeeded: true,
      errorMessage: conn.error || 'Không tìm thấy QZ Tray đang chạy trên máy này.',
      results: [],
      hasErrors: true,
    };
  }

  const results: PrintBillResult[] = [];
  for (let i = 0; i < tickets.length; i++) {
    const ticket = tickets[i];
    const targetPrinter =
      ticket.type === 'kitchen'
        ? printerConfig.comPrinterName?.trim() || printerConfig.tongPrinterName?.trim() || ''
        : printerConfig.nuocPrinterName?.trim() || printerConfig.tongPrinterName?.trim() || '';

    const billType: BillType = ticket.type === 'kitchen' ? 'com' : 'nuoc';
    const ticketType: 'food' | 'drink' = ticket.type === 'kitchen' ? 'food' : 'drink';

    if (!targetPrinter) {
      results.push({
        printerName: '(Chưa cấu hình)',
        ticketType,
        billType,
        ticketTitle: ticket.subtitle,
        success: false,
        error: `Chưa cấu hình máy in cho ${ticket.subtitle}`,
      });
      continue;
    }

    try {
      const res = await printConsolidatedTicketToPrinter(targetPrinter, ticket, paperSize, siteName);
      results.push(res);
      if (i < tickets.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    } catch (err: any) {
      results.push({
        printerName: targetPrinter,
        ticketType,
        billType,
        ticketTitle: ticket.subtitle,
        success: false,
        error: err?.message || 'Lỗi gửi lệnh in Bill Tổng.',
      });
    }
  }

  const successCount = results.filter((r) => r.success).length;
  const hasErrors = results.some((r) => !r.success);

  return {
    success: successCount > 0,
    hasErrors,
    results,
    fallbackNeeded: successCount === 0,
    errorMessage: hasErrors
      ? results
          .filter((r) => !r.success)
          .map((r) => `${r.ticketTitle} (${r.error})`)
          .join('; ')
      : undefined,
  };
}

