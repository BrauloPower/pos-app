import Link from "next/link";

export default function NieZnaleziono() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-5 text-center">
      <h1 className="m-0 text-2xl font-extrabold">Nie ma takiej strony</h1>
      <Link href="/" className="przycisk">
        Wróć na start
      </Link>
    </main>
  );
}
