/**
 * Filtro de caracteres para campos numéricos.
 *
 * `<input type="number">` NO impide escribir letras en WebKit (macOS/iOS) ni en el WebView de
 * Android, y `inputmode="decimal"` solo cambia el teclado: no valida nada. Esta acción bloquea en
 * `beforeinput` (teclear, pegar, soltar) y limpia en `input` (teclados con composición) todo lo que
 * no pertenezca al tipo de campo.
 *
 *   decimal → dígitos . , - y espacio (montos y cantidades; el parseo real lo hace `decimal.ts`)
 *   digits  → solo dígitos (días, PIN, códigos, porcentajes enteros)
 *   nit     → dígitos y guion (NIT con dígito de verificación: 900123456-8)
 *   tel     → dígitos + - ( ) . # * y espacio
 */
export type NumericFilter = "decimal" | "digits" | "tel" | "nit";

const INVALID: Record<NumericFilter, RegExp> = {
  decimal: /[^0-9.,\-\s]/g,
  digits: /[^0-9]/g,
  nit: /[^0-9\-]/g,
  tel: /[^0-9+\-().#*\s]/g,
};

/** Quita de `text` lo que el filtro no admite. */
export function sanitizeNumeric(text: string, mode: NumericFilter): string {
  return text.replace(INVALID[mode], "");
}

/** Filtro que corresponde a un campo según su `type`/`inputmode`; `null` si no es numérico. */
export function resolveNumericFilter(
  type: string | null | undefined,
  inputmode: string | null | undefined,
  explicit?: NumericFilter | "off",
): NumericFilter | null {
  if (explicit === "off") return null;
  if (explicit) return explicit;
  if (type === "number") return inputmode === "numeric" ? "digits" : "decimal";
  if (type === "tel" || inputmode === "tel") return "tel";
  if (inputmode === "decimal") return "decimal";
  if (inputmode === "numeric") return "digits";
  return null;
}

/** Acción de Svelte: `use:numericFilter={modo}`. Con `null` no hace nada. */
export function numericFilter(node: HTMLInputElement, initial: NumericFilter | null) {
  let mode = initial;

  const onBeforeInput = (e: InputEvent) => {
    if (!mode || !e.cancelable || !e.inputType.startsWith("insert")) return;
    const text = e.data ?? e.dataTransfer?.getData("text/plain") ?? "";
    if (!text) return;
    const clean = sanitizeNumeric(text, mode);
    if (clean === text) return;
    e.preventDefault();
    // Reinserta solo lo válido (pegar "12ab3" deja "123"). En `type=number` no existe
    // `setRangeText`, y `execCommand` conserva el historial de deshacer.
    if (clean) document.execCommand("insertText", false, clean);
  };

  // Teclados con composición (Android) no permiten cancelar `beforeinput`: se limpia después.
  const onInput = () => {
    if (!mode || node.type === "number") return;
    const clean = sanitizeNumeric(node.value, mode);
    if (clean === node.value) return;
    const caret = node.selectionStart;
    const removed = node.value.length - clean.length;
    node.value = clean;
    if (caret !== null) node.setSelectionRange(Math.max(0, caret - removed), Math.max(0, caret - removed));
    node.dispatchEvent(new Event("input", { bubbles: true }));
  };

  node.addEventListener("beforeinput", onBeforeInput);
  node.addEventListener("input", onInput);
  return {
    update(next: NumericFilter | null) {
      mode = next;
    },
    destroy() {
      node.removeEventListener("beforeinput", onBeforeInput);
      node.removeEventListener("input", onInput);
    },
  };
}
