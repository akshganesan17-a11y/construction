import { catalogue } from "@/lib/catalogue";
import { requireOffice } from "@/lib/session";
import { db } from "@/lib/db";
import { materials } from "@/lib/register";
import { sites } from "@/lib/service";
import { inr } from "@/lib/money";
import { DETAILS, UNITS } from "@/lib/categories";
import { budgetAction } from "../../actions";
import { Actions, ButtonLink, Field, PageHead, Row, Rows, Section } from "../../ui/basics";
import { Form } from "../../ui/form";
import { SheetButton } from "../../ui/sheet";
import { join } from "../../ui/text";

export default async function Register() {
  const u = await requireOffice(), d = await db();
  const all = await materials(d, u),
    active = (await sites(d, u)).filter((s) => s.active);
  return (
    <div className="narrow">
      <PageHead title="Material budgets">
        Compare purchases with your plan. Each material and unit has its own budget per site.
      </PageHead>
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
