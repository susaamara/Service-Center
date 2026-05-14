import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { formatCurrency } from '../utils/currency';
import { getReceiptPaperWidth, getReceiptPrintPageSize, isThermalReceiptLayout } from '../utils/receiptProfile';
import { useTranslation } from 'react-i18next';

// Receipt component that will be printed
const Receipt = ({ saleData, businessInfo, currency = 'USD', settings = {}, showLogo = true }) => {
  const { t } = useTranslation();
  if (!saleData) return <div style={{ padding: 16 }}>{t('receipt.noData', 'No sale data')}</div>;
  // Support both top-level items and payload.items (e.g. dummy transactions / SaleDetailModal)
  const items = Array.isArray(saleData?.items) ? saleData.items : (Array.isArray(saleData?.payload?.items) ? saleData.payload.items : []);
  // Calculate totals
  const subtotal = items.reduce((sum, item) => sum + (Number(item.unitPrice || item.price || 0) * Number(item.quantity || 0)), 0) || 0;
  const totalDiscount = saleData.discountAmount !== undefined ? Number(saleData.discountAmount) : (items.reduce((sum, item) => sum + Number(item.discountAmount || item.discount || 0), 0) || 0);
  const tax = saleData.taxAmount || 0;
  const netTotal = saleData.netAmount ?? saleData.netTotal ?? saleData.totalAmount ?? (subtotal - totalDiscount + tax);

  const formatPrice = (val) => {
    return formatCurrency(val, currency);
  };

  const thermal = isThermalReceiptLayout(settings);
  const doc = !thermal;
  const paperW = getReceiptPaperWidth(settings);
  const receiptFont = thermal ? '12px' : '14px';
  const compactPad = thermal ? '1.5mm' : '18mm';
  const compactLineHeight = thermal ? '1.25' : '1.45';
  const addressPos = (settings.receiptStoreAddressPosition || 'bottom').toString().toLowerCase() === 'top' ? 'top' : 'bottom';
  const hasStoreInfo = !!(businessInfo.name || businessInfo.address || businessInfo.phone || businessInfo.email);
  const storeInfoBlock = hasStoreInfo ? (
    <div style={{ marginBottom: thermal ? '8px' : '12px', fontSize: thermal ? '10px' : '11px', color: '#111', textAlign: 'center' }}>
      {businessInfo.name && <div style={{ fontWeight: '800', textTransform: 'uppercase' }}>{businessInfo.name}</div>}
      {businessInfo.address && <div style={{ marginTop: 2, whiteSpace: 'pre-wrap' }}>{businessInfo.address}</div>}
      {businessInfo.phone && <div style={{ marginTop: 2 }}>Tel: {businessInfo.phone}</div>}
      {businessInfo.email && <div style={{ marginTop: 2 }}>{businessInfo.email}</div>}
    </div>
  ) : null;
  return (
    <div className="receipt-container" style={{
      fontFamily: "'Inter', 'Segoe UI', Roboto, sans-serif",
      fontSize: receiptFont,
      width: paperW,
      margin: thermal ? '0' : '0 auto',
      padding: compactPad,
      lineHeight: compactLineHeight,
      backgroundColor: '#fff',
      color: '#000',
      boxSizing: 'border-box',
      minHeight: (doc && (settings.receiptPaperSize === 'A4' || settings.receiptPaperSize === 'Letter')) ? '297mm' : 'auto'
    }}>
      <div className="receipt-inner">
        {/* Logo Section */}
        {showLogo && (settings.logoPath || settings.receiptLogo) && (
          <div style={{ textAlign: 'center', marginBottom: thermal ? '2px' : '14px', marginTop: '0' }}>
            <img
              src={settings.receiptLogo || (settings.logoPath.startsWith('http') ? settings.logoPath : `${window.location.origin}/uploads/${settings.logoPath}`)}
              alt="Logo"
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              style={{
                maxWidth: thermal ? '60mm' : '100mm',
                maxHeight: thermal ? '25mm' : '35mm',
                objectFit: 'contain',
                marginBottom: thermal ? '2px' : '5px'
              }}
            />
          </div>
        )}

        {/* Store info at TOP (optional) */}
        {addressPos === 'top' && storeInfoBlock}

        <div style={{ borderTop: thermal ? '1px dashed #000' : '2px solid #333', margin: thermal ? '6px 0' : '14px 0' }}></div>

        {/* Transaction Info */}
        <div style={{ marginBottom: doc ? '14px' : '6px' }}>
          <h2 style={{ textAlign: 'center', fontSize: thermal ? '13px' : '16px', fontWeight: 'bold', margin: '0 0 6px 0' }}>
            {String(saleData.type || '').toLowerCase() === 'return'
              ? t('receipt.returnReceipt', { defaultValue: 'Return receipt' })
              : (String(saleData.type || '').toLowerCase() === 'quotation'
                  ? t('receipt.quotationReceipt', { defaultValue: 'Quotation' })
                  : t('receipt.salesReceipt', { defaultValue: 'Sales receipt' }))}
          </h2>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: thermal ? '10.5px' : '12px', gap: '8px', flexWrap: 'wrap' }}>
            <span>{t('receipt.transactionId', { defaultValue: 'Transaction ID' })}: {saleData.transactionId || saleData.id || `TXN-${Date.now()}`}</span>
            <span>{t('receipt.date')}: {new Date(saleData.createdAt || Date.now()).toLocaleDateString()}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: thermal ? '10.5px' : '12px', gap: '8px', flexWrap: 'wrap', marginTop: thermal ? '2px' : '4px' }}>
            <span>{t('receipt.cashier')}: {saleData.user?.username || t('receipt.admin')}</span>
            <span>{t('receipt.time')}: {new Date(saleData.createdAt || Date.now()).toLocaleTimeString()}</span>
          </div>
          {(saleData.customerName || saleData.customerPhone || saleData.customerEmail || saleData.customerAddress || saleData.customerNotes) && (
            <div style={{ marginTop: thermal ? '6px' : '10px', paddingTop: thermal ? '6px' : '8px', borderTop: thermal ? '1px dashed #000' : '1px solid #ccc', fontSize: thermal ? '10.5px' : '12px', textAlign: 'left' }}>
              <div style={{ fontWeight: '700', marginBottom: thermal ? '2px' : '4px' }}>{t('customers.customer', 'Customer')}</div>
              {(saleData.customerName || saleData.customerPhone) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  {saleData.customerPhone && (
                    <div style={{ whiteSpace: 'nowrap' }}>
                      {t('customers.phone')}: {saleData.customerPhone}
                    </div>
                  )}
                  {saleData.customerName && (
                    <div style={{ fontWeight: '700' }}>
                      {saleData.customerName}
                    </div>
                  )}
                </div>
              )}
              {saleData.customerEmail && <div>{t('customers.email')}: {saleData.customerEmail}</div>}
              {saleData.customerAddress && <div style={{ whiteSpace: 'pre-wrap' }}>{saleData.customerAddress}</div>}
              {saleData.customerNotes && <div style={{ marginTop: '4px', fontStyle: 'italic' }}>{saleData.customerNotes}</div>}
              <div style={{ borderTop: thermal ? '1px dashed #000' : '1px solid #ccc', marginTop: thermal ? '6px' : '10px' }} />
            </div>
          )}
        </div>

        <div style={{ borderTop: thermal ? '2px solid #000' : '2px solid #333', margin: thermal ? '6px 0' : '8px 0' }}></div>

        {/* Items Table */}
        <table style={{
          width: '100%',
          borderCollapse: 'collapse',
          marginBottom: doc ? '14px' : '6px',
          tableLayout: 'fixed',
          border: doc ? '1px solid #ccc' : 'none'
        }}>
          <thead>
            <tr style={{
              borderBottom: doc ? '1px solid #ccc' : '1px solid #000',
              backgroundColor: doc ? '#f3f4f6' : 'transparent'
            }}>
              <th style={{ width: thermal ? '60%' : '58%', textAlign: 'left', padding: doc ? '8px 6px' : '3px 0', fontSize: thermal ? '10.5px' : '12px', border: doc ? '1px solid #ddd' : 'none', fontWeight: '700' }}>{t('receipt.itemDesc')}</th>
              <th style={{ width: thermal ? '10%' : '12%', textAlign: 'center', padding: doc ? '8px 6px' : '3px 0', fontSize: thermal ? '10.5px' : '12px', border: doc ? '1px solid #ddd' : 'none', fontWeight: '700', whiteSpace: 'nowrap' }}>{t('receipt.qty')}</th>
              <th style={{ width: thermal ? '13%' : '15%', textAlign: 'right', padding: doc ? '8px 6px' : '3px 0', fontSize: thermal ? '10.5px' : '12px', border: doc ? '1px solid #ddd' : 'none', fontWeight: '700', whiteSpace: 'nowrap' }}>{t('receipt.disc')}</th>
              <th style={{ width: thermal ? '17%' : '15%', textAlign: 'right', padding: doc ? '8px 6px' : '3px 0', fontSize: thermal ? '10.5px' : '12px', border: doc ? '1px solid #ddd' : 'none', fontWeight: '700', whiteSpace: 'nowrap' }}>{t('receipt.total')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index} style={{ borderBottom: doc ? '1px solid #eee' : 'none' }}>
                <td style={{ padding: doc ? '8px 6px' : '6px 0', verticalAlign: 'top', border: doc ? '1px solid #eee' : 'none' }}>
                  <div style={{ fontWeight: '700', fontSize: thermal ? '11.5px' : '13px', wordBreak: 'break-word' }}>{item.product?.name || item.name}</div>
                  <div style={{ fontSize: thermal ? '9.5px' : '11px', color: '#444', marginTop: thermal ? 1 : 0 }}>{formatPrice(item.unitPrice || item.price)} / unit</div>
                </td>
                <td style={{ textAlign: 'center', padding: doc ? '8px 6px' : '6px 0', verticalAlign: 'top', fontSize: thermal ? '11.5px' : '13px', border: doc ? '1px solid #eee' : 'none', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{item.quantity}</td>
                <td style={{ textAlign: 'right', padding: doc ? '8px 6px' : '6px 0', verticalAlign: 'top', fontSize: thermal ? '10.5px' : '12px', color: Number(item.discountAmount || item.discount || 0) > 0 ? '#000' : '#444', border: doc ? '1px solid #eee' : 'none', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {formatPrice(item.discountAmount || item.discount || 0)}
                </td>
                <td style={{ textAlign: 'right', padding: doc ? '8px 6px' : '6px 0', verticalAlign: 'top', fontWeight: '700', fontSize: thermal ? '11.5px' : '13px', border: doc ? '1px solid #eee' : 'none', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {formatPrice((item.unitPrice || item.price) * item.quantity - (item.discountAmount || item.discount || 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ borderTop: thermal ? '1px dashed #000' : '1px solid #ccc', margin: thermal ? '6px 0' : '8px 0' }}></div>

        {/* Totals Section */}
        <div style={{ marginLeft: 'auto', width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: thermal ? '2px' : '4px' }}>
            <span>{t('receipt.subtotal')}</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          {totalDiscount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: thermal ? '2px' : '4px' }}>
              <span>{t('receipt.discount')}</span>
              <span>-{formatPrice(totalDiscount)}</span>
            </div>
          )}
          {tax > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: thermal ? '2px' : '4px' }}>
              <span>{t('receipt.tax')}</span>
              <span>{formatPrice(tax)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: thermal ? '4px' : '6px', paddingTop: thermal ? '6px' : '8px', borderTop: thermal ? '2px solid #000' : '2px solid #333', fontWeight: '900', fontSize: thermal ? '15px' : '18px', fontVariantNumeric: 'tabular-nums' }}>
            <span>{t('receipt.total')}</span>
            <span>{formatPrice(netTotal)}</span>
          </div>
        </div>

        <div style={{ borderTop: thermal ? '1px dashed #000' : '1px solid #ccc', margin: thermal ? '8px 0' : '12px 0' }}></div>

        {/* Payment & Change */}
        <div style={{ marginBottom: thermal ? '10px' : '15px', fontSize: thermal ? '10.5px' : '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t('receipt.paymentMethod')}:</span>
            <span style={{ fontWeight: 'bold' }}>{(saleData.paymentMethod || 'CASH').toUpperCase()}</span>
          </div>
          {saleData.tenderedAmount !== undefined && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('receipt.tendered')}:</span>
              <span>{formatPrice(saleData.tenderedAmount)}</span>
            </div>
          )}
          {saleData.change !== undefined && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('receipt.change')}:</span>
              <span style={{ fontWeight: 'bold' }}>{formatPrice(saleData.change)}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ textAlign: 'center', marginTop: doc ? '24px' : '20px' }}>
          {addressPos === 'bottom' && storeInfoBlock}

          <div style={{ fontSize: thermal ? '13px' : '14px', fontWeight: 'bold', marginBottom: '4px' }}>{t('receipt.thankYou')}</div>
          <div style={{ fontSize: thermal ? '11px' : '12px' }}>{t('receipt.keepReceipt')}</div>
          <div style={{ fontSize: thermal ? '10px' : '11px', color: '#333', marginTop: 10 }}>
            {t('receipt.copyright', { defaultValue: `© ${new Date().getFullYear()} Softimage`, year: new Date().getFullYear() })}
          </div>
          {saleData.notes && (
            <div style={{ marginTop: '10px', padding: doc ? '10px 12px' : '6px', border: thermal ? '1px solid #000' : '1px solid #ccc', fontSize: thermal ? '10px' : '11px', textAlign: 'left', backgroundColor: doc ? '#fafafa' : 'transparent' }}>
              {t('receipt.notes')}: {saleData.notes}
            </div>
          )}
        </div>
        {/* Feed area: blank space so paper advances before cut (thermal) */}
        <div style={{ minHeight: thermal ? '10mm' : '15mm', marginTop: thermal ? '3mm' : '10px' }} aria-hidden="true" />
      </div>
    </div>
  );
};

// Receipt Printer Component - manual print only (Print button or Enter); uses hidden iframe for print dialog
const ReceiptPrinter = forwardRef(({ saleData, businessInfo = {}, currency = 'USD', isPrinting: _isPrinting, onPrintComplete: _onPrintComplete, onAfterPrint }, ref) => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const hiddenReceiptRef = useRef();
  const printFrameRef = useRef(null);
  const [showLogo, setShowLogo] = useState(false);

  // Make the receipt modal feel instant: render text first, logo loads after paint.
  useEffect(() => {
    if (!saleData) return;
    setShowLogo(false);
    const id = setTimeout(() => setShowLogo(true), 0);
    return () => clearTimeout(id);
  }, [saleData?.transactionId, saleData?.id, saleData?.createdAt]);

  const handlePrint = React.useCallback(() => {
    if (!hiddenReceiptRef.current || !saleData) return;
    // Ensure logo is present for print capture
    if (!showLogo) {
      setShowLogo(true);
      setTimeout(() => handlePrint(), 60);
      return;
    }

    let receiptHtml = hiddenReceiptRef.current.innerHTML;

    // Embed logo as data URL so it shows in the print iframe (images often don't load in time otherwise)
    const logoImg = hiddenReceiptRef.current.querySelector('img[alt="Logo"]');
    const logoSrc = logoImg?.getAttribute('src');
    if (logoSrc && !logoSrc.startsWith('data:')) {
      fetch(logoSrc)
        .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('Logo fetch failed'))))
        .then((blob) => {
          return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        })
        .then((dataUrl) => {
          const escaped = logoSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          receiptHtml = receiptHtml.replace(new RegExp(escaped, 'g'), dataUrl);
          runPrintWithHtml(receiptHtml);
        })
        .catch(() => runPrintWithHtml(receiptHtml));
    } else {
      runPrintWithHtml(receiptHtml);
    }

    function runPrintWithHtml(html) {
      const paperWidth = getReceiptPaperWidth(settings);
      const pageSize = getReceiptPrintPageSize(settings);
      // Minimal title and @page with zero margin to avoid browser adding extra header/footer on receipt
      const fullHtml = `<!DOCTYPE html><html><head>
      <meta charset="utf-8">
      <title></title>
      <style>
        @page { size: ${pageSize}; margin: 0 !important; }
        @media print {
          @page { margin: 0 !important; }
          html, body { margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
        html, body { margin: 0 !important; padding: 0 !important; width: ${paperWidth} !important; min-height: 0 !important; background: #fff !important; font-family: 'Inter', 'Segoe UI', Roboto, sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        .receipt-wrapper { width: ${paperWidth} !important; margin: 0 !important; padding: 0 !important; }
        .receipt-container { width: 100% !important; padding: ${isThermalReceiptLayout(settings) ? '1.5mm' : '12mm'} !important; background: #fff !important; color: #000 !important; box-sizing: border-box !important; }
        table { width: 100%; border-collapse: collapse; }
        img { max-width: 100% !important; height: auto !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      </style>
    </head><body><div class="receipt-wrapper">${html}</div></body></html>`;

      const silentBridgeUrl = settings.silentPrintBridgeUrl || settings.receiptSilentPrintUrl;
      if (silentBridgeUrl && typeof fetch === 'function') {
        const autoCut = !!settings.receiptAutoCut;
        const printerProfile = settings.receiptPrinter || '';
        const headers = {
          'Content-Type': 'text/html',
          'X-Receipt-Auto-Cut': autoCut ? 'true' : 'false',
          'X-Receipt-Printer': printerProfile
        };
        fetch(silentBridgeUrl, {
          method: 'POST',
          headers,
          body: fullHtml
        }).then(() => {}).catch(() => runBrowserPrint(fullHtml));
        if (onAfterPrint) setTimeout(onAfterPrint, 300);
        return;
      }

      runBrowserPrint(fullHtml);
      if (onAfterPrint) setTimeout(onAfterPrint, 300);
    }

    function runBrowserPrint(fullHtml) {
      let iframe = printFrameRef.current;
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.setAttribute('style', 'position:absolute;width:0;height:0;border:0;visibility:hidden;');
        document.body.appendChild(iframe);
        printFrameRef.current = iframe;
      }
      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(fullHtml);
      doc.close();

      let printed = false;
      const printFrame = () => {
        if (printed) return;
        printed = true;
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {
          console.warn('Print failed:', e);
        }
      };
      iframe.contentWindow.addEventListener('load', () => setTimeout(printFrame, 100));
      if (iframe.contentDocument.readyState === 'complete') {
        setTimeout(printFrame, 200);
      }
    }
  }, [settings.receiptPaperSize, settings.receiptPrinter, settings.receiptAutoCut, settings.silentPrintBridgeUrl, settings.receiptSilentPrintUrl, saleData, onAfterPrint, showLogo]);

  useImperativeHandle(ref, () => ({
    print: handlePrint
  }), [handlePrint]);

  return (
    <div>
      <div ref={hiddenReceiptRef}>
        <Receipt
          saleData={saleData}
          businessInfo={businessInfo}
          currency={currency}
          settings={settings}
          showLogo={showLogo}
        />
      </div>
      <button
        type="button"
        onClick={handlePrint}
        style={{ width: '100%', marginTop: '12px', padding: '10px', backgroundColor: 'var(--primary)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}
      >
        {t('receipt.printReceipt', 'Print Receipt')}
      </button>
    </div>
  );
});

ReceiptPrinter.displayName = 'ReceiptPrinter';
export default ReceiptPrinter;