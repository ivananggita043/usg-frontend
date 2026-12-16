import { useEffect, useState } from "react";

// Disimpan di memori selama aplikasi terbuka (hilang saat halaman di-refresh).
const store = new Map();

/**
 * Seperti useState, tetapi nilainya diingat per `key`.
 * Dipakai di halaman daftar supaya saat kembali dari halaman Detail,
 * halaman, filter, dan periode tetap seperti sebelum pindah.
 */
export function useRemembered(key, initial) {
  const [value, setValue] = useState(() =>
    store.has(key) ? store.get(key) : typeof initial === "function" ? initial() : initial,
  );
  useEffect(() => {
    store.set(key, value);
  }, [key, value]);
  return [value, setValue];
}

// Lupakan semua nilai yang kuncinya diawali `prefix` (dipanggil saat halaman dibuka dari menu).
export function forgetRemembered(prefix) {
  [...store.keys()].forEach((k) => k.startsWith(prefix) && store.delete(k));
}