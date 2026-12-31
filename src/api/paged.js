
import { useCallback, useEffect, useRef, useState } from "react";

const readPage = (p) => ({
  items: Array.isArray(p?.content) ? p.content : [],
  total: p?.page?.totalElements ?? p?.totalElements ?? 0,
});

export function usePagedList({ fetchPage, fetchAll, page, size, resetKey }) {
  const [pg, setPg] = useState({
    items: [],
    total: 0,
    loading: true,
    error: "",
  });

  const [full, setFull] = useState({
    list: null,
    loading: false,
    error: "",
  });

  const [tick, setTick] = useState(0);

  const fp = useRef(fetchPage);
  const fa = useRef(fetchAll);

  fp.current = fetchPage;
  fa.current = fetchAll;

  const started = useRef(false);
  const pageAbort = useRef(null);

  useEffect(() => {
    pageAbort.current?.abort();
    pageAbort.current = null;

    started.current = false;

    setFull({
      list: null,
      loading: false,
      error: "",
    });
  }, [resetKey]);

  const hasFull = Boolean(full.list);

  useEffect(() => {
    if (hasFull || full.loading) return;

    const ctrl = new AbortController();
    pageAbort.current = ctrl;

    setPg((s) => ({
      ...s,
      loading: true,
      error: "",
    }));

    fp.current(page - 1, size, ctrl.signal)
      .then((p) => {
        if (ctrl.signal.aborted) return;

        setPg({
          ...readPage(p),
          loading: false,
          error: "",
        });
      })
      .catch((e) => {
        if (e?.name === "AbortError" || ctrl.signal.aborted) return;

        setPg((s) => ({
          ...s,
          loading: false,
          error: e.message || "Failed to load history.",
        }));
      })
      .finally(() => {
        if (pageAbort.current === ctrl) {
          pageAbort.current = null;
        }
      });

    return () => {
      ctrl.abort();

      if (pageAbort.current === ctrl) {
        pageAbort.current = null;
      }
    };
  }, [page, size, tick, hasFull, full.loading, resetKey]);

  // Beralih ke mode lengkap.
  const loadFull = useCallback(() => {
    if (started.current) return;

    started.current = true;

    // Batalkan request /paginated yang masih berjalan.
    pageAbort.current?.abort();
    pageAbort.current = null;

    setFull({
      list: null,
      loading: true,
      error: "",
    });

    fa.current()
      .then((list) => {
        setFull({
          list: Array.isArray(list) ? list : [],
          loading: false,
          error: "",
        });
      })
      .catch((e) => {
        started.current = false;

        setFull({
          list: null,
          loading: false,
          error: e.message || "Failed to load all data.",
        });
      });
  }, []);

  // Perbarui data setelah edit atau simpan.
  const replace = useCallback((saved) => {
    const swap = (arr) =>
      arr.map((x) => (x.id === saved.id ? saved : x));

    setPg((s) => ({
      ...s,
      items: swap(s.items),
    }));

    setFull((s) =>
      s.list
        ? {
          ...s,
          list: swap(s.list),
        }
        : s,
    );
  }, []);

  // Hapus data.
  const remove = useCallback((id) => {
    setPg((s) => ({
      ...s,
      items: s.items.filter((x) => x.id !== id),
      total: Math.max(0, s.total - 1),
    }));

    setFull((s) =>
      s.list
        ? {
          ...s,
          list: s.list.filter((x) => x.id !== id),
        }
        : s,
    );

    setTick((t) => t + 1);
  }, []);

  // Muat ulang data.
  const refresh = useCallback(() => {
    setTick((t) => t + 1);

    if (started.current) {
      fa.current()
        .then((list) =>
          setFull({
            list: Array.isArray(list) ? list : [],
            loading: false,
            error: "",
          }),
        )
        .catch(() => { });
    }
  }, []);

  return {
    items: full.list ?? pg.items,
    total: full.list ? full.list.length : pg.total,
    isFull: hasFull,
    loading: hasFull ? false : pg.loading,
    error: hasFull ? "" : pg.error,
    fullError: full.error,
    loadFull,
    replace,
    remove,
    refresh,
  };
}
