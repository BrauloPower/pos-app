import { StronaSilowni, type ParametrySilowni } from "@/components/silownia/StronaSilowni";

export const metadata = { title: "Siłownia" };

export default function Strona({ searchParams }: { searchParams: ParametrySilowni }) {
  return <StronaSilowni rola="head_coach" parametry={searchParams} />;
}
