import { catalogue } from "@/lib/catalogue";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { materials, taxes, period } from "@/lib/register";
import { sites } from "@/lib/service";
import { bills } from "@/lib/cash";
import { inr } from "@/lib/money";
import { DETAILS, UNITS } from "@/lib/categories";
import { day } from "@/lib/output";
import { budgetAction, taxAction } from "../../actions";
import { Actions, Button, ButtonLink, Facts, Field, Notice, PageHead, Row, Rows, Section, Tabs } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton, SheetRow } from "../../ui/sheet";
import { join } from "../../ui/text";

export default async function Register({ searchParams }: { searchParams: Promise<{ view?: string; month?: string }> }) {
  const u = await requireOffice(),
    d = await db(),
    q = await searchParams,
    month = period(q.month);
  const view = q.view === "gst" || q.view === "stages" ? q.view : "materials";
  const tabs = (
    <Tabs
      label="Register"
      items={[
        ["materials", "Materials"],
        ["stages", "Stages"],
        ["gst", "GST"],
      ].map(([id, text]) => ({ text, href: "/register?view=" + id, on: view === id }))}
    />
  );
  if (view === "gst") {
    const lines = await taxes(d, u, month),
      missing = lines.filter((x) => x.gst === null).length;
    const sum = (kind: string) => lines.reduce((v, b) => v + (b.kind === kind ? (b.gst ?? 0) : 0), 0);
    return (
      <div className="narrow">
        <PageHead title="GST register">
          Tax recorded on bills for {month}. Check eligibility, adjustments and missing invoices with your accountant
          before filing.
        </PageHead>
        {tabs}
        <Actions>
          <SheetButton label="Change month" title="Invoice month">
            <form className="form">
              <input type="hidden" name="view" value="gst" />
              <Field label="Month">
                <input type="month" name="month" required defaultValue={month} />
              </Field>
              <Button type="submit" variant="primary">
                Show month
              </Button>
            </form>
          </SheetButton>
          {!!lines.length && (
            <>
              <ButtonLink variant="primary" away href={"/register-export?month=" + month}>
                Download CSV
              </ButtonLink>
              <ButtonLink href={"/register-export/print?month=" + month} away>
                Print or save PDF
              </ButtonLink>
            </>
          )}
        </Actions>
        {missing > 0 && <Notice tone="warning">{missing} bills have no GST breakdown. Totals are incomplete.</Notice>}
        <Facts
          items={[
            ["Input GST recorded", inr(sum("payable"))],
            ["Output GST recorded", inr(sum("receivable"))],
          ]}
        />
        <Section title="Invoices">
          {lines.length ? (
            <Rows>
              {lines.map((b) => (
                <SheetRow
                  key={b.id}
                  title={b.party}
                  row={{
                    title: b.party,
                    meta: join(b.site, b.billNo, day(b.date)),
                    end: b.gst === null ? "Missing" : inr(b.gst),
                    pill: b.kind === "payable" ? "Input" : "Output",
                  }}
                >
                  <Facts
                    items={[
                      ["Gross", inr(b.amount)],
                      ["HSN / SAC", b.taxCode || "—"],
                      b.gst !== null && ["CGST", inr(b.central)],
                      b.gst !== null && ["SGST", inr(b.state)],
                      b.gst !== null && ["IGST", inr(b.integrated)],
                    ]}
                  />
                  <Form action={taxAction} button="Update GST">
                    <input type="hidden" name="bill" value={b.id} />
                    <Field label="GST included ₹">
                      <input required name="gst" inputMode="decimal" defaultValue={b.gst === null ? "" : b.gst / 100} />
                    </Field>
                    <Field label="Tax type">
                      <select name="taxMode" defaultValue={b.interstate ? "inter" : "local"}>
                        <option value="local">CGST and SGST</option>
                        <option value="inter">IGST</option>
                      </select>
                    </Field>
                    <Field label="HSN or SAC">
                      <input name="taxCode" defaultValue={b.taxCode} maxLength={8} />
                    </Field>
                  </Form>
                </SheetRow>
              ))}
            </Rows>
          ) : (
            <p>No bills for this month.</p>
          )}
        </Section>
        <ButtonLink href="/bills">Open bills</ButtonLink>
      </div>
    );
  }
  if (view === "stages") {
    const all = (await bills(d, u, false)).filter((b) => b.kind === "receivable" && !b.closed);
    const total = all.reduce((t, b) => t + b.amount, 0),
      left = all.reduce((t, b) => t + b.left, 0);
    return (
      <div className="narrow">
        <PageHead title="Stage billing">
          Add a client bill for each stage. Match incoming bank payments to update its balance.
        </PageHead>
        {tabs}
        <Facts
          items={[
            ["Billed", inr(total)],
            ["Received", inr(total - left)],
            ["Still due", inr(left), "total"],
          ]}
        />
        <Actions>
          <ButtonLink href="/bills" variant="primary">
            Open bills
          </ButtonLink>
          <ButtonLink href="/explain">Match payments</ButtonLink>
        </Actions>
        <Section title="Client bills">
          {all.length ? (
            <Rows>
              {all.map((b) => (
                <SheetRow
                  key={b.id}
                  title={b.stage || b.party}
                  sub={b.site}
                  row={{
                    title: b.stage || b.party,
                    meta: join(b.site, b.party, b.billNo),
                    end: inr(b.left),
                    pill: b.left === 0 ? "Paid" : b.overdue ? "Overdue" : b.left < b.amount ? "Part paid" : "Due",
                    tone: b.left === 0 ? "success" : b.overdue ? "error" : "warning",
                  }}
                >
                  <Facts
                    items={[
                      ["Client", b.party],
                      ["Bill date", day(b.date)],
                      b.due && ["Due", day(b.due)],
                      ["Billed", inr(b.amount)],
                      ["Received", inr(b.amount - b.left)],
                      ["Balance", inr(b.left), "total"],
                    ]}
                  />
                  <ButtonLink
                    href={
                      "https://wa.me/?text=" +
                      encodeURIComponent(
                        [
                          u.firm,
                          b.site,
                          b.stage,
                          b.billNo,
                          "Billed " + inr(b.amount),
                          "Received " + inr(b.amount - b.left),
                          "Balance " + inr(b.left),
                          b.left && b.due ? "Due " + day(b.due) : "",
                        ]
                          .filter(Boolean)
                          .join("\n"),
                      )
                    }
                  >
                    Share on WhatsApp
                  </ButtonLink>
                </SheetRow>
              ))}
            </Rows>
          ) : (
            <p>Add your first client bill to track what each stage brings in.</p>
          )}
        </Section>
      </div>
    );
  }
  const all = await materials(d, u),
    active = (await sites(d, u)).filter((s) => s.active);
  return (
    <div className="narrow">
      <PageHead title="Material budgets">
        Compare purchases with your plan. Each material and unit has its own budget per site.
      </PageHead>
      {tabs}
      <Actions>
        {active.length ? (
          <SheetButton
            label="Set budget"
            variant="primary"
            title="Material budget"
            sub="Using the same site, material and unit updates its budget."
          >
            <Form action={budgetAction} button="Save budget">
              <Field label="Site">
                <select name="site">
                  {active.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Material">
                <input name="item" list="items" required maxLength={60} />
              </Field>
              <datalist id="items">
                {[...new Set([...DETAILS.material.items, ...catalogue.map(c=>c[0]), ...all.map((r) => r.item)])].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </datalist>
              <div className="grid">
                <Field label="Quantity">
                  <input required name="qty" inputMode="decimal" />
                </Field>
                <Field label="Unit">
                  <select name="unit">
                    {UNITS.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Total budget ₹">
                <input required name="amount" inputMode="decimal" />
              </Field>
            </Form>
          </SheetButton>
        ) : (
          <ButtonLink href="/setup">Add a site</ButtonLink>
        )}
        <ButtonLink href="/bills">Record a bill</ButtonLink>
      </Actions>
      {all.length === 0 && <p>Set your first budget or add a material bill.</p>}
      {[...new Set(all.map((x) => x.id))].map((id) => {
        const rows = all.filter((r) => r.id === id);
        return (
          <Section title={rows[0].site} key={id}>
            <Rows>
              {rows.map((r) => (
                <Row
                  key={JSON.stringify([r.item, r.unit])}
                  title={r.item || "Unitemised materials"}
                  meta={join(
                    r.unit && [r.qty, r.planned ? "of " + r.planned : "", r.unit].join(" "),
                    r.budget ? "Budget " + inr(r.budget) : "No budget",
                  )}
                  end={inr(r.spent)}
                  pill={
                    r.budget > 0 &&
                    (r.spent > r.budget
                      ? inr(r.spent - r.budget) + " over"
                      : r.qty > r.planned
                        ? "Over quantity"
                        : inr(r.budget - r.spent) + " left")
                  }
                  tone={r.spent > r.budget || r.qty > r.planned ? "warning" : "info"}
                />
              ))}
            </Rows>
          </Section>
        );
      })}
      <p className="quiet">
        Includes bills and unlinked payments. Check possible duplicates in Bills. Cash without a linked bill appears
        separately.
      </p>
    </div>
  );
}
