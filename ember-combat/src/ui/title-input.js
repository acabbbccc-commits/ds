export function confirmTitle(device, activeElement, titleButtons, start) {
  if (titleButtons.includes(activeElement)) {
    activeElement.click();
  } else {
    start();
  }
}
