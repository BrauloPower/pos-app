export function Komunikat({
  rodzaj,
  children,
}: {
  rodzaj: "ok" | "blad" | "info";
  children: React.ReactNode;
}) {
  const styl =
    rodzaj === "ok"
      ? "bg-[#E4F4EA] text-ok"
      : rodzaj === "blad"
        ? "bg-ostrzezenie-tlo text-ostrzezenie"
        : "bg-blekit text-glowny";
  return (
    <p role={rodzaj === "blad" ? "alert" : "status"} className={`m-0 rounded-2xl px-4 py-3 text-sm font-semibold ${styl}`}>
      {children}
    </p>
  );
}
