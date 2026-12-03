// The options EVERY multer instance shares (v4.11.2, item G), so the upload
// routes cannot drift apart.
//
// defParamCharset: multer defaults part-header parameters with no explicit
// charset (a browser's `filename="…"`) to latin1, so a UTF-8 name such as
// "Block Labs’ OCC.pdf" was read byte by byte as latin1 and saved in raw/
// with mojibake in place of the apostrophe. Browsers send the name's UTF-8
// bytes; reading them as UTF-8 keeps the name the person chose. Files
// already on disk are NOT renamed by this (a separate owner decision).
export const MULTER_SHARED_OPTIONS = Object.freeze({ defParamCharset: 'utf8' });
