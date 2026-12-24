import { redirect } from "next/navigation";

// Ćwiczenia są teraz jednym z widoków „Siłowni”; stary adres zostaje dla zapisanych linków
export default function Strona() {
  redirect("/motoryczny/silownia?widok=cwiczenia");
}
