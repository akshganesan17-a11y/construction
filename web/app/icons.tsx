const P: Record<string, string> = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", explain: "M5 4h14v12H9l-4 4zM9 9h6M9 12h4", cash: "M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6.5 10.5v4M17.5 10.5v4",
  bills: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", sites: "M4 20h16M6 20V9l6-4v15M12 9h6v11M9 11v1M9 15v1M15 13v1M15 16v1", report: "M5 20V10M12 20V4M19 20v-7",
  upload: "M12 16V5M8 9l4-4 4 4M5 15v5h14v-5", list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", history: "M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4",
  setup: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20c.6-3.6 3.4-5 7-5s6.4 1.4 7 5", next: "M9 5l7 7-7 7", mic: "M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3M6 11a6 6 0 0 0 12 0M12 17v4",
};
export const Icon = ({ name }: { name: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={P[name]} /></svg>;
export const Brand = () => <span className="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 28V13l8-6v21M12 28V4h9v24M21 13h7v15M2 28h28" /></svg>Site Money</span>;
