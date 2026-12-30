"use client";
import { Button } from "../../../ui/basics";
export const PrintButton = () => <Button variant="primary" onClick={() => window.print()}>Print</Button>;
