// A single opt-in controller owns filtering, sorting, and pagination for its table.
export const tableInteractionScript = String.raw`<script>
(() => {
  const card = document.currentScript.closest("[data-dk-table-interactive]");
  if (!card || card.dataset.dkTableReady) return;
  card.dataset.dkTableReady = "true";
  const tbody = card.querySelector("tbody");
  const input = card.querySelector(".dk-table-filter");
  const headers = Array.from(card.querySelectorAll("thead th"));
  const pageSize = Number(card.dataset.pageSize);
  const prev = card.querySelector("[data-page-prev]");
  const next = card.querySelector("[data-page-next]");
  const label = card.querySelector("[data-page-label]");
  let page = 0;
  function showPage() {
    const rows = Array.from(tbody.rows);
    const query = input.value.toLowerCase();
    const matches = rows.filter((row) => Array.from(row.cells)
      .some((cell) => (cell.textContent ?? "").toLowerCase().includes(query)));
    const pages = Math.ceil(matches.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    rows.forEach((row) => { row.hidden = true; });
    matches.slice(page * pageSize, (page + 1) * pageSize).forEach((row) => { row.hidden = false; });
    if (label) label.textContent = "Page " + (pages ? page + 1 : 0) + " of " + pages;
    if (prev) prev.disabled = page === 0;
    if (next) next.disabled = page >= pages - 1;
  }
  function cellValue(row, index, type) {
    const text = (row.cells[index]?.textContent ?? "").trim();
    if (type === "number" || type === "currency") return parseFloat(text.replace(/[^0-9.-]/g, ""));
    if (type === "date") return new Date(text).getTime();
    return text;
  }
  headers.forEach((header) => {
    if (header.dataset.sortable !== "true") return;
    function sortRows() {
      const ascending = header.getAttribute("aria-sort") !== "ascending";
      const direction = ascending ? 1 : -1;
      const rows = Array.from(tbody.rows);
      rows.sort((a, b) => {
        const left = cellValue(a, header.cellIndex, header.dataset.type);
        const right = cellValue(b, header.cellIndex, header.dataset.type);
        const leftInvalid = typeof left === "number" && Number.isNaN(left);
        const rightInvalid = typeof right === "number" && Number.isNaN(right);
        if (leftInvalid || rightInvalid) return leftInvalid === rightInvalid ? 0 : leftInvalid ? 1 : -1;
        return direction * (typeof left === "number" ? left - right : left.localeCompare(right));
      });
      headers.forEach((other) => other.removeAttribute("aria-sort"));
      header.setAttribute("aria-sort", ascending ? "ascending" : "descending");
      rows.forEach((row) => tbody.appendChild(row));
      page = 0;
      showPage();
    }
    header.tabIndex = 0;
    header.addEventListener("click", sortRows);
    header.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); sortRows(); }
    });
  });
  input.addEventListener("input", () => { page = 0; showPage(); });
  prev?.addEventListener("click", () => { page--; showPage(); });
  next?.addEventListener("click", () => { page++; showPage(); });
  showPage();
})();
</script>`;
