const JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
]);

const PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const WEBP_BUFFER = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

function toDataUrl(format, buffer) {
  return `data:image/${format};base64,${buffer.toString('base64')}`;
}

module.exports = {
  JPEG_BUFFER,
  PNG_BUFFER,
  WEBP_BUFFER,
  JPEG_DATA_URL: toDataUrl('jpeg', JPEG_BUFFER),
  PNG_DATA_URL: toDataUrl('png', PNG_BUFFER),
  WEBP_DATA_URL: toDataUrl('webp', WEBP_BUFFER),
  toDataUrl,
};
