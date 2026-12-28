"use client";
import { Button, Empty } from "../ui/basics";
export default function Problem({ retry }: { error: Error; retry: () => void }) {
  return <div role="alert"><Empty icon="alert" title="This page did not load" action={<Button variant="primary" onClick={() => retry()}>Try again</Button>}>Your records are safe. Check your connection, then try again.</Empty></div>;
}
