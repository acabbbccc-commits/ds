// A and Enter activate the selected title control; start is the fallback.
export function confirmTitle(device, activeElement, titleButtons, start) {
  if (titleButtons.includes(activeElement)) activeElement.click();
  else start();
}
