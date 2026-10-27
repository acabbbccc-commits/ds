// All artwork shares the equipment slot's 60 × 70 viewBox.
export const ITEM_ICONS = {
  estus: `<path d="M24 12h12l-1 14 9 12-3 22H19l-3-22 9-12Z" fill="#b68d38" stroke="#e1bb63"/><path d="M22 10h16v6H22Z" fill="#c6baa0"/><path d="M23 36q9-12 14 2v14H23Z" fill="#efc260"/>`,
  blossom: `<path d="M29 58q5-23 0-41M30 44 16 31m15 4 13-13" fill="none" stroke="#b1b77a" stroke-width="2"/><path d="M28 39Q8 40 10 20q18 0 18 19Z" fill="#69934d" stroke="#b0c47b"/><path d="M32 32q-1-20 17-21 3 18-17 21Z" fill="#7ea45b" stroke="#c0ce87"/><path d="M29 24Q15 15 23 6q15 4 6 18Z" fill="#92ad64" stroke="#c0ce87"/><path d="M30 51Q13 56 12 40q14-4 18 11Zm2-8q15-15 19-1-4 15-19 1Z" fill="#4f773e" stroke="#a2b56f"/><path d="m22 58 18-4-1 6-16 3Z" fill="#a58b5e"/>`,
  fire: `<path d="m11 47 8-19 15-7 15 18-6 18-21 4Z" fill="#43342e" stroke="#ab7652" stroke-width="2"/><path d="m19 28 9 15 6-22m-6 22 21-4M11 47l17-4 15 14" fill="none" stroke="#89654b" stroke-width="2"/><path d="M26 47q-12-10-2-22-1 8 5 9 0-13 9-18-3 13 3 20 6 13-8 17Z" fill="#d17432"/><path d="M29 48q-5-6 2-14-1 7 4 5 5 9-6 9Z" fill="#ffd080"/>`,
  lightning: `<path d="m10 45 10-20 17-6 13 22-9 17-22 3Z" fill="#9c692a" stroke="#dfbd69" stroke-width="2"/><path d="m20 25 8 19 9-25m-9 25 22-3M10 45l18-1 13 14" fill="none" stroke="#e8c979" stroke-width="2"/><path d="m35 8-17 28h12l-7 23 23-32H33l11-19Z" fill="#fff0a2" stroke="#e5b84f" stroke-linejoin="round"/>`,
  magic: `<path d="m12 49 13-9L39 9l7 1-1 8-17 26-12 10Z" fill="#a9d7ed" stroke="#d5eef5"/><path d="m18 40 17 10M25 46l-8 14" stroke="#9e997c" stroke-width="4"/><path d="M13 36Q8 14 31 12M38 30q16 12 4 24" fill="none" stroke="#619fdf" stroke-width="2"/><path d="m13 17 2 5 5 2-5 2-2 5-2-5-5-2 5-2Zm34 18 2 4 5 2-5 2-2 5-2-5-4-2 4-2Z" fill="#a2e1ff"/>`,
  ironflesh: `<path d="M21 11h18l4 12-7 8 8 6 5 22H11l5-22 8-6-7-8Z" fill="#676e6a" stroke="#bec3b0" stroke-width="2"/><path d="m21 11 3 12 12 0 3-12M24 31h12M17 39l13 6 13-6M30 45v14M19 48l-2 9m24-9 2 9" fill="none" stroke="#9da594" stroke-width="2"/><path d="m9 31-5 9m47-9 5 9M7 49l-3 7m49-7 3 7" stroke="#d5a166" stroke-width="2"/>`,
  defense: `<path d="M30 6 49 14l-3 24q-3 15-16 24Q17 53 14 38l-3-24Z" fill="#354b70" stroke="#a6c9ed" stroke-width="2"/><path d="m30 14 12 5-2 18q-2 9-10 17-8-8-10-17l-2-18Z" fill="#506d93" stroke="#7eabd1"/><path d="m30 21 3 11 9 4-9 4-3 12-3-12-9-4 9-4Z" fill="#d7e9f8"/><path d="M7 18 5 34m48-16 2 16" stroke="#789fc8" stroke-width="2"/>`,
};

export function updateItemIcon(icon, item) {
  if (icon.dataset.item === item.id) return;
  icon.innerHTML = ITEM_ICONS[item.id];
  icon.dataset.item = item.id;
  icon.setAttribute('aria-label', item.label);
}
