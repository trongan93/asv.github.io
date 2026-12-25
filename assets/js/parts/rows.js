// Rows that open (_sass/_rows.scss). The address of an open row is in the address bar, and opening that address opens the row.

import { hashId } from "../site.js";

let started = false;
export default function rows() {
  if (started) return;
  started = true;
  const asked = () => {
    const id = hashId(), details = id && document.getElementById(id)?.querySelector(":scope > details");
    if (!details || details.open) return;
    details.open = true;
    details.parentElement.scrollIntoView({ behavior: "instant" });
  };
  document.addEventListener("click", (e) => {
    const row = e.target.closest(".row > details > summary")?.closest(".row");
    if (!row?.id) return;
    const url = new URL(location), opens = !row.querySelector(":scope > details").open;
    if (opens) url.hash = row.id;
    else if (url.hash === `#${encodeURIComponent(row.id)}` || url.hash === `#${row.id}`) url.hash = "";
    history.replaceState(history.state, "", url.href.replace(/#$/, ""));
  });
  addEventListener("hashchange", asked);
  asked();
}
