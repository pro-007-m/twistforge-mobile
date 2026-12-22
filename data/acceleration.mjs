// Input can include the user's own moves and recognition notes. Keep it plain text.
const escapeText = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function speedPanel(execute, accelerate, check) {
  const parts = [['Как выполнить', execute], ['Как ускорить', accelerate], ['Проверка', check]];
  return `<details class="tf-speed"><summary>Разбор и ускорение</summary>
    <dl>${parts.map(([label, text]) => `<div><dt>${label}</dt><dd>${escapeText(text)}</dd></div>`).join('')}</dl>
  </details>`;
}
