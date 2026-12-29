const ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ENTITIES[ch]);
}

// A CR or LF in a header value would let the value start a new header.
function stripLineBreaks(value) {
  return String(value ?? "")
    .split(/[\r\n]+/)
    .join(" ")
    .trim();
}

module.exports = { escapeHtml, stripLineBreaks };
