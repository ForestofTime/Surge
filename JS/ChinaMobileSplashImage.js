// 启动配置之外的素材兜底。仅识别 prd-mgcenter 中没有尺寸参数的 WebP。
function isSplash(bytes) {
  if (bytes.length < 30) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250 ||
      view.getUint32(4, true) + 8 !== bytes.length) return false; // RIFF ... WEBP
  const chunk = view.getUint32(12);
  let width, height;
  if (chunk === 0x56503820 && bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a) {
    // VP8 关键帧
    width = view.getUint16(26, true) & 0x3fff;
    height = view.getUint16(28, true) & 0x3fff;
  } else if (chunk === 0x56503858 && view.getUint32(16, true) === 10) {
    // VP8X 扩展画布
    width = 1 + view.getUint16(24, true) + bytes[26] * 65536;
    height = 1 + view.getUint16(27, true) + bytes[29] * 65536;
  }
  return width === 1242 && height === 2208;
}

const body = $response.body;
const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
$done(Number($response.status) === 200 && isSplash(bytes)
  ? { status: 404, headers: { 'Cache-Control': 'no-store' }, body: new Uint8Array(0) }
  : {});
