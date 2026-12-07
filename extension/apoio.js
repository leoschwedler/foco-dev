// "Ajude o dev cansado": doação por Pix.
// Cole abaixo o código "Pix Copia e Cola" gerado no app do seu banco (cobrança SEM valor definido).
// Enquanto estiver vazio (ou inválido), o cartão de doação não aparece.

import qrcode from "./vendor/qrcode.mjs";

export const PIX_COPIA_E_COLA =
  "00020126500014BR.GOV.BCB.PIX0128developerschwedler@gmail.com5204000053039865802BR5925Leonardo Cristian da Silv6009SAO PAULO62140510PeX7zgyEWP6304BDAD";

// CRC16-CCITT (0xFFFF), o mesmo que o padrão BR Code do Pix usa no campo 63.
export function crc16(text) {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

// Confere o formato básico e o dígito verificador do código Pix.
export function pixValido(code = PIX_COPIA_E_COLA) {
  const c = String(code || "").trim();
  if (!c.startsWith("000201") || !/br\.gov\.bcb\.pix/i.test(c) || c.length < 30) return false;
  const body = c.slice(0, -4);
  return body.endsWith("6304") && crc16(body) === c.slice(-4).toUpperCase();
}

export function pixSvg(code = PIX_COPIA_E_COLA) {
  const qr = qrcode(0, "M");
  qr.addData(code.trim());
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 3, scalable: true, alt: "QR code Pix para doação" });
}
