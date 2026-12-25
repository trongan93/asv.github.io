// <button data-copy="text">複製 Copy</button> puts the text on the clipboard and says so for two seconds.
// data-copy="#id" copies the address of that place on the page.

export default function copy(button) {
  const label = button.querySelector("span") ?? button, before = label.innerHTML;
  button.setAttribute("aria-live", "polite");
  let back;
  button.addEventListener("click", async () => {
    const text = button.dataset.copy;
    clearTimeout(back);
    label.style.minWidth = `${label.offsetWidth}px`;
    try {
      await navigator.clipboard.writeText(text.startsWith("#") ? new URL(text, location).href : text);
      label.textContent = "已複製 Copied";
    } catch { label.textContent = "無法複製 Not copied"; }
    back = setTimeout(() => { label.innerHTML = before; label.style.minWidth = ""; }, 2000);
  });
}
