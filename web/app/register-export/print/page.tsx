import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { period, taxes } from "@/lib/register";
import { inr } from "@/lib/money";
import { PageHead, Section, Facts } from "../../ui/basics";
import { Print } from "./print";
export default async function Printable({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const u = await requireOffice(),
    month = period((await searchParams).month),
    list = await taxes(await db(), u, month);
  return (
    <main className="narrow standalone">
      <PageHead title={u.firm}>GST register · {month} · For accountant review</PageHead>
      <Print />
      {list.map((b) => (
        <Section
          key={b.id}
          title={[b.kind === "payable" ? "Input" : "Output", b.party, b.billNo, b.date, b.site]
            .filter(Boolean)
            .join(" · ")}
        >
          <Facts
            items={[
              ["Gross", inr(b.amount)],
              ["HSN / SAC", b.taxCode || "—"],
              [
                "GST",
                b.gst === null
                  ? "Missing"
                  : b.interstate
                    ? "IGST " + inr(b.integrated)
                    : "CGST " + inr(b.central) + " / SGST " + inr(b.state),
              ],
            ]}
          />
        </Section>
      ))}
    </main>
  );
}
