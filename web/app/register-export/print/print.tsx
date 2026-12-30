"use client";
import { Button } from "../../ui/basics";
export function Print() {
  return <Button onClick={() => window.print()}>Print or save PDF</Button>;
}
