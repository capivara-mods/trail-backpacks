// Diagnóstico no console do servidor (não é texto para o jogador).
export function warn(tag, e) {
  try {
    console.warn("[moch] " + tag + ": " + (e?.message ?? e));
  } catch { /* console indisponível */ }
}
