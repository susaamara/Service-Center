/**
 * Print receipt route for POS.
 * Accepts POST with receipt HTML and optional headers for Xprinter 365B / thermal:
 * - X-Receipt-Auto-Cut: true | false  -> send ESC/POS full cut after receipt when using network printer
 * - X-Receipt-Printer: profile name (e.g. Xprinter365B, POS80mm)
 *
 * Environment:
 * - RECEIPT_PRINTER_IP (e.g. 192.168.1.100) - optional; if set, receipt is sent to this IP on port 9100 (raw)
 * - RECEIPT_PRINTER_PORT - optional; default 9100
 *
 * When RECEIPT_PRINTER_IP is not set, the route still responds 200 so the app does not fall back to browser print.
 * You can run a separate print bridge (e.g. that prints via Windows driver) and point Silent Print URL to that instead.
 */

const express = require('express');
const net = require('net');
const router = express.Router();

// Parse text/html body for this router
router.use(express.text({ type: ['text/html'], limit: '2mb' }));

const RECEIPT_PRINTER_IP = process.env.RECEIPT_PRINTER_IP || process.env.XPRINTER_365B_IP || '';
const RECEIPT_PRINTER_PORT = parseInt(process.env.RECEIPT_PRINTER_PORT || '9100', 10);

// ESC/POS commands
const ESC = '\x1b';
const GS = '\x1d';
const ESC_INIT = ESC + '@';           // Initialize printer
const PAPER_FULL_CUT = GS + 'V\x00'; // Full cut (Xprinter 365B / most thermals)
const LF = '\n';

/**
 * Strip HTML to plain text for thermal receipt (simple; keeps line breaks)
 */
function htmlToReceiptText(html) {
  if (!html || typeof html !== 'string') return '';
  let text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/\n /g, '\n')
    .trim();
  return text.split('\n').map(line => line.trim()).filter(Boolean).join('\n');
}

/**
 * Send receipt to network printer (IP:9100) with optional full cut
 */
function sendToNetworkPrinter(html, autoCut, callback) {
  const text = htmlToReceiptText(html);
  const host = RECEIPT_PRINTER_IP;
  const port = RECEIPT_PRINTER_PORT;

  if (!host) {
    setImmediate(callback, new Error('RECEIPT_PRINTER_IP or XPRINTER_365B_IP not set'));
    return;
  }

  const socket = new net.Socket();
  const timeout = 10000;

  socket.setTimeout(timeout);
  socket.on('error', (err) => callback(err));
  socket.on('timeout', () => {
    socket.destroy();
    callback(new Error('Printer connection timeout'));
  });

  socket.connect(port, host, () => {
    // ESC/POS: init, then text (UTF-8; many Xprinters accept it), then feed lines, then optional cut
    let buffer = ESC_INIT + text.replace(/\n/g, LF) + LF;
    if (autoCut) {
      // Feed paper before cut so "Please keep this receipt" and contact line sit above the tear line
      buffer += LF + LF + LF + LF + LF; // 5 line feeds
      buffer += PAPER_FULL_CUT;
    }
    socket.write(buffer, (err) => {
      socket.end();
      callback(err || null);
    });
  });
}

router.post('/', (req, res) => {
  const html = req.body;
  const autoCutHeader = (req.get('X-Receipt-Auto-Cut') || '').toLowerCase();
  const autoCut = autoCutHeader === 'true' || autoCutHeader === '1';

  if (!RECEIPT_PRINTER_IP) {
    res.status(200).json({
      ok: true,
      message: 'Print receipt endpoint ready. Set RECEIPT_PRINTER_IP (or XPRINTER_365B_IP) and RECEIPT_PRINTER_PORT (default 9100) to send to Xprinter 365B with auto-cut.',
    });
    return;
  }

  sendToNetworkPrinter(html || '', autoCut, (err) => {
    if (err) {
      console.error('Print receipt error:', err.message);
      res.status(500).json({ ok: false, error: err.message });
      return;
    }
    res.status(200).json({ ok: true });
  });
});

module.exports = router;
