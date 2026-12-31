"use client";
import { useEffect, useState } from "react";
import { Actions, ButtonLink, Field, Notice, PageHead, Button } from "../ui/basics";
import { Form, Chips, FileField } from "../ui/form";
import { enqueue, Outbox } from "../(app)/outbox";
import { parsePaise } from "@/lib/money";
import { DETAILS } from "@/lib/categories";
import type { FieldProfile } from "../(app)/account/offline";

export default function FieldPage() {
  const [p, setProfile] = useState<FieldProfile | null>(),
    [kind, setKind] = useState("spent"),
    [ta, setTa] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("site-money-field") || "null");
      setProfile(saved);
      setTa(!!saved?.ta);
    } catch {
      setProfile(null);
    }
  }, []);
  const date = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const t = (en: string, tm: string) => (ta ? tm : en);
  async function save(f: FormData) {
    if (!p) return { error: "Set up offline access first." };
    if (kind === "attendance") {
      const n = Number(f.get("count"));
      if (!(n > 0 && n <= 200 && Number.isInteger(n * 2)) || !String(f.get("person")).trim())
        return { error: t("Check the name and enter full or half days.", "பெயரையும் நாட்களையும் சரிபார்க்கவும்.") };
    } else if ((parsePaise(String(f.get("amount"))) ?? 0) <= 0)
      return { error: t("Enter an amount above zero.", "தொகையை உள்ளிடவும்.") };
    f.set("kind", kind);
    try {
      await enqueue(p.owner, f);
      return { ok: t("Saved on this phone for sync", "இந்தச் சாதனத்தில் சேமிக்கப்பட்டது") };
    } catch {
      return { error: t("Storage unavailable. Keep the page open.", "சேமிக்க முடியவில்லை. பக்கத்தை மூட வேண்டாம்.") };
    }
  }
  return (
    <main className="standalone narrow">
      <PageHead title={t("Site entries", "தளப் பதிவுகள்")}>
        {t(
          "Entries stay on this device until sent. Sign in with the same account to sync.",
          "இணையம் வந்ததும் அதே கணக்கில் பதிவுகளை அனுப்பவும்.",
        )}
      </PageHead>
      {p === null && <Notice tone="info">Enable offline access in My account while connected.</Notice>}
      {p && (
        <>
          <Outbox owner={p.owner} />
          <Actions>
            <Button variant="text" onClick={() => setTa(!ta)}>
              {ta ? "English" : "தமிழ்"}
            </Button>
          </Actions>
          <Chips
            label={t("Record", "பதிவு")}
            value={kind}
            onPick={setKind}
            items={[
              { id: "spent", text: t("Expense", "செலவு") },
              { id: "attendance", text: t("Attendance", "வருகை") },
              ...(p.supervisor ? [{ id: "request", text: t("Cash request", "பணம் கேட்க") }] : []),
            ]}
          />
          <Form key={kind} send={save} button={t("Save for sync", "சேமிக்கவும்")}>
            {kind !== "request" && (
              <Field label={t("Site", "தளம்")}>
                <select name="site" required>
                  {p.sites.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={t("Date", "தேதி")}>
              <input type="date" required defaultValue={date} max={date} name="date" />
            </Field>
            {kind === "attendance" ? (
              <>
                <Field label={t("Worker or crew leader", "தொழிலாளர் பெயர்")}>
                  <input required name="person" maxLength={60} />
                </Field>
                <Field label={t("Trade", "வேலை")}>
                  <input name="trade" maxLength={60} list="trades" required />
                </Field>
                <datalist id="trades">
                  {[...DETAILS.labour.items, ...DETAILS.labour.also!].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </datalist>
                <Field
                  label={t("Worker days", "வேலை நாட்கள்")}
                  hint={t("New records only. Make corrections online.", "புதிய பதிவுகள் மட்டும். திருத்த இணையம் தேவை.")}
                >
                  <input name="count" type="number" min="0.5" step="0.5" max="200" defaultValue={1} required />
                </Field>
              </>
            ) : (
              <>
                {kind === "spent" && (
                  <>
                    <Field label={t("Category", "வகை")}>
                      <select name="category">
                        <option value="material">{t("Material", "பொருள்")}</option>
                        <option value="labour">{t("Labour", "கூலி")}</option>
                        <option value="subcontractor">{t("Subcontractor", "ஒப்பந்ததாரர்")}</option>
                        <option value="site_other">{t("Other site expense", "இதர செலவு")}</option>
                      </select>
                    </Field>
                    <Field label={t("Paid to", "பெற்றவர்")}>
                      <input name="payee" maxLength={60} />
                    </Field>
                  </>
                )}
                <Field label={t("Amount ₹", "தொகை ₹")}>
                  <input required name="amount" inputMode="decimal" />
                </Field>
                <Field label={t("Note", "குறிப்பு")}>
                  <input name="note" maxLength={300} />
                </Field>
                {kind === "spent" && (
                  <FileField name="photo" label={t("Bill photo", "ரசீது படம்")} accept="image/*" camera />
                )}
              </>
            )}
          </Form>
        </>
      )}
      <Actions>
        <ButtonLink href="/" away>
          {t("Back to Site Money", "முகப்பு")}
        </ButtonLink>
      </Actions>
    </main>
  );
}
