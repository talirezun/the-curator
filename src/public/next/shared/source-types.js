// The file types The Curator can add as a source, and what to do with one it cannot.
// The ONE list: the server (src/routes/ingest.js, src/brain/ingest-queue.js) and the
// screen (views/ingest.js) both read it. Pure: no imports, no DOM, no Node.

export const SOURCE_EXTENSIONS = Object.freeze(['.txt', '.md', '.pdf', '.csv']);
/** For a file input's `accept`. */
export const SOURCE_ACCEPT = SOURCE_EXTENSIONS.join(',');
/** The types in words, for a line under the drop zone. */
export const SOURCE_TYPES_LINE = 'PDF · Markdown · text · CSV';

/** ".pdf" for "Report.PDF"; '' for a name without an ending. */
export function sourceExtension(name) {
  const m = /\.[^./\\]+$/.exec(String(name || ''));
  return m ? m[0].toLowerCase() : '';
}

export function isSourceFile(name) {
  return SOURCE_EXTENSIONS.includes(sourceExtension(name));
}

/** Is it read as text as it is (anything but a PDF)? Then the browser can read it too. */
export function isTextSource(name) {
  return isSourceFile(name) && sourceExtension(name) !== '.pdf';
}

/** One sentence for a file that cannot be added: what to do, never only "unsupported". */
export function refusedSourceAdvice(name) {
  const ext = sourceExtension(name);
  if (/^\.(docx?|dotx?|odt|rtf|pages|pptx?|key|odp)$/.test(ext)) return 'The Curator cannot read this file. Save it as PDF, then add the PDF.';
  if (/^\.(xlsx?|xlsm|ods|numbers)$/.test(ext)) return 'The Curator cannot read this file. Save the sheet as CSV or PDF, then add that.';
  if (/^\.(jpe?g|png|heic|heif|gif|webp|tiff?|bmp)$/.test(ext)) return 'The Curator cannot read a picture. Copy the text out of it into a text file, then add that.';
  if (/^\.(html?|webarchive|mhtml?)$/.test(ext)) return 'The Curator cannot read a saved web page. Print the page to PDF, then add the PDF.';
  return 'The Curator can add PDF, Markdown (.md), text (.txt) and CSV files.';
}
