"use client";
import { useState } from "react";
import { inr } from "@/lib/money";
import { Actions, Button, Facts, Hero, Notice, Section, Rows, Row } from "../../ui/basics";
import { Chips } from "../../ui/form";

const sites = ["Velachery villa", "Tambaram flats"];
const supplier = 5640000,
  advance = 2000000,
  expense = 420000;
export function Demo() {
  const [site, setSite] = useState(""),
    [matched, setMatched] = useState(false),
    [approved, setApproved] = useState(false);
  const done = approved && matched;
  return (
    <>
      <Hero
        label={done ? "Site spending explained" : matched ? "Cash waiting for approval" : "Bank payment to explain"}
        value={inr(done ? supplier + expense : matched ? expense : supplier)}
        note="Practice with made-up figures. Nothing here changes your records."
      />
      {!matched ? (
        <Section title="1. Match a payment">
          <Facts
            items={[
              ["Paid by UPI", "Balaji Steels"],
              ["Open steel bill", inr(supplier)],
            ]}
          />
          <Chips
            label="Which site bought the steel?"
            value={site}
            items={sites.map((text) => ({ id: text, text }))}
            onPick={setSite}
          />
          <Actions>
            <Button variant="primary" disabled={!site} onClick={() => setMatched(true)}>
              {site ? "Match payment to bill" : "Choose a site"}
            </Button>
          </Actions>
        </Section>
      ) : !approved ? (
        <Section title="2. Check site cash">
          <Notice tone="success">The steel bill is settled. It counts once at {site}.</Notice>
          <Facts
            items={[
              ["Cash given to Ramesh", inr(advance)],
              ["Cement for Velachery villa", inr(expense)],
              ["Expected cash left", inr(advance - expense)],
            ]}
          />
          <Actions>
            <Button variant="primary" onClick={() => setApproved(true)}>
              Approve cement expense
            </Button>
          </Actions>
        </Section>
      ) : (
        <Section title="3. Your weekly review">
          <Rows>
            {sites.map((name) => (
              <Row
                key={name}
                title={name}
                meta={
                  [site === name ? "Steel" : "", name === sites[0] ? "Cement" : ""].filter(Boolean).join(" and ") ||
                  "No spending"
                }
                end={inr((site === name ? supplier : 0) + (name === sites[0] ? expense : 0))}
              />
            ))}
          </Rows>
          <Facts
            items={[
              ["Unexplained payments", inr(0)],
              ["Due to Balaji Steels", inr(0)],
              ["Cash with Ramesh", inr(advance - expense)],
            ]}
          />
          <Notice tone="info">
            Only the cement counts as cash spent. Ramesh still holds the balance of the advance.
          </Notice>
        </Section>
      )}
      {(site || matched) && (
        <Actions>
          <Button
            variant="text"
            onClick={() => {
              setSite("");
              setMatched(false);
              setApproved(false);
            }}
          >
            Start again
          </Button>
        </Actions>
      )}
    </>
  );
}
