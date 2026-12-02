/** Référence de transaction imprévisible (CSPRNG). */
export function genRef() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const body = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `UKX-${body}`;
}
